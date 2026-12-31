/**
 */
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
vi.mock("../../src/utils/log/index.js", () => ({
    Log: { info: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}));
const warn = vi.hoisted(() => vi.fn());
vi.mock("../../src/utils/general/di-accessors.js", () => ({
    getLog: () => ({ info: vi.fn(), warn, debug: vi.fn() }),
}));

// var (not let/const) so jest.mock hoisting can access it via closure
let _sharedState:
    { layers: Map<string, Record<string, unknown>>; options: object; map: unknown } | undefined;
vi.mock("../../src/kernel/geojson/shared.js", () => ({
    GeoJSONShared: {
        get state() {
            return _sharedState;
        },
    },
}));

const _g = (typeof globalThis !== "undefined" ? globalThis : window) as typeof globalThis & {
    L?: unknown;
    GeoLeaf?: Record<string, unknown> | undefined;
};

/** Reads a value the case expects present; throws, as the untyped read did, when it is not. */
function must<T>(value: T | null | undefined): T {
    if (value === null || value === undefined) throw new TypeError("expected a value");
    return value;
}

// S5 (presets build): vector-tiles moved out of the geojson kernel into its own capability.
// The tests stay here — what they exercise is the layer-loading path, which is geojson's.
import { VectorTiles } from "../../src/capabilities/vector-tiles/vector-tiles.js";

describe("geojson/vector-tiles", () => {
    afterEach(() => {
        delete _g.L;
    });

    describe("shouldUseVectorTiles", () => {
        // No longer checks L.vectorGrid — requires an absolute tile URL.
        it("returns false when no vectorTiles config", () => {
            expect(VectorTiles.shouldUseVectorTiles({})).toBe(false);
            expect(VectorTiles.shouldUseVectorTiles({ id: "x" })).toBe(false);
        });
        it("returns false when vectorTiles.enabled is false", () => {
            expect(
                VectorTiles.shouldUseVectorTiles({
                    vectorTiles: {
                        enabled: false,
                        tilesUrl: "https://tiles.example.com/{z}/{x}/{y}.pbf",
                    },
                })
            ).toBe(false);
        });
        it("🛑 returns false when `enabled` is ABSENT, even with an absolute url", () => {
            // The spec: removing `enabled` hands the layer back to GeoJSON. Only `false` did.
            expect(
                VectorTiles.shouldUseVectorTiles({
                    vectorTiles: { tilesUrl: "https://tiles.example.com/{z}/{x}/{y}.pbf" },
                })
            ).toBe(false);
        });
        it("returns false when enabled but no url provided", () => {
            expect(VectorTiles.shouldUseVectorTiles({ vectorTiles: { enabled: true } })).toBe(
                false
            );
        });
        it("says why a layer that enables tiles without an absolute address is read as GeoJSON", () => {
            warn.mockClear();
            VectorTiles.shouldUseVectorTiles({ id: "off", vectorTiles: { enabled: false } });
            expect(warn).not.toHaveBeenCalled();
            VectorTiles.shouldUseVectorTiles({
                id: "parcels",
                vectorTiles: { enabled: true, tilesDirectory: "tiles" },
            });
            expect(warn).toHaveBeenCalledTimes(1);
            expect(warn.mock.calls[0]?.[0]).toContain('"parcels"');
            expect(warn.mock.calls[0]?.[0]).toContain("tilesUrl");
        });
        it("returns true when absolute https url is provided", () => {
            expect(
                VectorTiles.shouldUseVectorTiles({
                    vectorTiles: {
                        enabled: true,
                        tilesUrl: "https://tiles.example.com/{z}/{x}/{y}.pbf",
                    },
                })
            ).toBe(true);
        });
        it("returns true when url starts with /", () => {
            expect(
                VectorTiles.shouldUseVectorTiles({
                    vectorTiles: { enabled: true, tilesUrl: "/tiles/{z}/{x}/{y}.pbf" },
                })
            ).toBe(true);
        });
        it("returns false when url is a relative path", () => {
            expect(
                VectorTiles.shouldUseVectorTiles({
                    vectorTiles: { enabled: true, tilesUrl: "relative/tiles" },
                })
            ).toBe(false);
        });
        it("returns true for a pmtiles:// address of an absolute archive", () => {
            expect(
                VectorTiles.shouldUseVectorTiles({
                    vectorTiles: {
                        enabled: true,
                        tilesUrl: "pmtiles://https://data.example.org/zones.pmtiles",
                    },
                })
            ).toBe(true);
        });
        it("returns false for a pmtiles:// address of a relative archive", () => {
            expect(
                VectorTiles.shouldUseVectorTiles({
                    vectorTiles: { enabled: true, tilesUrl: "pmtiles://zones.pmtiles" },
                })
            ).toBe(false);
        });
    });

    describe("_getVTConfig", () => {
        it("returns null for null def", () => {
            expect(VectorTiles._getVTConfig(null)).toBeNull();
        });
        it("returns def.vectorTiles when object", () => {
            const vt = { enabled: true };
            expect(VectorTiles._getVTConfig({ vectorTiles: vt })).toBe(vt);
        });
        it("returns def.data.vectorTiles when def.vectorTiles missing", () => {
            const vt = { tilesUrl: "/tiles" };
            expect(VectorTiles._getVTConfig({ data: { vectorTiles: vt } })).toBe(vt);
        });
        it("returns null when neither present", () => {
            expect(VectorTiles._getVTConfig({ id: "x" })).toBeNull();
        });
    });

    describe("_resolveTileUrl", () => {
        it("returns vtConfig.url when url starts with http", () => {
            const def = {};
            const vtConfig = { tilesUrl: "https://tiles.example.com/{z}/{x}/{y}.pbf" };
            expect(VectorTiles._resolveTileUrl(def, vtConfig)).toBe(vtConfig.tilesUrl);
        });
        it("returns vtConfig.url when url starts with /", () => {
            const def = {};
            const vtConfig = { tilesUrl: "/tiles/{z}/{x}/{y}.pbf" };
            expect(VectorTiles._resolveTileUrl(def, vtConfig)).toBe(vtConfig.tilesUrl);
        });
        it("builds path from profileId and _layerDirectory when no absolute url", () => {
            const def = { _profileId: "p1", _layerDirectory: "layer-a" };
            const vtConfig = {};
            const before = _g.GeoLeaf;
            _g.GeoLeaf = undefined;
            expect(VectorTiles._resolveTileUrl(def, vtConfig)).toBe(
                "profiles/p1/layer-a/tiles/{z}/{x}/{y}.pbf"
            );
            _g.GeoLeaf = before;
        });
        it("uses Config.get data.profilesBasePath when available", () => {
            const def = { _profileId: "p1", _layerDirectory: "layer-a" };
            const vtConfig = { tilesDirectory: "vt" };
            const before = _g.GeoLeaf;
            _g.GeoLeaf = {
                Config: {
                    get: (k: string) => (k === "data" ? { profilesBasePath: "custom" } : null),
                },
            };
            expect(VectorTiles._resolveTileUrl(def, vtConfig)).toBe(
                "custom/p1/layer-a/vt/{z}/{x}/{y}.pbf"
            );
            _g.GeoLeaf = before;
        });
        it("returns vtConfig.url when url starts with //", () => {
            const def = {};
            const vtConfig = { tilesUrl: "//cdn.example.com/tiles/{z}/{x}/{y}.pbf" };
            expect(VectorTiles._resolveTileUrl(def, vtConfig)).toBe(vtConfig.tilesUrl);
        });
        it("hands a .pmtiles archive over as its pmtiles:// address, query string kept", () => {
            const vtConfig = { tilesUrl: "https://data.example.org/zones.pmtiles?v=2" };
            expect(VectorTiles._resolveTileUrl({}, vtConfig)).toBe(
                "pmtiles://https://data.example.org/zones.pmtiles?v=2"
            );
        });
        it("keeps a pmtiles:// address as declared", () => {
            const vtConfig = { tilesUrl: "pmtiles:///tiles/zones.pmtiles" };
            expect(VectorTiles._resolveTileUrl({}, vtConfig)).toBe(vtConfig.tilesUrl);
        });
        it("leaves a template that merely contains .pmtiles in a path segment untouched", () => {
            const vtConfig = { tilesUrl: "https://x/a.pmtiles/{z}/{x}/{y}.pbf" };
            expect(VectorTiles._resolveTileUrl({}, vtConfig)).toBe(vtConfig.tilesUrl);
        });
        it("returns vtConfig.url when profileId missing (fallback)", () => {
            const def = { _layerDirectory: "d" };
            const vtConfig = { tilesUrl: "https://tiles.example.com/{z}/{x}/{y}.pbf" };
            expect(VectorTiles._resolveTileUrl(def, vtConfig)).toBe(vtConfig.tilesUrl);
        });
    });
});

describe("geojson/vector-tiles — branches T18", () => {
    let mockMap: Record<string, unknown>;
    let adapterMock: {
        addVectorTileLayer: Mock;
        updateVectorTileLayerStyle: Mock;
        getNativeMap: Mock;
    };

    beforeEach(() => {
        // MapLibre native API — no Leaflet/VectorGrid dependency.
        mockMap = {
            addLayer: vi.fn(),
            removeLayer: vi.fn(),
            addSource: vi.fn(),
            getSource: vi.fn().mockReturnValue(undefined),
            getLayer: vi.fn().mockReturnValue(undefined),
            setPaintProperty: vi.fn(),
        };
        // Socle B.1: VT delegates all MapLibre building to the adapter.
        adapterMock = {
            addVectorTileLayer: vi.fn().mockReturnValue(["gl-layer1-fill"]),
            updateVectorTileLayerStyle: vi.fn(),
            getNativeMap: vi.fn().mockReturnValue(mockMap),
        };
        _g.GeoLeaf = { Core: { getMap: () => adapterMock } };
        _sharedState = {
            layers: new Map(),
            options: { defaultStyle: {}, maxZoomOnFit: 18 },
            map: mockMap,
        };
    });

    afterEach(() => {
        delete _g.L;
        delete _g.GeoLeaf;
        _sharedState = undefined;
    });

    // ── _resolveTileUrl missing branch ────────────────────────────
    describe("_resolveTileUrl — null fallback", () => {
        it("returns null when no url and no profileId/layerDir", () => {
            delete _g.GeoLeaf;
            expect(VectorTiles._resolveTileUrl({}, {})).toBeNull();
        });
    });

    // ── updateLayerStyle ─────────────────────────────────────────
    describe("updateLayerStyle", () => {
        it("returns early when no layerData", () => {
            expect(() => VectorTiles.updateLayerStyle("missing", {})).not.toThrow();
        });

        it("returns early when layerData.isVectorTile is false", () => {
            must(_sharedState).layers.set("l1", { isVectorTile: false });
            expect(() => VectorTiles.updateLayerStyle("l1", {})).not.toThrow();
        });

        it("returns early when vtLayer is null", () => {
            must(_sharedState).layers.set("l1", {
                isVectorTile: true,
                vtLayerName: "x",
                layer: null,
            });
            expect(() => VectorTiles.updateLayerStyle("l1", {})).not.toThrow();
        });

        it("returns early when vtLayer has no options", () => {
            must(_sharedState).layers.set("l1", {
                isVectorTile: true,
                vtLayerName: "x",
                layer: {},
            });
            expect(() => VectorTiles.updateLayerStyle("l1", {})).not.toThrow();
        });

        it("delegates to adapter.updateVectorTileLayerStyle for existing sub-layers", () => {
            must(_sharedState).layers.set("l1", {
                isVectorTile: true,
                vtLayerName: "myLayer",
                layer: null,
                _maplibreSubLayerIds: ["l1-fill"],
            });
            VectorTiles.updateLayerStyle("l1", { defaultStyle: { color: "#f00" } });
            expect(adapterMock.updateVectorTileLayerStyle).toHaveBeenCalledWith(
                "l1",
                ["l1-fill"],
                expect.objectContaining({ resolvedStyle: { color: "#f00" } })
            );
        });

        it("🛑 a FLAT style — what the style selector hands over — is the resolved style", () => {
            // The style selector unwraps the style file into a flat paint (`{ color, … }`, plus
            // `styleRules`): neither `defaultStyle` nor `style`, so no `resolvedStyle` was sent,
            // and a style change dropped the layer back to its base defaults.
            must(_sharedState).layers.set("l1", {
                isVectorTile: true,
                vtLayerName: "myLayer",
                layer: null,
                _maplibreSubLayerIds: ["l1-line"],
            });
            VectorTiles.updateLayerStyle("l1", { color: "#0a0", weight: 3 });
            expect(adapterMock.updateVectorTileLayerStyle).toHaveBeenCalledWith(
                "l1",
                ["l1-line"],
                expect.objectContaining({ resolvedStyle: { color: "#0a0", weight: 3 } })
            );
        });

        it("does not throw when _maplibreSubLayerIds is empty", () => {
            must(_sharedState).layers.set("l1", {
                isVectorTile: true,
                vtLayerName: "myLayer",
                layer: null,
                _maplibreSubLayerIds: [],
            });
            expect(() => VectorTiles.updateLayerStyle("l1", null)).not.toThrow();
        });
    });

    // ── loadVectorTileLayer ──────────────────────────────────────
    describe("loadVectorTileLayer", () => {
        it("throws when no vtConfig", async () => {
            await expect(VectorTiles.loadVectorTileLayer("id1", "L", {}, {})).rejects.toThrow(
                "No vectorTiles config"
            );
        });

        it("throws when tileUrl cannot be resolved", async () => {
            // no _profileId/_layerDirectory, no url → null
            const def = { vectorTiles: { enabled: true } };
            await expect(VectorTiles.loadVectorTileLayer("id1", "L", def, {})).rejects.toThrow(
                "Cannot resolve tile URL"
            );
        });

        it("loads layer successfully and adds to state", async () => {
            const def = {
                id: "layer1",
                _profileId: "p1",
                _layerDirectory: "dir-a",
                vectorTiles: { enabled: true, interactive: false },
                zIndex: 450,
            };
            const result = await VectorTiles.loadVectorTileLayer("layer1", "Layer 1", def, {});
            expect(result).toMatchObject({ id: "layer1", isVectorTile: true, featureCount: 0 });
            expect(must(_sharedState).layers.has("layer1")).toBe(true);
            // Socle B.1: VT delegates building to the adapter (no direct native addSource).
            expect(adapterMock.addVectorTileLayer).toHaveBeenCalledWith(
                "layer1",
                expect.objectContaining({
                    tileUrl: expect.any(String),
                    sourceLayer: "layer1",
                    geometryType: expect.any(String),
                })
            );
        });

        it("hands the adapter the layer's credit and licence, and none when it declares neither", async () => {
            const def = (data: Record<string, unknown>) => ({
                id: "roads",
                _profileId: "p1",
                _layerDirectory: "dir-r",
                vectorTiles: { enabled: true },
                data,
            });
            const spec = () => must(adapterMock.addVectorTileLayer.mock.calls.at(-1))[1];
            await VectorTiles.loadVectorTileLayer(
                "roads",
                "R",
                def({ attribution: "© OSM France", licence: "ODbL" }),
                {}
            );
            expect(spec().attribution).toBe("© OSM France · ODbL");
            await VectorTiles.loadVectorTileLayer("roads", "R", def({}), {});
            expect(spec()).not.toHaveProperty("attribution");
        });

        // The hit band of the layer's lines: the layer's tolerance, else the profile's, else 6 —
        // none when the tiles are not interactive, since the band only serves a gesture.
        it("hands the adapter the line hit tolerance — layer, profile, default, none", async () => {
            const def = (over: Record<string, unknown>) => ({
                id: "roads",
                _profileId: "p1",
                _layerDirectory: "dir-r",
                geometry: "line",
                ...over,
            });
            const spec = () => must(adapterMock.addVectorTileLayer.mock.calls.at(-1))[1];
            const config = (value: number | undefined) => ({
                get: (key: string) => (key === "ui.lineHitTolerance" ? value : undefined),
            });

            must(_g.GeoLeaf).Config = config(undefined);
            await VectorTiles.loadVectorTileLayer(
                "roads",
                "R",
                def({ vectorTiles: { enabled: true } }),
                {}
            );
            expect(spec().lineHitTolerance).toBe(6);

            must(_g.GeoLeaf).Config = config(9);
            await VectorTiles.loadVectorTileLayer(
                "roads",
                "R",
                def({ vectorTiles: { enabled: true } }),
                {}
            );
            expect(spec().lineHitTolerance).toBe(9);

            await VectorTiles.loadVectorTileLayer(
                "roads",
                "R",
                def({ vectorTiles: { enabled: true }, interaction: { lineHitTolerance: 3 } }),
                {}
            );
            expect(spec().lineHitTolerance).toBe(3);

            await VectorTiles.loadVectorTileLayer(
                "roads",
                "R",
                def({ vectorTiles: { enabled: true, interactive: false } }),
                {}
            );
            expect(spec().lineHitTolerance).toBe(0);
        });

        // The GeoJSON loader arms a layer's labels as it loads it; the vector-tile branch did not,
        // so a VT layer that no theme re-styles — one created through `Layers.create()` — never
        // armed the labels it declared.
        it("arms the layer's labels when its definition declares them", async () => {
            const initializeLayerLabels = vi.fn();
            _g.GeoLeaf = { Core: { getMap: () => adapterMock }, Labels: { initializeLayerLabels } };
            const def = {
                id: "vtl",
                _profileId: "p1",
                _layerDirectory: "dir-l",
                vectorTiles: { enabled: true, interactive: false },
                labels: { enabled: true, field: "NAM" },
            };
            await VectorTiles.loadVectorTileLayer("vtl", "L", def, {});
            expect(initializeLayerLabels).toHaveBeenCalledWith("vtl");
        });

        it("leaves labels alone when neither the definition nor a style declares them", async () => {
            const initializeLayerLabels = vi.fn();
            _g.GeoLeaf = { Core: { getMap: () => adapterMock }, Labels: { initializeLayerLabels } };
            const def = {
                id: "vtn",
                _profileId: "p1",
                _layerDirectory: "dir-n",
                vectorTiles: { enabled: true, interactive: false },
            };
            await VectorTiles.loadVectorTileLayer("vtn", "L", def, {});
            expect(initializeLayerLabels).not.toHaveBeenCalled();
        });

        // Measured on the shipped bundle (26/09/2026): at boot the profile loader created a VT layer
        // while the map's style was still loading, and MapLibre THREW "Style is not done loading" —
        // the layer failed, and only a later pass of the theme applier created it. And a style
        // event landing before `isStyleLoaded()` flips must not be taken for the flip itself.
        it("🛑 waits for the map's style before building the layer — MapLibre throws while it loads", async () => {
            let loaded = false;
            const listeners = new Map<string, Set<() => void>>();
            mockMap.isStyleLoaded = () => loaded;
            mockMap.on = vi.fn((type: string, fn: () => void) => {
                if (!listeners.has(type)) listeners.set(type, new Set());
                must(listeners.get(type)).add(fn);
            });
            mockMap.off = vi.fn((type: string, fn: () => void) => listeners.get(type)?.delete(fn));
            const emit = (type: string) => [...(listeners.get(type) ?? [])].forEach((fn) => fn());
            const settle = async () => {
                for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
            };
            adapterMock.addVectorTileLayer = vi.fn(() => {
                if (!loaded) throw new Error("Style is not done loading.");
                return ["gl-vts-fill"];
            });
            const def = {
                id: "vts",
                _profileId: "p1",
                _layerDirectory: "dir-s",
                vectorTiles: { enabled: true, interactive: false },
            };

            const pending = VectorTiles.loadVectorTileLayer("vts", "L", def, {});
            pending.catch(() => {});
            await settle();
            emit("styledata"); // lands before the flip: nothing is built yet
            await settle();
            expect(adapterMock.addVectorTileLayer).not.toHaveBeenCalled();

            loaded = true;
            emit("sourcedata"); // the emission that carries the flip
            await expect(pending).resolves.toMatchObject({ id: "vts", isVectorTile: true });
            expect(adapterMock.addVectorTileLayer).toHaveBeenCalledTimes(1);
            // Detached from all three once ready.
            expect([...listeners.values()].every((set) => set.size === 0)).toBe(true);
        });

        it("calls LayerManager.updateLayerVisibilityByZoom when present", async () => {
            const updateFn = vi.fn();
            _g.GeoLeaf = {
                Core: { getMap: () => adapterMock },
                _GeoJSONLayerManager: { updateLayerVisibilityByZoom: updateFn },
            };
            const def = {
                id: "layer2",
                _profileId: "p1",
                _layerDirectory: "dir-b",
                vectorTiles: { enabled: true, interactive: false },
                zIndex: 450,
            };
            await VectorTiles.loadVectorTileLayer("layer2", "L", def, {});
            expect(updateFn).toHaveBeenCalled();
        });
    });
});
