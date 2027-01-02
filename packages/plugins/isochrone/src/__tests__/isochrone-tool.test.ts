/**
 * @geoleaf-plugins/isochrone — the tool and its options
 *
 * The point comes from a click, from the core's pointer or from « my position »; what is given up
 * computes nothing, however late it answers; the zones stay when the tool is left.
 */
import { createFakeInterface } from "@geoleaf/build-config/vitest/fake-interface.mjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { listLayers, moveLayer } from "../controller.js";
import {
    closeIsochrone,
    destroyIsochrone,
    openIsochrone,
    registerIsochrone,
    toggleIsochrone,
} from "../isochrone-api.js";
import type { IsochroneOutcome, IsochroneRequest } from "../model.js";
import { registerProvider } from "../provider.js";
import { createFakeMap, type FakeMap } from "./fake-map.js";

const AREA = { type: "Polygon", coordinates: [] } as const;

const host = globalThis as { GeoLeaf?: unknown };
const previous = host.GeoLeaf;

let map: FakeMap | null;
let page: ReturnType<typeof createFakeInterface>;
/** The messages of the application: where a failure is said. */
const error = vi.fn();

/** The core's GPS, as `GeoLeaf.Geolocation` exposes it: a fix held by default. */
let gpsEnabled: boolean;
let gps: { active: boolean; userPosition: { lat: number; lng: number } | null };
let answer: (request: IsochroneRequest) => Promise<IsochroneOutcome>;
const asked = vi.fn();

registerProvider("panel-engine", () => ({
    id: "panel-engine",
    attribution: "© Panel data",
    limits: { maxContours: 4, maxMinutes: 60 },
    isochrone: (request) => {
        asked(request);
        return answer(request);
    },
}));

/** An engine that answers every duration. */
async function everyZone(request: IsochroneRequest): Promise<IsochroneOutcome> {
    return { ok: true, contours: request.minutes.map((minutes) => ({ minutes, geometry: AREA })) };
}

/** An engine that answers only once its request is cancelled. */
function untilCancelled(request: IsochroneRequest): Promise<IsochroneOutcome> {
    return new Promise((resolve) =>
        request.signal.addEventListener("abort", () => resolve({ ok: false, reason: "aborted" }))
    );
}

/** Lets the pending promises settle. */
async function settle(): Promise<void> {
    for (let i = 0; i < 5; i++) await Promise.resolve();
}

const labels = (): (string | undefined)[] =>
    page.options().map((o) => o.label ?? o.text ?? o.heading);
const pressed = (): (string | undefined)[] =>
    page
        .options()
        .filter((o) => o.isPressed)
        .map((o) => o.label);

/** Clicks the map, and lets the answer come. */
async function clickMap(lng = 55.45, lat = -20.88): Promise<void> {
    for (const handler of [...(map?.clickHandlers ?? [])]) handler({ latlng: { lng, lat } });
    await settle();
    await settle();
}

/** Mounts `GeoLeaf.MapAccess`, its `pickPoint` answering what `next` resolves. */
function mountMapAccess(next: Promise<{ lng: number; lat: number } | null>) {
    const pickPoint = vi.fn(() => next);
    (host.GeoLeaf as Record<string, unknown>).MapAccess = {
        isEnabled: () => true,
        openFeature: () => true,
        pickPoint,
        pickExtent: () => Promise.resolve(null),
        startPointSession: () => Promise.resolve({ points: () => [], stop: () => {} }),
    };
    return pickPoint;
}

beforeEach(() => {
    map = createFakeMap();
    document.body.append(map.container);
    page = createFakeInterface();
    answer = everyZone;
    asked.mockClear();
    error.mockClear();
    host.GeoLeaf = {
        Config: {
            get: (key: string, fallback: unknown) =>
                key === "modules.isochrone"
                    ? {
                          provider: "panel-engine",
                          endpoint: "https://engine.test",
                          durations: [5, 10, 15],
                      }
                    : fallback,
        },
        Core: { getMap: () => map },
        Geolocation: { isEnabled: () => gpsEnabled, getState: () => gps },
        UI: page.UI,
        _UINotifications: { error },
    };
    gpsEnabled = true;
    gps = { active: true, userPosition: { lat: -21.1, lng: 55.5 } };
    registerIsochrone();
});

afterEach(() => {
    destroyIsochrone();
    host.GeoLeaf = previous;
    document.body.replaceChildren();
});

