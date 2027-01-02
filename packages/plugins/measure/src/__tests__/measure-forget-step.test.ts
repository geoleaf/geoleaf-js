/**
 * @geoleaf-plugins/measure — the step registered for "forget this device"
 *
 * Measures and annotations are saved in `localStorage`, with a debounce. The step the plugin
 * hands to `GeoLeaf.Storage.registerForgetStep` erases the saved collection AND the write still
 * waiting — a pending save firing after the erasure would put the drawings back.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { installMockGeoLeaf, uninstallMockGeoLeaf } from "./setup.js";
import { getMeasureConfig } from "../config.js";
import { clearStorage, initPersistence, scheduleSave } from "../persistence.js";
import { forgetMeasures } from "../measure-api.js";

const KEY = "geoleaf.measure.fc";
const collection: GeoJSON.FeatureCollection = {
    type: "FeatureCollection",
    features: [
        {
            type: "Feature",
            geometry: { type: "Point", coordinates: [0, 0] },
            properties: { measureType: "annotation" },
        },
    ],
};

beforeEach(() => {
    installMockGeoLeaf();
    vi.useFakeTimers();
    localStorage.clear();
});

afterEach(() => {
    vi.unstubAllGlobals();
    uninstallMockGeoLeaf();
    vi.useRealTimers();
});

/** A storage that refuses every access, as a browser policy makes it. */
const refusing = new Proxy({} as Storage, {
    get: () => () => {
        throw new Error("storage refused");
    },
    ownKeys: () => {
        throw new Error("storage refused");
    },
});

describe("measure — forget step", () => {
    it("erases the saved collection", () => {
        localStorage.setItem(KEY, JSON.stringify(collection));
        forgetMeasures();
        expect(localStorage.getItem(KEY)).toBeNull();
    });

    it("🛑 erases what every profile saved, and no key of the page", () => {
        localStorage.setItem("geoleaf.measure.profile-a", JSON.stringify(collection));
        localStorage.setItem("geoleaf.measure.profile-b", JSON.stringify(collection));
        localStorage.setItem("host.session", "precious");
        forgetMeasures();
        expect(Object.keys(localStorage)).toEqual(["host.session"]);
    });

    it("🛑 says it when the browser refuses, where the everyday erasure stays silent", () => {
        vi.stubGlobal("localStorage", refusing);
        expect(() => clearStorage(getMeasureConfig())).not.toThrow();
        expect(() => forgetMeasures()).toThrow("storage refused");
    });

    it("cancels the save still waiting, so nothing comes back", () => {
        initPersistence(getMeasureConfig());
        scheduleSave(() => collection);
        forgetMeasures();
        vi.advanceTimersByTime(5_000);
        expect(localStorage.getItem(KEY)).toBeNull();
    });

    it("is what the entry hands to the host, under the plugin's id", async () => {
        const registerForgetStep = vi.fn();
        const host = (globalThis as unknown as { GeoLeaf: Record<string, unknown> }).GeoLeaf;
        host.Storage = { registerForgetStep };
        vi.resetModules();
        await import("../entry.js");
        expect(registerForgetStep).toHaveBeenCalledTimes(1);
        expect(registerForgetStep.mock.calls[0]?.[0]).toBe("measure");
        localStorage.setItem(KEY, JSON.stringify(collection));
        (registerForgetStep.mock.calls[0]?.[1] as () => void)();
        expect(localStorage.getItem(KEY)).toBeNull();
    });
});
