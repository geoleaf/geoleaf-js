/**
 */
/* Sprint 5b — coverage for modules/geojson/core.ts */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Mock } from "vitest";

/** The adapter this suite plants on the shared state. */
interface AdapterStub {
    updateLayerData: Mock;
    getLayerRegistry?: () => unknown;
    [key: string]: unknown;
}

/** The shared GeoJSON state, as this suite stubs it. */
interface SharedStateStub {
    layers: Map<string, unknown>;
    map: unknown;
    layerGroup: unknown;
    geoJsonLayer: unknown;
    options: Record<string, unknown>;
    adapter?: AdapterStub;
}

/** The GeoLeaf namespace this suite installs on the global. */
interface GeoLeafStub {
    Core?: { getMap: Mock };
    Utils?: Record<string, unknown>;
    Taxonomy?: { resolvePoiIcon: Mock };
    [key: string]: unknown;
}

const sharedState = vi.hoisted((): SharedStateStub => ({
    layers: new Map(),
    map: null,
    layerGroup: null,
    geoJsonLayer: null,
    options: {},
}));
vi.mock("../../src/kernel/geojson/shared.js", () => ({
    GeoJSONShared: {
        // The store's own writer — not this file's subject, but `updateLayerData` ends in it.
        setLayerCollection: vi.fn(),
        state: sharedState,
    },
}));
import { GeoJSONCore as GeoJSON } from "../../src/kernel/geojson/core.ts";

/** The globals this suite writes. */
const gt = globalThis as { GeoLeaf?: GeoLeafStub; L?: unknown };

/** The installed namespace; throws when the test has not installed it. */
function gl(): GeoLeafStub {
    const ns = gt.GeoLeaf;
    if (ns === undefined) throw new Error("GeoLeaf namespace not installed");
    return ns;
}

/** The planted adapter; throws when the test has not planted it. */
function adapterStub(): AdapterStub {
    const adapter = sharedState.adapter;
    if (adapter === undefined) throw new Error("adapter not planted");
    return adapter;
}

/** Reads the i-th recorded call of a mock; throws when there is none. */
function callAt<T extends unknown[]>(calls: T[], i: number): T {
    const call = calls[i];
    if (call === undefined) throw new Error(`no call #${i}`);
    return call;
}