describe("what is offered", () => {
    it("the profile's modes and durations, its choices made, and the ways to give the point", () => {
        openIsochrone();
        expect(labels()).toEqual([
            "isochrone.mode.label",
            "isochrone.mode.car",
            "isochrone.mode.foot",
            "isochrone.mode.bike",
            "isochrone.form.durations",
            ...Array(3).fill("isochrone.form.minutes"),
            "isochrone.origin.label",
            "isochrone.form.pick",
            "isochrone.form.myPosition",
            "isochrone.status.picking",
            "isochrone.list.label",
            undefined, // the zones themselves
        ]);
        expect(pressed()).toEqual([
            "isochrone.mode.car",
            ...Array(3).fill("isochrone.form.minutes"),
            "isochrone.form.pick",
        ]);
    });

    it("no « my position » where the profile turns the GPS off, no typed point without the pointer", () => {
        gpsEnabled = false;
        openIsochrone();
        expect(labels()).not.toContain("isochrone.form.myPosition");
        expect(labels()).not.toContain("isochrone.form.type");
    });

    it("says that no map is mounted", () => {
        map = null;
        openIsochrone();
        expect(error).toHaveBeenCalledWith("isochrone.error.noMap");
        expect(pressed()).not.toContain("isochrone.form.pick");
    });

    it("the button starts the tool, then leaves it", () => {
        toggleIsochrone();
        expect(page.UI.getOpenMapTool()).toBe("isochrone.tool");
        toggleIsochrone();
        expect(page.UI.getOpenMapTool()).toBeNull();
        expect(map?.clickHandlers.size).toBe(0);
    });
});

describe("a point clicked on the map", () => {
    it("is waited for as soon as the tool starts, and computes once", async () => {
        openIsochrone();
        page.press("isochrone.mode.foot");
        await clickMap();
        expect(asked).toHaveBeenCalledWith(
            expect.objectContaining({ origin: [55.45, -20.88], mode: "foot", minutes: [5, 10, 15] })
        );
        expect(labels()).toContain("isochrone.status.done");
        // 🛑 A press meant for the map must not send another request.
        await clickMap();
        expect(asked).toHaveBeenCalledTimes(1);
        page.press("isochrone.form.pick");
        await clickMap();
        expect(asked).toHaveBeenCalledTimes(2);
    });

    it("is no longer waited for once its button is pressed again", async () => {
        openIsochrone();
        page.press("isochrone.form.pick");
        expect(labels()).not.toContain("isochrone.status.picking");
        await clickMap();
        expect(asked).not.toHaveBeenCalled();
    });

    it("🛑 keeps the choices from one start to the next", async () => {
        openIsochrone();
        page.press("isochrone.mode.bike");
        closeIsochrone();
        openIsochrone();
        expect(pressed()).toContain("isochrone.mode.bike");
    });
});

describe("a computation", () => {
    it("is refused without a duration, before any request", async () => {
        openIsochrone();
        const first = labels().indexOf("isochrone.form.minutes");
        for (let i = 0; i < 3; i++) page.options()[first + i]?.run?.(false);
        expect(pressed()).not.toContain("isochrone.form.minutes");
        await clickMap();
        expect(asked).not.toHaveBeenCalled();
        expect(error).toHaveBeenCalledWith("isochrone.error.noDuration");
    });

    it("says its failure as a message of the application", async () => {
        answer = async () => ({ ok: false, reason: "timeout" });
        openIsochrone();
        await clickMap();
        expect(error).toHaveBeenCalledWith("isochrone.error.noServer");
        expect(labels()).not.toContain("isochrone.status.computing");
    });

    it("says a failure of its own, and leaves no rejection that nobody hears", async () => {
        const unheard: unknown[] = [];
        const hear = (reason: unknown): void => void unheard.push(reason);
        process.on("unhandledRejection", hear);
        openIsochrone();
        Object.defineProperty(map, "addGeoJSONLayer", {
            value: () => {
                throw new Error("the map refuses");
            },
        });
        await clickMap();
        await new Promise((resolve) => setTimeout(resolve, 5));
        process.off("unhandledRejection", hear);
        expect(unheard).toEqual([]);
        expect(error).toHaveBeenCalledWith("isochrone.error.malformed");
        expect(labels()).not.toContain("isochrone.status.computing");
    });

    it("🛑 says that the server does not cover the place, instead of a speck nobody sees", async () => {
        // What Valhalla answers far from its data: a success, 200 metres wide, for half an hour.
        const speck = {
            type: "Polygon",
            coordinates: [
                [
                    [2.35, 48.85],
                    [2.353, 48.85],
                    [2.353, 48.852],
                    [2.35, 48.85],
                ],
            ],
        } as const;
        answer = async ({ minutes }) => ({
            ok: true,
            contours: minutes.map((m) => ({ minutes: m, geometry: speck })),
        });
        openIsochrone();
        await clickMap();
        expect(error).toHaveBeenCalledWith("isochrone.error.notCovered");
        expect(listLayers()).toEqual([]);
    });

    it("🛑 offers « Cancel » alone while it runs, where the point was asked for", async () => {
        answer = untilCancelled;
        openIsochrone();
        const rank = labels().indexOf("isochrone.form.pick");
        await clickMap();
        expect(labels().indexOf("isochrone.form.cancel")).toBe(rank);
        expect(labels()).not.toContain("isochrone.form.pick");
        page.press("isochrone.form.cancel");
        await settle();
        await settle();
        expect(labels()).toContain("isochrone.form.pick");
        expect(labels()).toContain("isochrone.status.cancelled");
    });

    it("still draws its zones once the tool is left, and the zones stay", async () => {
        let reply: (o: IsochroneOutcome) => void = () => {};
        answer = () => new Promise((r) => (reply = r));
        openIsochrone();
        await clickMap();
        closeIsochrone();
        reply({ ok: true, contours: [5, 10, 15].map((minutes) => ({ minutes, geometry: AREA })) });
        await settle();
        await settle();
        expect(listLayers()).toHaveLength(3);
    });
});

