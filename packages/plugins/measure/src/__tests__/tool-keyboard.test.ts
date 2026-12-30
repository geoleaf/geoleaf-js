/**
 * Tests for tool-keyboard.ts — measuring through the core's keyboard pointer.
 *
 * The core's pointer is stood in for by a seam whose session callbacks the test calls, as the
 * reticle, typed coordinates or a click would. Each tool measures once and gives the tool back;
 * a run too short, cancelled or replaced measures nothing. The result is said once.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
    MapAccessPointSessionOptions,
    MapAccessSeam,
    MapAccessLatLng,
} from "@geoleaf/host-runtime";

vi.mock("../annotation-overlays.js", () => ({ createOverlay: vi.fn() }));

import { createOverlay } from "../annotation-overlays.js";
import { getMeasureConfig } from "../config.js";
import { initLayers } from "../draw-layers.js";
import {
    clearEngineCollection,
    getEngineCollection,
    getSession,
    initEngine,
    setOnFeatureAdded,
} from "../measure-engine.js";
import { announceMeasureResult } from "../recap.js";
import { measuresWithKeyboard } from "../tools/keyboard-kinds.js";
import { measureWithKeyboard, stopKeyboardMeasure } from "../tools/tool-keyboard.js";
import { installMockGeoLeaf, uninstallMockGeoLeaf, makeMockMaplibreMap } from "./setup.js";

/** The seam, with the last session's callbacks kept for the test to drive. */
function fakeAccess() {
    let session: MapAccessPointSessionOptions | null = null;
    const stop = vi.fn();
    let pick: (p: MapAccessLatLng | null) => void = () => {};
    const access = {
        isEnabled: () => true,
        openFeature: () => true,
        pickExtent: () => Promise.resolve(null),
        pickPoint: vi.fn(() => new Promise<MapAccessLatLng | null>((r) => (pick = r))),
        startPointSession: vi.fn((options: MapAccessPointSessionOptions) => {
            session = options;
            return Promise.resolve({ points: () => [], stop });
        }),
    } satisfies MapAccessSeam;
    return {
        access,
        stop,
        run: () => {
            if (!session) throw new Error("no session started");
            return session;
        },
        pick: (p: MapAccessLatLng | null) => pick(p),
    };
}

const A = { lng: 2.3, lat: 48.85 };
const B = { lng: 2.4, lat: 48.85 };
const C = { lng: 2.4, lat: 48.9 };

/** Lets the pending promises settle. */
async function settle(): Promise<void> {
    for (let i = 0; i < 4; i++) await Promise.resolve();
}

beforeEach(() => {
    const gl = installMockGeoLeaf();
    initLayers(gl._nativeMap as ReturnType<typeof makeMockMaplibreMap>);
    initEngine(getMeasureConfig());
});

afterEach(() => {
    stopKeyboardMeasure();
    clearEngineCollection();
    setOnFeatureAdded(() => {});
    uninstallMockGeoLeaf();
    vi.clearAllMocks();
    document.getElementById("gl-live-polite")?.remove();
    document.getElementById("gl-live-assertive")?.remove();
});

describe("which tools", () => {
    it("drives the pointing tools, not the GPS nor an unknown id", () => {
        for (const t of ["distance", "polygon", "rect", "circle", "annotation-tooltip"] as const) {
            expect(measuresWithKeyboard(t)).toBe(true);
        }
        expect(measuresWithKeyboard("gps")).toBe(false);
        expect(measuresWithKeyboard(null)).toBe(false);
    });
});

describe("distance", () => {
    it("adds a vertex per point, removes the last on undo, measures on finish", async () => {
        const f = fakeAccess();
        const done = vi.fn();
        const button = document.createElement("button");
        measureWithKeyboard(f.access, "distance", done, button);
        expect(f.access.startPointSession).toHaveBeenCalledWith(
            expect.objectContaining({
                prompt: "measure.tool.distance",
                returnFocusTo: button,
            })
        );
        const run = f.run();
        run.onPoint(A, 0);
        run.onPoint(C, 1);
        run.onUndo?.(C);
        expect(getSession()?.vertices).toEqual([[2.3, 48.85]]);
        run.onPoint(B, 1);
        run.onFinish?.([A, B]);
        const [feature] = getEngineCollection().features;
        expect(feature?.geometry).toEqual({
            type: "LineString",
            coordinates: [
                [2.3, 48.85],
                [2.4, 48.85],
            ],
        });
        expect(done).toHaveBeenCalledTimes(1);
        await settle();
    });

    it("measures nothing from a run finished with one point, or cancelled", () => {
        const f = fakeAccess();
        measureWithKeyboard(f.access, "distance", () => {});
        f.run().onPoint(A, 0);
        f.run().onFinish?.([A]);
        measureWithKeyboard(f.access, "distance", () => {});
        f.run().onPoint(A, 0);
        f.run().onPoint(B, 1);
        f.run().onCancel?.([A, B]);
        expect(getEngineCollection().features).toHaveLength(0);
        expect(getSession()).toBeNull();
    });
});