describe("geojson/core", () => {
    describe("_validateOptions", () => {
        it("returns options when valid", () => {
            const opts = GeoJSON._validateOptions({});
            expect(opts).toBeDefined();
            expect(opts).toEqual({});
        });

        it("warns when map has no addLayer", () => {
            const consoleSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
            GeoJSON._validateOptions({ map: {} });
            expect(consoleSpy).toHaveBeenCalled();
            consoleSpy.mockRestore();
        });

        it("keeps defaultStyle when object", () => {
            const opts = GeoJSON._validateOptions({ defaultStyle: { color: "#f00" } });
            expect(opts.defaultStyle).toEqual({ color: "#f00" });
        });

        it("deletes invalid defaultStyle", () => {
            const opts = GeoJSON._validateOptions({ defaultStyle: "not-an-object" as never });
            expect(opts.defaultStyle).toBeUndefined();
        });

        it("deletes invalid onEachFeature when not a function", () => {
            const opts = GeoJSON._validateOptions({ onEachFeature: "not-a-fn" as never });
            expect(opts.onEachFeature).toBeUndefined();
        });

        it("deletes invalid pointToLayer when not a function", () => {
            const opts = GeoJSON._validateOptions({ pointToLayer: 42 as never });
            expect(opts.pointToLayer).toBeUndefined();
        });

        it("clamps invalid maxZoomOnFit and warns", () => {
            const opts = GeoJSON._validateOptions({ maxZoomOnFit: 99 });
            expect(typeof opts.maxZoomOnFit).toBe("number");
            expect(opts.maxZoomOnFit).toBeLessThanOrEqual(20);
        });

        it("keeps valid maxZoomOnFit", () => {
            const opts = GeoJSON._validateOptions({ maxZoomOnFit: 15 });
            expect(opts.maxZoomOnFit).toBe(15);
        });

        it("uses CONSTANTS.GEOJSON_MAX_ZOOM_ON_FIT when invalid and GeoLeaf.CONSTANTS set", () => {
            const g = (typeof globalThis !== "undefined" ? globalThis : window) as {
                GeoLeaf?: unknown;
            };
            const prev = g.GeoLeaf;
            g.GeoLeaf = { CONSTANTS: { GEOJSON_MAX_ZOOM_ON_FIT: 14 } };
            const opts = GeoJSON._validateOptions({ maxZoomOnFit: 0 });
            expect(opts.maxZoomOnFit).toBe(14);
            g.GeoLeaf = prev;
        });
    });

    describe("getters when no state", () => {
        it("_map is null when no state", () => {
            expect(GeoJSON._map).toBeNull();
        });

        it("_layers is Map when no state", () => {
            expect(GeoJSON._layers).toBeDefined();
            expect(
                GeoJSON._layers instanceof Map ||
                    typeof (GeoJSON._layers as { get?: unknown }).get === "function"
            ).toBe(true);
        });
    });

    describe("filterFeatures", () => {
        it("returns zeros and warns when filterFn is not a function", () => {
            const result = GeoJSON.filterFeatures(123 as never);
            expect(result).toMatchObject({ filtered: 0, total: 0, visible: 0 });
        });
        it("returns zeros when filterFn is null", () => {
            const result = GeoJSON.filterFeatures(null as never);
            expect(result).toMatchObject({ filtered: 0, total: 0, visible: 0 });
        });
        it("dispatches geoleaf:filter:apply (public contract, restored RM-P0)", () => {
            sharedState.layers = new Map();
            const handler = vi.fn();
            document.addEventListener("geoleaf:filter:apply", handler);
            GeoJSON.filterFeatures(() => true);
            document.removeEventListener("geoleaf:filter:apply", handler);
            expect(handler).toHaveBeenCalled();
        });
    });

    describe("getFeatures", () => {
        it("returns empty array when layers is empty", () => {
            sharedState.layers = new Map();
            const result = GeoJSON.getFeatures();
            expect(result).toEqual([]);
        });
        it("filters by layerIds when provided", () => {
            sharedState.layers = new Map();
            const result = GeoJSON.getFeatures({ layerIds: ["lyr1"] });
            expect(result).toEqual([]);
        });
    });

    describe("delegation when LayerManager absent", () => {
        it("removeLayer does not throw when LayerManager null", () => {
            const g = (typeof globalThis !== "undefined" ? globalThis : window) as {
                GeoLeaf?: unknown;
            };
            const prev = g.GeoLeaf;
            g.GeoLeaf = {};
            expect(() => GeoJSON.removeLayer("x")).not.toThrow();
            g.GeoLeaf = prev;
        });
        it("getLayerById returns null when LayerManager null", () => {
            const g = (typeof globalThis !== "undefined" ? globalThis : window) as {
                GeoLeaf?: unknown;
            };
            const prev = g.GeoLeaf;
            g.GeoLeaf = {};
            expect(GeoJSON.getLayerById("x")).toBeNull();
            g.GeoLeaf = prev;
        });
        it("getAllLayers returns [] when LayerManager null", () => {
            const g = (typeof globalThis !== "undefined" ? globalThis : window) as {
                GeoLeaf?: unknown;
            };
            const prev = g.GeoLeaf;
            g.GeoLeaf = {};
            expect(GeoJSON.getAllLayers()).toEqual([]);
            g.GeoLeaf = prev;
        });
    });

    describe("clearFeatureFilter", () => {
        it("calls filterFeatures with always-true predicate", () => {
            const result = GeoJSON.clearFeatureFilter();
            expect(result).toMatchObject({ filtered: 0, total: 0, visible: 0 });
        });
        it("dispatches geoleaf:filter:reset (public contract, restored RM-P0)", () => {
            sharedState.layers = new Map();
            const handler = vi.fn();
            document.addEventListener("geoleaf:filter:reset", handler);
            GeoJSON.clearFeatureFilter();
            document.removeEventListener("geoleaf:filter:reset", handler);
            expect(handler).toHaveBeenCalled();
        });
    });

    describe("branches supplémentaires (T17)", () => {
        let mockLayerManager: Record<string, Mock>;
        let mockLoader: Record<string, Mock>;

        const makeMockNativeMap = () => ({
            createPane: vi.fn(() => ({ style: {} })),
            off: vi.fn(),
            on: vi.fn(),
            addSource: vi.fn(),
        });

        const makeMockAdapter = (nativeMap: unknown) => ({
            getNativeMap: () => nativeMap || makeMockNativeMap(),
            addGeoJSONLayer: vi.fn(),
            getLayerRegistry: vi.fn(() => ({ getSubLayerIds: vi.fn(() => []) })),
        });

        beforeEach(() => {
            vi.clearAllMocks();
            sharedState.layers = new Map();
            sharedState.map = null;
            sharedState.geoJsonLayer = null;
            sharedState.layerGroup = null;
            sharedState.options = {};
            sharedState.adapter = { updateLayerData: vi.fn() };

            mockLayerManager = {
                getLayerById: vi.fn((id: string) => ({ id })),
                getLayerData: vi.fn((id: string) => ({ data: id })),
                getAllLayers: vi.fn(() => ["l1"]),
                showLayer: vi.fn(),
                hideLayer: vi.fn(),
                toggleLayer: vi.fn(),
                removeLayer: vi.fn(),
                setLayerStyle: vi.fn(() => true),
                updateLayerVisibilityByZoom: vi.fn(),
                registerWithLayerManager: vi.fn(),
                detectLayerType: vi.fn(() => "point"),
            };

            mockLoader = {
                loadUrl: vi.fn(() => Promise.resolve({ features: [] })),
                addData: vi.fn(),
                loadFromActiveProfile: vi.fn(() => Promise.resolve([])),
            };

            gt.GeoLeaf = {
                _GeoJSONLayerManager: mockLayerManager,
                _GeoJSONLoader: mockLoader,
            };
        });

        afterEach(() => {
            delete gt.GeoLeaf;
            delete gt.L;
        });

        // ---- init() branches (MapLibre mode) ----

        it("init: no adapter → retourne null", () => {
            expect(GeoJSON.init({})).toBeNull();
        });

        it("init: map without getNativeMap → retourne null", () => {
            expect(GeoJSON.init({ map: {} })).toBeNull();
        });

        it("init: success — sets state.adapter and returns null (MapLibre)", () => {
            const nativeMap = makeMockNativeMap();
            const adapter = makeMockAdapter(nativeMap);
            const result = GeoJSON.init({ map: adapter });
            expect(result).toBeNull();
            expect(sharedState.adapter).toBe(adapter);
            expect(sharedState.map).toBe(nativeMap);
        });

        it("init: uses GeoLeaf.Core.getMap() fallback when options.map absent", () => {
            const nativeMap = makeMockNativeMap();
            const adapter = makeMockAdapter(nativeMap);
            gl().Core = { getMap: vi.fn(() => adapter) };
            GeoJSON.init({});
            expect((gl().Core as { getMap: Mock }).getMap).toHaveBeenCalled();
            expect(sharedState.adapter).toBe(adapter);
        });

        it("init: layerGroup stays null (layer ordering handled by the adapter registry)", () => {
            const nativeMap = makeMockNativeMap();
            const adapter = makeMockAdapter(nativeMap);
            GeoJSON.init({ map: adapter });
            expect(sharedState.layerGroup).toBeNull();
        });

        it("init: _mergeInitOptions avec GeoLeaf.Utils.mergeOptions", () => {
            const nativeMap = makeMockNativeMap();
            const adapter = makeMockAdapter(nativeMap);
            const mergeOptions = vi.fn((a: object, b: object) => ({ ...a, ...b }));
            gl().Utils = { ensureMap: vi.fn(() => adapter), mergeOptions };
            GeoJSON.init({ map: adapter });
            expect(mergeOptions).toHaveBeenCalled();
        });

        // ---- getters with state populated ----

        it("_options getter retourne options via state", () => {
            sharedState.options = { maxZoomOnFit: 14 };
            expect(GeoJSON._options).toEqual({ maxZoomOnFit: 14 });
        });

        // ---- Delegation vers LayerManager ----

        it("getLayerById avec LayerManager → délègue et retourne résultat", () => {
            expect(GeoJSON.getLayerById("l1")).toEqual({ id: "l1" });
            expect(mockLayerManager.getLayerById).toHaveBeenCalledWith("l1");
        });

        it("getLayerData avec LayerManager → délègue", () => {
            GeoJSON.getLayerData("l2");
            expect(mockLayerManager.getLayerData).toHaveBeenCalledWith("l2");
        });

        it("getAllLayers avec LayerManager → délègue", () => {
            expect(GeoJSON.getAllLayers()).toEqual(["l1"]);
            expect(mockLayerManager.getAllLayers).toHaveBeenCalled();
        });

        it("showLayer avec LayerManager → délègue", () => {
            GeoJSON.showLayer("l1");
            expect(mockLayerManager.showLayer).toHaveBeenCalledWith("l1");
        });

        it("hideLayer avec LayerManager → délègue", () => {
            GeoJSON.hideLayer("l2");
            expect(mockLayerManager.hideLayer).toHaveBeenCalledWith("l2");
        });

        it("toggleLayer avec LayerManager → délègue", () => {
            GeoJSON.toggleLayer("l3");
            expect(mockLayerManager.toggleLayer).toHaveBeenCalledWith("l3");
        });

        it("removeLayer avec LayerManager → délègue", () => {
            GeoJSON.removeLayer("l4");
            expect(mockLayerManager.removeLayer).toHaveBeenCalledWith("l4");
        });

        it("setLayerStyle avec LayerManager → retourne true", () => {
            expect(GeoJSON.setLayerStyle("l1", {})).toBe(true);
        });

        // ---- Delegation vers Loader ----

        it("loadFromActiveProfile avec Loader → retourne promise tableau", async () => {
            const result = await GeoJSON.loadFromActiveProfile({});
            expect(Array.isArray(result)).toBe(true);
        });

        // ---- Autres méthodes de délégation ----

        it("_updateLayerVisibilityByZoom avec LayerManager → délègue", () => {
            GeoJSON._updateLayerVisibilityByZoom();
            expect(mockLayerManager.updateLayerVisibilityByZoom).toHaveBeenCalled();
        });

        it("_registerWithLayerManager avec LayerManager → délègue", () => {
            GeoJSON._registerWithLayerManager();
            expect(mockLayerManager.registerWithLayerManager).toHaveBeenCalled();
        });

        it("_detectLayerType avec LayerManager → retourne 'point'", () => {
            expect(GeoJSON._detectLayerType({})).toBe("point");
        });

        it("_detectLayerType sans LayerManager → retourne 'mixed'", () => {
            delete gl()._GeoJSONLayerManager;
            expect(GeoJSON._detectLayerType({})).toBe("mixed");
        });

        // ---- filterFeatures avec layers réels (MapLibre natif) ----

        it("filterFeatures: appelle adapter.updateLayerData avec features visibles", () => {
            const feat1 = { type: "Feature", properties: { keep: true } };
            const feat2 = { type: "Feature", properties: { keep: false } };
            sharedState.layers.set("l1", {
                features: [feat1, feat2],
                geometryType: "point",
                config: {},
            });
            const result = GeoJSON.filterFeatures((f) => (f.properties as { keep: boolean }).keep);
            expect(result.total).toBe(2);
            expect(result.visible).toBe(1);
            expect(result.filtered).toBe(1);
            expect(adapterStub().updateLayerData).toHaveBeenCalledWith("l1", {
                type: "FeatureCollection",
                features: [feat1],
            });
        });

        // ---- updateLayerData: the sub-layers a write may ADD ----
        //
        // The adapter completes a layer's sub-layers when it receives a geometry it could
        // not draw; the entry's own list was read once, at the load.
        describe("updateLayerData — la liste de sous-couches suit ce que l'écriture ajoute", () => {
            const withRegistry = (ids: string[]) => {
                adapterStub().getLayerRegistry = () => ({ getSubLayerIds: () => ids });
            };

            it("une sous-couche ajoutée par l'adaptateur entre dans la fiche de la couche", () => {
                const entry = { features: [], config: {}, _maplibreSubLayerIds: ["gl-l1-circle"] };
                sharedState.layers.set("l1", entry);
                withRegistry(["gl-l1-fill", "gl-l1-line", "gl-l1-circle"]);
                GeoJSON.updateLayerData("l1", { type: "FeatureCollection", features: [] });
                expect(entry._maplibreSubLayerIds).toEqual([
                    "gl-l1-fill",
                    "gl-l1-line",
                    "gl-l1-circle",
                ]);
            });

            // 🛑 Seen in a browser, not here: the entry held the REGISTRY'S OWN array, which
            // grows in place — so the two lists were always equal, and nothing was bound again.
            it("la fiche ne partage pas son tableau avec le registre : elle voit qu'il a grandi", () => {
                const registryIds = ["gl-l1-circle"];
                const entry = { features: [], config: {}, _maplibreSubLayerIds: [...registryIds] };
                sharedState.layers.set("l1", entry);
                withRegistry(registryIds);
                registryIds.unshift("gl-l1-fill");
                GeoJSON.updateLayerData("l1", { type: "FeatureCollection", features: [] });
                expect(entry._maplibreSubLayerIds).toEqual(["gl-l1-fill", "gl-l1-circle"]);
                expect(entry._maplibreSubLayerIds).not.toBe(registryIds);
            });

            it("une écriture qui n'ajoute rien laisse la liste telle quelle — le même tableau", () => {
                const ids = ["gl-l1-circle"];
                const entry = { features: [], config: {}, _maplibreSubLayerIds: ids };
                sharedState.layers.set("l1", entry);
                withRegistry(["gl-l1-circle"]);
                GeoJSON.updateLayerData("l1", { type: "FeatureCollection", features: [] });
                expect(entry._maplibreSubLayerIds).toBe(ids);
            });
        });

        // ---- updateLayerData: the icons of a layer that draws them ----
        //
        // The icon sub-layer draws the features carrying a `symbolId`, which only the first
        // load injected: a layer created empty and filled later drew bare discs.
        describe("updateLayerData — les icônes d'une couche écrite après sa création", () => {
            const point = (props: Record<string, unknown>) => ({
                type: "Feature",
                geometry: { type: "Point", coordinates: [0, 0] },
                properties: props,
            });
            const resolver = () =>
                vi.fn(({ properties }: { properties?: { cat?: unknown } }) =>
                    properties?.cat ? { useIcon: true, symbolId: `icon-${properties.cat}` } : null
                );

            it("une couche `showIconsOnMap` reçoit le `symbolId` de chaque point écrit", () => {
                gl().Taxonomy = { resolvePoiIcon: resolver() };
                sharedState.layers.set("l1", { features: [], config: { showIconsOnMap: true } });
                const data = { type: "FeatureCollection", features: [point({ cat: "a" })] };
                GeoJSON.updateLayerData("l1", data);
                // Tagged BEFORE the source is written: the engine receives the icon.
                const written = callAt(adapterStub().updateLayerData.mock.calls, 0)[1] as {
                    features: { properties: Record<string, unknown> }[];
                };
                expect(written.features[0]?.properties.symbolId).toBe("icon-a");
                // The engine's alone: a table or an export reads the store.
                expect(data.features[0]?.properties).toEqual({ cat: "a" });
                expect(
                    (gl().Taxonomy as { resolvePoiIcon: Mock }).resolvePoiIcon
                ).toHaveBeenCalledWith({
                    layerId: "l1",
                    properties: expect.objectContaining({ cat: "a" }),
                });
            });

            it("un point que la taxonomie ne résout pas reste sans icône", () => {
                gl().Taxonomy = { resolvePoiIcon: resolver() };
                sharedState.layers.set("l1", { features: [], config: { showIconsOnMap: true } });
                const data = { type: "FeatureCollection", features: [point({})] };
                GeoJSON.updateLayerData("l1", data);
                expect(
                    (data.features[0] as ReturnType<typeof point>).properties
                ).not.toHaveProperty("symbolId");
            });

            it("une couche sans `showIconsOnMap` n'interroge pas la taxonomie", () => {
                gl().Taxonomy = { resolvePoiIcon: resolver() };
                sharedState.layers.set("l1", { features: [], config: {} });
                const data = { type: "FeatureCollection", features: [point({ cat: "a" })] };
                GeoJSON.updateLayerData("l1", data);
                expect(
                    (gl().Taxonomy as { resolvePoiIcon: Mock }).resolvePoiIcon
                ).not.toHaveBeenCalled();
                expect(
                    (data.features[0] as ReturnType<typeof point>).properties
                ).not.toHaveProperty("symbolId");
            });

            it("sans la capacité taxonomie, l'écriture passe telle quelle", () => {
                sharedState.layers.set("l1", { features: [], config: { showIconsOnMap: true } });
                const data = { type: "FeatureCollection", features: [point({ cat: "a" })] };
                expect(() => GeoJSON.updateLayerData("l1", data)).not.toThrow();
                expect(adapterStub().updateLayerData).toHaveBeenCalledWith("l1", data);
            });

            it("une donnée qui n'est pas une collection passe telle quelle", () => {
                gl().Taxonomy = { resolvePoiIcon: resolver() };
                sharedState.layers.set("l1", { features: [], config: { showIconsOnMap: true } });
                expect(() => GeoJSON.updateLayerData("l1", null)).not.toThrow();
                expect(
                    (gl().Taxonomy as { resolvePoiIcon: Mock }).resolvePoiIcon
                ).not.toHaveBeenCalled();
            });
        });

        it("filterFeatures: sans features → skip (total=0)", () => {
            sharedState.layers.set("l1", { geometryType: "point", config: {} });
            const result = GeoJSON.filterFeatures(() => true);
            expect(result.total).toBe(0);
            expect(adapterStub().updateLayerData).not.toHaveBeenCalled();
        });

        it("filterFeatures: layerData null → skip", () => {
            sharedState.layers.set("l1", null);
            expect(GeoJSON.filterFeatures(() => true)).toMatchObject({
                filtered: 0,
                total: 0,
                visible: 0,
            });
        });

        it("filterFeatures: une couche ligne est filtrée comme les autres géométries", () => {
            sharedState.layers.set("l1", {
                features: [{ type: "Feature" }],
                geometryType: "linestring",
                config: {},
            });
            const result = GeoJSON.filterFeatures(() => false);
            expect(result.filtered).toBe(1);
            expect(adapterStub().updateLayerData).toHaveBeenCalled();
        });

        it("filterFeatures: un bloc `search` résiduel est ignoré", () => {
            sharedState.layers.set("l1", {
                features: [{ type: "Feature" }],
                geometryType: "point",
                config: { search: { enabled: false } },
            });
            const result = GeoJSON.filterFeatures(() => false);
            expect(result.filtered).toBe(1);
        });

        it("filterFeatures: `{ layerIds }` sur une couche ligne — le chemin de `Layers.setVisibleSubset` — filtre", () => {
            sharedState.layers.set("l1", {
                features: [{ type: "Feature" }, { type: "Feature" }],
                geometryType: "polyline",
                config: {},
            });
            const result = GeoJSON.filterFeatures(() => false, { layerIds: "l1" });
            expect(result).toMatchObject({ filtered: 2, total: 2, visible: 0 });
        });

        // ---- _resolveGeometryFilteredIds branches ----

        it("filterFeatures: layerIds comme string → converti en tableau", () => {
            sharedState.layers.set("l1", {
                features: [{ type: "Feature" }],
                geometryType: "point",
                config: {},
            });
            sharedState.layers.set("l2", {
                features: [{ type: "Feature" }],
                geometryType: "point",
                config: {},
            });
            const result = GeoJSON.filterFeatures(() => true, { layerIds: "l1" });
            expect(result.total).toBe(1);
        });

        it("filterFeatures: geometryType='poi' → alias vers point", () => {
            sharedState.layers.set("l1", {
                features: [{ type: "Feature" }],
                geometryType: "point",
                config: {},
            });
            sharedState.layers.set("l2", {
                features: [{ type: "Feature" }],
                geometryType: "line",
                config: {},
            });
            expect(GeoJSON.filterFeatures(() => true, { geometryType: "poi" }).total).toBe(1);
        });

        it("filterFeatures: geometryType='route' → alias vers line", () => {
            sharedState.layers.set("l1", {
                features: [{ type: "Feature" }],
                geometryType: "line",
                config: {},
            });
            expect(GeoJSON.filterFeatures(() => true, { geometryType: "route" }).total).toBe(1);
        });

        it("filterFeatures: geometryType='linestring' → alias vers line", () => {
            sharedState.layers.set("l1", {
                features: [{ type: "Feature" }],
                geometryType: "line",
                config: {},
            });
            expect(GeoJSON.filterFeatures(() => true, { geometryType: "linestring" }).total).toBe(
                1
            );
        });

        it("filterFeatures: geometryType='area' → alias vers polygon", () => {
            sharedState.layers.set("l1", {
                features: [{ type: "Feature" }],
                geometryType: "polygon",
                config: {},
            });
            expect(GeoJSON.filterFeatures(() => true, { geometryType: "area" }).total).toBe(1);
        });

        it("filterFeatures: geometryType sans alias → comparaison directe", () => {
            sharedState.layers.set("l1", {
                features: [{ type: "Feature" }],
                geometryType: "custom-type",
                config: {},
            });
            expect(GeoJSON.filterFeatures(() => true, { geometryType: "custom-type" }).total).toBe(
                1
            );
        });

        it("filterFeatures: geometryType non correspondant → layer exclu", () => {
            sharedState.layers.set("l1", {
                features: [{ type: "Feature" }],
                geometryType: "point",
                config: {},
            });
            expect(GeoJSON.filterFeatures(() => true, { geometryType: "line" }).total).toBe(0);
        });

        it("filterFeatures: layerIds tableau — seuls les layers listés traités", () => {
            sharedState.layers.set("l1", {
                features: [{ type: "Feature" }],
                geometryType: "point",
                config: {},
            });
            sharedState.layers.set("l2", {
                features: [{ type: "Feature" }],
                geometryType: "point",
                config: {},
            });
            const result = GeoJSON.filterFeatures(() => true, { layerIds: ["l1"] });
            expect(result.total).toBe(1);
        });

        // ---- getFeatures branches ----

        it("getFeatures: filtre par geometryTypes", () => {
            sharedState.layers.set("l1", {
                geometryType: "point",
                features: [{ id: 1 }, { id: 2 }],
            });
            sharedState.layers.set("l2", { geometryType: "line", features: [{ id: 3 }] });
            const result = GeoJSON.getFeatures({ geometryTypes: ["point"] });
            expect(result).toHaveLength(2);
            result.forEach((f) => expect(f._layerId).toBe("l1"));
        });

        it("getFeatures: filtre par layerIds", () => {
            sharedState.layers.set("l1", { geometryType: "point", features: [{ id: 1 }] });
            sharedState.layers.set("l2", { geometryType: "line", features: [{ id: 2 }] });
            const result = GeoJSON.getFeatures({ layerIds: ["l2"] });
            expect(result).toHaveLength(1);
            expect(result[0]?._layerId).toBe("l2");
        });

        it("getFeatures: feature non-objet (null, string) → skippé", () => {
            sharedState.layers.set("l1", {
                geometryType: "point",
                features: [null, "str", { id: 1 }],
            });
            expect(GeoJSON.getFeatures()).toHaveLength(1);
        });

        it("getFeatures: layerSet ne contenant pas le layer → skip", () => {
            sharedState.layers.set("l1", { geometryType: "point", features: [{ id: 1 }] });
            expect(GeoJSON.getFeatures({ layerIds: ["l99"] })).toHaveLength(0);
        });

        it("getFeatures: geometrySet ne correspondant pas → skip", () => {
            sharedState.layers.set("l1", { geometryType: "line", features: [{ id: 1 }] });
            expect(GeoJSON.getFeatures({ geometryTypes: ["point"] })).toHaveLength(0);
        });

        // ---- _validateOptions: maxZoomOnFit ----

        it("_validateOptions: maxZoomOnFit=0 sans GeoLeaf.CONSTANTS → fallback 18", () => {
            delete gt.GeoLeaf;
            const opts = GeoJSON._validateOptions({ maxZoomOnFit: 0 });
            expect(opts.maxZoomOnFit).toBe(18);
        });

        it("_validateOptions: maxZoomOnFit valide (10) → conservé tel quel", () => {
            const opts = GeoJSON._validateOptions({ maxZoomOnFit: 10 });
            expect(opts.maxZoomOnFit).toBe(10);
        });
    });
});
