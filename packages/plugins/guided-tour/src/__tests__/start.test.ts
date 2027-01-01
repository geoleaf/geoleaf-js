// @vitest-environment happy-dom
/**
 * What the page does at its start, and what the host may call: the question comes once, never on a
 * shared view, never when the profile switches the tour off; a tour that cannot be fetched is said.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installPage, type FakePage } from "./_helpers/fake-map.js";

const module = {
    openSummary: vi.fn(() => Promise.resolve(true)),
    follow: vi.fn(() => Promise.resolve(true)),
    listChapters: vi.fn(() => Promise.resolve([{ id: "map", label: "Map", isSeen: false }])),
    openWelcome: vi.fn(() => Promise.resolve()),
    resume: vi.fn(() => Promise.resolve()),
    stop: vi.fn(() => Promise.resolve()),
    isRunning: vi.fn(() => true),
    destroy: vi.fn(),
};
let isFetched = true;
const warn = vi.fn();
let stopListening: () => void;

let page: FakePage;
type Door = typeof import("../on-demand.js");
let door: Door;

async function open(address = "/"): Promise<Door> {
    history.replaceState(null, "", address);
    vi.resetModules();
    vi.doMock("../tour/tour.js", () => {
        if (!isFetched) throw new Error("offline");
        return module;
    });
    return import("../on-demand.js");
}
async function ready(): Promise<void> {
    document.dispatchEvent(new CustomEvent("geoleaf:app:ready"));
    await new Promise((resolve) => setTimeout(resolve, 20));
}

beforeEach(() => {
    // Each opening is a new page for the plugin: the former one must stop listening.
    const spy = vi.spyOn(document, "addEventListener");
    stopListening = () => {
        for (const [type, listener] of spy.mock.calls) document.removeEventListener(type, listener);
        spy.mockRestore();
    };
    page = installPage();
    Object.assign((globalThis as unknown as { GeoLeaf: object }).GeoLeaf, {
        _UINotifications: { error: warn },
    });
});
afterEach(() => {
    door.destroyTour();
    stopListening();
    isFetched = true;
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    vi.doUnmock("../tour/tour.js");
    localStorage.clear();
    sessionStorage.clear();
    history.replaceState(null, "", "/");
});

describe("at the start", () => {
    it("asks the question at the first visit", async () => {
        door = await open();
        door.watchStart();
        await ready();
        expect(module.openWelcome).toHaveBeenCalledOnce();
    });

    it.each([
        [
            "the answer is known",
            "/",
            () => localStorage.setItem("gl-guided-tour", '{"hasAnswered":true}'),
        ],
        ["the page is a shared view", "/?gl_lat=45", () => undefined],
        [
            "the profile switches it off",
            "/",
            () => void (page.config["modules.guided-tour"] = { enabled: false }),
        ],
    ])("stays silent when %s", async (_why, address, prepare) => {
        prepare();
        door = await open(address);
        door.watchStart();
        await ready();
        expect(module.openWelcome).not.toHaveBeenCalled();
        expect(module.resume).not.toHaveBeenCalled();
    });

    it("goes on with the tour a reload interrupted, shared view or not", async () => {
        const point = { profile: "demo", chapters: ["map"], step: "map.move" };
        sessionStorage.setItem("gl-guided-tour-resume", JSON.stringify(point));
        door = await open("/?gl_lat=45");
        door.watchStart();
        await ready();
        expect(module.resume).toHaveBeenCalledWith(expect.objectContaining(point));
        expect(module.openWelcome).not.toHaveBeenCalled();
    });

    it("says nothing when the question cannot be fetched: nobody asked for it", async () => {
        isFetched = false;
        door = await open();
        door.watchStart();
        await ready();
        expect(warn).not.toHaveBeenCalled();
    });
});

describe("the public API", () => {
    const api = async () => (await import("../public-api.js")).buildPublicApi();

    it("follows one chapter, several, or all", async () => {
        door = await open();
        const tour = await api();
        await tour.start("map");
        await tour.start(["map", "find"]);
        await tour.start();
        expect(module.follow.mock.calls).toEqual([[["map"]], [["map", "find"]], [undefined]]);
        expect(tour.isRunning()).toBe(true);
        await tour.stop();
        expect(module.stop).toHaveBeenCalledOnce();
        expect(await tour.listChapters()).toHaveLength(1);
    });

    it("has nothing to stop before the tour is fetched", async () => {
        door = await open();
        const tour = await api();
        expect(tour.isRunning()).toBe(false);
        await tour.stop();
        expect(module.stop).not.toHaveBeenCalled();
    });

    it("says a tour that cannot be fetched, and answers false", async () => {
        isFetched = false;
        door = await open();
        const tour = await api();
        expect(await tour.openSummary()).toBe(false);
        expect(await tour.listChapters()).toEqual([]);
        expect(warn).toHaveBeenCalledWith("guided-tour.error.load");
    });

    it("does nothing when the profile switches the tour off", async () => {
        page.config["modules.guided-tour"] = { enabled: false };
        door = await open();
        const tour = await api();
        expect(await tour.start()).toBe(false);
        expect(await tour.listChapters()).toEqual([]);
        expect(module.follow).not.toHaveBeenCalled();
    });
});

describe("the entry", () => {
    it("mounts the API, declares the function and its memory", async () => {
        door = await open();
        const registerForgetStep = vi.fn();
        const register = vi.fn();
        const root = (globalThis as unknown as { GeoLeaf: Record<string, unknown> }).GeoLeaf;
        Object.assign(root, { Storage: { registerForgetStep }, plugins: { register } });
        root["registerModule"] = vi.fn();
        await import("../entry.js");
        expect(root["GuidedTour"]).toHaveProperty("start");
        expect(register).toHaveBeenCalledWith("guided-tour", expect.anything());
        expect(registerForgetStep).toHaveBeenCalledWith("guided-tour", expect.any(Function));
    });
});
