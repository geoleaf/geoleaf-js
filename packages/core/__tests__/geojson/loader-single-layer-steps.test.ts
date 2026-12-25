/**
 * What one layer load hands over, step by step.
 *
 * Characterisation of four hand-overs of the MapLibre load no other suite held: the line hit
 * band given to the adapter, the sub-layer ids recorded with the layer, the visibility
 * recalculation asked of the layer manager, and the opt-in perf line.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    LoaderSingleLayer,
    setupSingleLayerDeps,
} from "../../src/kernel/geojson/loader/single-layer.js";
import type { LoaderDependencies } from "../../src/kernel/geojson/loader/loader-types.js";
import { runLifecycleTeardowns } from "../../src/kernel/shared/lifecycle.js";

const info = vi.hoisted(() => vi.fn());
vi.mock("../../src/utils/general/di-accessors.js", () => ({
    getLog: () => ({ debug: vi.fn(), info, warn: vi.fn(), error: vi.fn() }),
}));

const state = vi.hoisted(() => ({
    layers: new Map<string, unknown>(),
    map: null as unknown,
    options: {},
    adapter: null as unknown,
}));
vi.mock("../../src/kernel/geojson/shared.js", () => ({ GeoJSONShared: { state } }));

const REGISTRY_IDS = ["gl-lyr-line", "gl-lyr-line-hit"];
const updateLayerVisibilityByZoom = vi.fn();
const addGeoJSONLayer = vi.fn();
const perfHost = window as unknown as { __GEOLEAF_PERF__?: boolean };

const data = () => ({
    type: "FeatureCollection",
    features: Array.from({ length: 3 }, (_, i) => ({
        type: "Feature",
        properties: { id: `f${i}` },
        geometry: {
            type: "LineString",
            coordinates: [
                [0, 0],
                [1, 1],
            ],
        },
    })),
});

function deps(): LoaderDependencies {
    return {
        getLayerManager: () => ({ updateLayerVisibilityByZoom, setLayerStyle: vi.fn() }),
        getLoader: () => undefined,
        getConfig: () => ({
            getActiveProfileId: () => null,
            get: (key: string) => (key === "ui.lineHitTolerance" ? 14 : null),
        }),
        getFeatureValidator: () => undefined,
        getLayerConfig: () => ({
            buildLayerOptions: () => ({}),
            inferGeometryType: () => "line",
            loadDefaultStyle: vi.fn().mockResolvedValue(null),
        }),
        getVectorTiles: () => null,
        getCluster: () => undefined,
        getUtils: () => undefined,
        getNotifications: () => null,
        getCore: () => undefined,
        getPopupTooltip: () => undefined,
        getLabels: () => null,
        getWorkerManager: () => ({ isAvailable: () => false }),
        getDataConverter: () => ({ autoConvert: (x: unknown) => x }),
        getNormalizer: () => undefined,
        getAllLayerConfigs: () => undefined,
        setAllLayerConfigs: () => {},
    } as unknown as LoaderDependencies;
}

async function load() {
    setupSingleLayerDeps(deps());
    return LoaderSingleLayer._loadSingleLayer(
        "lyr",
        "Ma couche",
        { _cachedData: data() } as never,
        {}
    );
}

const perfLines = (): string[] =>
    info.mock.calls.map((c) => String(c[0])).filter((line) => line.startsWith("[Perf][detail]"));

describe("loader — ce qu'un chargement de couche remet", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        runLifecycleTeardowns();
        state.layers = new Map();
        state.map = {
            addLayer: vi.fn(),
            fitBounds: vi.fn(),
            getCenter: () => ({ lat: 4 }),
            getLayer: () => undefined,
            on: vi.fn(),
            off: vi.fn(),
        };
        state.adapter = {
            addGeoJSONLayer,
            setLayerZoomRange: vi.fn(),
            showLayer: vi.fn(),
            hideLayer: vi.fn(),
            getNativeMap: () => state.map,
            getLayerRegistry: () => ({ getSubLayerIds: () => REGISTRY_IDS }),
        };
        (globalThis as Record<string, unknown>).GeoLeaf = {
            Config: { get: () => null, getActiveProfileId: () => null },
        };
    });

    afterEach(() => {
        delete perfHost.__GEOLEAF_PERF__;
        vi.restoreAllMocks();
        (globalThis as Record<string, unknown>).GeoLeaf = undefined;
    });

    it("la bande de saisie des lignes du profil est remise à l'adaptateur", async () => {
        await load();
        expect(addGeoJSONLayer.mock.calls[0]?.[2]).toMatchObject({ lineHitTolerance: 14 });
    });

    it("les sous-couches du registre sont enregistrées avec la couche, en COPIE", async () => {
        await load();
        const recorded = state.layers.get("lyr") as { _maplibreSubLayerIds?: string[] };
        expect(recorded._maplibreSubLayerIds).toEqual(REGISTRY_IDS);
        expect(recorded._maplibreSubLayerIds).not.toBe(REGISTRY_IDS);
    });

    it("le gestionnaire de couches recalcule la visibilité par zoom, une fois", async () => {
        await load();
        expect(updateLayerVisibilityByZoom).toHaveBeenCalledTimes(1);
    });

    it("sans mesure activée, aucune ligne de détail n'est écrite", async () => {
        await load();
        expect(perfLines()).toEqual([]);
    });

    it("mesure activée : une ligne par couche, avec ses trois durées et son compte", async () => {
        perfHost.__GEOLEAF_PERF__ = true;
        let now = 0;
        vi.spyOn(performance, "now").mockImplementation(() => (now += 10));
        await load();
        expect(perfLines()).toHaveLength(1);
        const line = perfLines()[0] ?? "";
        expect(line).toMatch(
            /^\[Perf\]\[detail\] lyr: convert=\d+\.\dms styleWait=\d+\.\dms addSource=\d+\.\dms feats=3$/
        );
        // A clock that advances between two readings never measures zero.
        expect(line).not.toMatch(/=0\.0ms/);
    });
});