describe("polygon", () => {
    it("closes three points into an area", () => {
        const f = fakeAccess();
        measureWithKeyboard(f.access, "polygon", () => {});
        [A, B, C].forEach((p, i) => f.run().onPoint(p, i));
        f.run().onFinish?.([A, B, C]);
        const [feature] = getEngineCollection().features;
        expect(feature?.geometry.type).toBe("Polygon");
        expect(feature?.properties?.areaM2).toBeGreaterThan(0);
    });

    it("measures nothing from two points", () => {
        const f = fakeAccess();
        measureWithKeyboard(f.access, "polygon", () => {});
        f.run().onPoint(A, 0);
        f.run().onPoint(B, 1);
        f.run().onFinish?.([A, B]);
        expect(getEngineCollection().features).toHaveLength(0);
    });
});

describe("rectangle and circle — two points for a drag", () => {
    it("spans a rectangle between two corners, and stops the run itself", async () => {
        const f = fakeAccess();
        const done = vi.fn();
        measureWithKeyboard(f.access, "rect", done);
        await settle();
        f.run().onPoint(A, 0);
        f.run().onPoint(C, 1);
        const [feature] = getEngineCollection().features;
        expect(feature?.properties?.measureType).toBe("rect");
        expect(f.stop).toHaveBeenCalled();
        expect(done).toHaveBeenCalledTimes(1);
    });

    it("draws a circle from its centre and a point of its edge", () => {
        const f = fakeAccess();
        measureWithKeyboard(f.access, "circle", () => {});
        f.run().onPoint(A, 0);
        f.run().onPoint(B, 1);
        const [feature] = getEngineCollection().features;
        expect(feature?.properties?.measureType).toBe("circle");
        expect(feature?.properties?.radiusM).toBeGreaterThan(7000);
    });

    it("forgets the first corner on undo", () => {
        const f = fakeAccess();
        measureWithKeyboard(f.access, "rect", () => {});
        f.run().onPoint(A, 0);
        f.run().onUndo?.(A);
        f.run().onPoint(B, 0);
        expect(getEngineCollection().features).toHaveLength(0);
    });
});

describe("annotation", () => {
    it("places the label at the point chosen", async () => {
        const f = fakeAccess();
        const done = vi.fn();
        measureWithKeyboard(f.access, "annotation-tooltip", done);
        f.pick(A);
        await settle();
        expect(createOverlay).toHaveBeenCalledWith([2.3, 48.85]);
        expect(done).toHaveBeenCalledTimes(1);
    });

    it("places nothing when the choice is cancelled", async () => {
        const f = fakeAccess();
        measureWithKeyboard(f.access, "annotation-tooltip", () => {});
        f.pick(null);
        await settle();
        expect(createOverlay).not.toHaveBeenCalled();
    });
});

describe("a run replaced", () => {
    it("ends the run under way without measuring, and says so once", async () => {
        const f = fakeAccess();
        const done = vi.fn();
        measureWithKeyboard(f.access, "distance", done);
        await settle();
        f.run().onPoint(A, 0);
        f.run().onPoint(B, 1);
        stopKeyboardMeasure();
        stopKeyboardMeasure();
        expect(f.stop).toHaveBeenCalled();
        expect(done).toHaveBeenCalledTimes(1);
        expect(getEngineCollection().features).toHaveLength(0);
    });
});

/** What the polite region was given under the result's key — written into it after a delay. */
function said(): string | undefined {
    return document.querySelector<HTMLElement>('#gl-live-polite [data-gl-key="measure:result"]')
        ?.dataset["glText"];
}

describe("the result, said", () => {
    const units = { distance: "km", area: "ha" } as const;
    const decimals = { distance: 1, area: 1 };

    it("says a finished distance once, politely", () => {
        announceMeasureResult(
            {
                type: "Feature",
                geometry: { type: "LineString", coordinates: [] },
                properties: { measureType: "distance", lengthM: 1500, createdAt: "" },
            },
            units,
            decimals
        );
        expect(said()).toBe("measure.announce.distance");
    });

    it("says nothing for an annotation", () => {
        announceMeasureResult(
            {
                type: "Feature",
                geometry: { type: "Point", coordinates: [0, 0] },
                properties: { measureType: "annotation-tooltip", createdAt: "" },
            },
            units,
            decimals
        );
        expect(said()).toBeUndefined();
    });
});