describe("my position", () => {
    it("computes from the fix held", async () => {
        openIsochrone();
        page.press("isochrone.form.myPosition");
        await settle();
        await settle();
        expect(asked).toHaveBeenCalledWith(expect.objectContaining({ origin: [55.5, -21.1] }));
    });

    it("says that no fix came, and asks the engine nothing", async () => {
        gps = { active: false, userPosition: null };
        openIsochrone();
        page.press("isochrone.form.myPosition");
        await settle();
        expect(error).toHaveBeenCalledWith("isochrone.error.noPosition");
        expect(asked).not.toHaveBeenCalled();
    });

    it.each([
        ["« Cancel »", (): void => page.press("isochrone.form.cancel")],
        ["leaving the tool", (): void => closeIsochrone()],
    ])("🛑 given up by %s, a late fix computes nothing", async (_name, giveUp) => {
        gps = { active: true, userPosition: null };
        openIsochrone();
        page.press("isochrone.form.myPosition");
        await settle();
        expect(labels()).toContain("isochrone.form.cancel");
        giveUp();
        gps.userPosition = { lat: 1, lng: 2 };
        document.dispatchEvent(
            new CustomEvent("geoleaf:geoloc:poschange", { detail: { lat: 1, lng: 2 } })
        );
        await settle();
        await settle();
        expect(asked).not.toHaveBeenCalled();
    });
});

describe("a point given through the core's pointer", () => {
    it("computes from it, without the GPS nor the click", async () => {
        gpsEnabled = false;
        const pickPoint = mountMapAccess(Promise.resolve({ lng: 55.45, lat: -20.88 }));
        openIsochrone();
        page.press("isochrone.form.type");
        expect(pickPoint).toHaveBeenCalledWith(
            expect.objectContaining({ prompt: "isochrone.form.pickPrompt" })
        );
        expect(map?.clickHandlers.size).toBe(0);
        await settle();
        await settle();
        expect(asked).toHaveBeenCalledWith(expect.objectContaining({ origin: [55.45, -20.88] }));
    });

    it("computes nothing when the choice is cancelled", async () => {
        mountMapAccess(Promise.resolve(null));
        openIsochrone();
        page.press("isochrone.form.type");
        await settle();
        expect(asked).not.toHaveBeenCalled();
        expect(labels()).not.toContain("isochrone.status.pickingPointer");
    });

    it("🛑 computes nothing from a point chosen after the tool was left", async () => {
        let resolve: (p: { lng: number; lat: number }) => void = () => {};
        mountMapAccess(new Promise((r) => (resolve = r)));
        openIsochrone();
        page.press("isochrone.form.type");
        closeIsochrone();
        resolve({ lng: 1, lat: 2 });
        await settle();
        await settle();
        expect(asked).not.toHaveBeenCalled();
    });
});

describe("the zones, under the options", () => {
    const rows = (): string[] =>
        [...page.holder.querySelectorAll<HTMLElement>(".gl-isochrone__row")].map(
            (row) => row.dataset.id ?? ""
        );

    it("are listed once drawn, and follow a change made through the API", async () => {
        openIsochrone();
        expect(rows()).toEqual([]);
        await clickMap();
        expect(rows()).toHaveLength(3);
        const [top = "", second = ""] = listLayers().map((l) => l.id);
        moveLayer(top, 1);
        expect(rows().slice(0, 2)).toEqual([second, top]);
    });

    it("are all removed at once, and the focus stays there", async () => {
        openIsochrone();
        await clickMap();
        page.holder.querySelector<HTMLButtonElement>(".gl-isochrone__clear")?.click();
        expect(listLayers()).toEqual([]);
        expect(document.activeElement).toBe(page.holder.querySelector(".gl-isochrone__layers"));
    });

    it("leave no « zones added » behind once they are gone", async () => {
        openIsochrone();
        await clickMap();
        expect(labels()).toContain("isochrone.status.done");
        page.holder.querySelector<HTMLButtonElement>(".gl-isochrone__clear")?.click();
        expect(labels()).not.toContain("isochrone.status.done");
    });

    it("go with the application", async () => {
        openIsochrone();
        await clickMap();
        destroyIsochrone();
        expect(document.querySelector(".gl-isochrone__layers")).toBeNull();
    });
});
