/**
 * Re-pushing native `minzoom`/`maxzoom` when latitude drifts.
 *
 * A scale bound only becomes a zoom level THROUGH latitude: the same 1:X is
 * worth ~1 zoom less at 60°N than at the equator. A range set at load thus
 * drifts as the map travels north/south — and the engine (which renders)
 * would fall out of tune with the legend (which reports). Zoom itself
 * changes NOTHING in the conversion: hence `moveend` and not `zoomend`.
 *
 * The latitude watcher goes through `bindZoomRangeSync`, the real path:
 * exporting the internal function just to test it would have created a
 * consumer-less export — which the orphan gate refuses, rightly.
 *
 * The other trigger is a style CHANGE: a new style may widen or narrow the
 * scale window, and nothing in the latitude watcher sees it. Measured in a
 * real Chromium: a style moved from 1:17 500 000 to 1:60 000 000 kept its
 * native minzoom at 3.686 until the map travelled 5° — the widened layer
 * stayed invisible at the zoom it should have appeared at.
 */
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
const state: {
    layers: Map<string, { id: string; currentStyle: unknown }>;
    adapter: unknown;
    map: unknown;
} = { layers: new Map(), adapter: null, map: null };
vi.mock("../../src/kernel/geojson/shared.js", () => ({
    GeoJSONShared: {
        get state() {
            return state;
        },
    },
}));
vi.mock("../../src/utils/general/di-accessors.js", () => ({
    getLog: () => ({ debug: vi.fn(), warn: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));
import {
    bindZoomRangeSync,
    syncLayerZoomRange,
} from "../../src/kernel/geojson/layers/zoom-range-sync.js";
import { scaleToZoom } from "../../src/utils/general/scale-utils.js";

const GUYANE = { minScale: 4611074, maxScale: 1126 };

const G = globalThis as typeof globalThis & { GeoLeaf?: unknown };

/** Reads a value the case expects present; throws, as the untyped read did, when it is not. */
function must<T>(value: T | null | undefined): T {
    if (value === null || value === undefined) throw new TypeError("expected a value");
    return value;
}

describe("geojson/zoom-range-sync", () => {
    let setLayerZoomRange: Mock<
        (id: string, minZoom: number | null, maxZoom: number | null) => void
    >;
    let handlers: Record<string, (() => void) | undefined>;
    let lat: number;

    /** Fake map whose latitude is driven. */
    const makeMap = () =>
        ({
            on: (evt: string, fn: () => void) => (handlers[evt] = fn),
            getCenter: () => ({ lat, lng: 0 }),
        }) as never;

    const moveTo = (newLat: number) => {
        lat = newLat;
        must(handlers.moveend)();
    };

    const addLayer = (id: string, scaleConfig: object | null) =>
        state.layers.set(id, { id, currentStyle: scaleConfig ? { scaleConfig } : {} });

    beforeEach(() => {
        setLayerZoomRange = vi.fn();
        handlers = {};
        lat = 4;
        state.layers = new Map();
        state.adapter = { setLayerZoomRange };
        state.map = null;
        G.GeoLeaf = undefined;
    });

    it("s'abonne à moveend — pas à zoomend : le zoom ne change pas la conversion", () => {
        bindZoomRangeSync(makeMap());
        expect(handlers.moveend).toBeTypeOf("function");
        expect(handlers.zoomend).toBeUndefined();
    });

    it("pousse la plage convertie à la latitude courante", () => {
        addLayer("cours_eau", GUYANE);
        bindZoomRangeSync(makeMap());
        moveTo(4);

        const [id, minZoom, maxZoom] = must(setLayerZoomRange.mock.calls[0]);
        expect(id).toBe("cours_eau");
        expect(minZoom).toBeCloseTo(6, 2);
        expect(maxZoom).toBeCloseTo(18, 2);
    });

    it("ne re-pousse pas tant que la latitude n'a pas dérivé", () => {
        addLayer("cours_eau", GUYANE);
        bindZoomRangeSync(makeMap());
        moveTo(4);
        setLayerZoomRange.mockClear();

        moveTo(4.5); // sous le seuil
        expect(setLayerZoomRange).not.toHaveBeenCalled();
    });

    it("re-pousse au-delà du seuil, avec des bornes différentes", () => {
        addLayer("cours_eau", GUYANE);
        bindZoomRangeSync(makeMap());
        moveTo(4);
        const premierMin = must(setLayerZoomRange.mock.calls[0])[1] as number;
        setLayerZoomRange.mockClear();

        moveTo(50);
        expect(setLayerZoomRange).toHaveBeenCalledTimes(1);
        // Further north, the same denominator lands at a lower zoom.
        expect(must(setLayerZoomRange.mock.calls[0])[1]).toBeLessThan(premierMin);
    });

    it("ignore les couches sans scaleConfig", () => {
        addLayer("sans_contrainte", null);
        bindZoomRangeSync(makeMap());
        moveTo(4);
        expect(setLayerZoomRange).not.toHaveBeenCalled();
    });

    it("efface la plage quand les bornes sont désactivées", () => {
        addLayer("desactivee", { minScale: 0, maxScale: null });
        bindZoomRangeSync(makeMap());
        moveTo(4);
        expect(setLayerZoomRange).toHaveBeenCalledWith("desactivee", null, null);
    });

    it("ne fait rien si l'adaptateur ignore l'opération", () => {
        addLayer("cours_eau", GUYANE);
        state.adapter = {}; // pas de setLayerZoomRange
        bindZoomRangeSync(makeMap());
        expect(() => moveTo(4)).not.toThrow();
        expect(setLayerZoomRange).not.toHaveBeenCalled();
    });

    it("ignore une latitude non exploitable", () => {
        addLayer("cours_eau", GUYANE);
        bindZoomRangeSync(makeMap());
        moveTo(Number.NaN);
        expect(setLayerZoomRange).not.toHaveBeenCalled();
    });

    it("repart d'une ardoise vierge quand une nouvelle carte est liée", () => {
        addLayer("cours_eau", GUYANE);
        bindZoomRangeSync(makeMap());
        moveTo(4);
        setLayerZoomRange.mockClear();

        // A new map at the same latitude: without a reset, the drift would
        // be judged nil and the range never set on the recreated map.
        bindZoomRangeSync(makeMap());
        moveTo(4);
        expect(setLayerZoomRange).toHaveBeenCalled();
    });

    describe("syncLayerZoomRange — à l'application d'un style", () => {
        /** Binds a map, settles the ratchet at `startLat`, and forgets the calls. */
        const settleAt = (startLat: number) => {
            const map = makeMap();
            state.map = map;
            bindZoomRangeSync(map);
            moveTo(startLat);
            setLayerZoomRange.mockClear();
        };

        const restyle = (id: string, scaleConfig: object | null) => {
            must(state.layers.get(id)).currentStyle = scaleConfig ? { scaleConfig } : {};
        };

        it("repousse la plage d'une couche restylée, sans attendre une dérive de latitude", () => {
            addLayer("cours_eau", { minScale: 17_500_000, maxScale: null });
            settleAt(4);

            restyle("cours_eau", { minScale: 60_000_000, maxScale: null });
            expect(syncLayerZoomRange("cours_eau")).toBe(true);

            expect(setLayerZoomRange).toHaveBeenCalledTimes(1);
            const [id, minZoom, maxZoom] = must(setLayerZoomRange.mock.calls[0]);
            expect(id).toBe("cours_eau");
            expect(minZoom).toBeCloseTo(scaleToZoom(60_000_000, 4) as number, 6);
            expect(minZoom).toBeLessThan(scaleToZoom(17_500_000, 4) as number);
            expect(maxZoom).toBeNull();
        });

        it("convertit à la latitude COURANTE, même sous le seuil de dérive", () => {
            addLayer("cours_eau", GUYANE);
            settleAt(4);
            moveTo(5.5); // under the threshold: the ratchet pushes nothing
            expect(setLayerZoomRange).not.toHaveBeenCalled();

            restyle("cours_eau", { minScale: 60_000_000, maxScale: 1126 });
            syncLayerZoomRange("cours_eau");
            expect(must(setLayerZoomRange.mock.calls[0])[1]).toBeCloseTo(
                scaleToZoom(60_000_000, 5.5) as number,
                6
            );
        });

        it("ne touche à aucune autre couche", () => {
            addLayer("cours_eau", GUYANE);
            addLayer("routes", GUYANE);
            settleAt(4);

            restyle("cours_eau", { minScale: 60_000_000, maxScale: 1126 });
            syncLayerZoomRange("cours_eau");
            expect(setLayerZoomRange.mock.calls.map(([id]) => id)).toEqual(["cours_eau"]);
        });

        it("laisse le cliquet de dérive où il était", () => {
            addLayer("cours_eau", GUYANE);
            settleAt(4);
            lat = 5;
            syncLayerZoomRange("cours_eau");
            setLayerZoomRange.mockClear();

            // 1.5° from the ratchet's 4°: still nothing. Had the per-layer push
            // moved the ratchet to 5°, 6.5° would ALSO have pushed nothing.
            moveTo(5.5);
            expect(setLayerZoomRange).not.toHaveBeenCalled();
            moveTo(6);
            expect(setLayerZoomRange).toHaveBeenCalledTimes(1);
        });

        it("efface la plage quand le nouveau style ne déclare aucune fenêtre d'échelle", () => {
            addLayer("cours_eau", GUYANE);
            settleAt(4);

            restyle("cours_eau", null);
            syncLayerZoomRange("cours_eau");
            expect(setLayerZoomRange).toHaveBeenCalledWith("cours_eau", null, null);
        });

        it("ne fait rien pour une couche inconnue, sans carte, ou sans l'opération", () => {
            addLayer("cours_eau", GUYANE);
            settleAt(4);

            expect(syncLayerZoomRange("inconnue")).toBe(false);
            state.adapter = {};
            expect(syncLayerZoomRange("cours_eau")).toBe(false);
            state.adapter = { setLayerZoomRange };
            state.map = null;
            expect(syncLayerZoomRange("cours_eau")).toBe(false);
            expect(setLayerZoomRange).not.toHaveBeenCalled();
        });
    });
});
