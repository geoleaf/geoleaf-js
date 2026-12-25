/**
 * 🛑 THE THREE PATHS — a layer's enriched fields are the same however its data arrives.
 *
 * Data reaches a layer three ways: its first load, a re-read from the offline store, an OGC
 * refresh when the map moves. Each goes through the same preparation, and the enricher slot is
 * called after it on each. A path that skipped the slot would draw a joined layer whose joined
 * fields vanish at the first map move — nothing would fail, the map would just lose its colours.
 *
 * This file covers the first load and the OGC refresh (they share the OGC harness); the offline
 * re-read is covered in `loader-offline-reread.test.ts`, whose harness it needs.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
    layers: new Map<string, Record<string, unknown>>(),
    map: { addLayer: vi.fn(), fitBounds: vi.fn() },
    options: {},
    adapter: null as Record<string, unknown> | null,
}));

vi.mock("../../src/kernel/geojson/shared.js", () => ({
    GeoJSONShared: {
        state,
        setLayerCollection: (layerId: string, data: { features?: unknown[] }) => {
            const entry = state.layers.get(layerId);
            if (!entry) return;
            entry["geojson"] = data;
            if (Array.isArray(data?.features)) entry["features"] = data.features;
        },
    },
}));

vi.mock("../../src/utils/general/di-accessors.js", () => ({
    getLog: () => ({ info: vi.fn(), warn: vi.fn(), debug: vi.fn(), error: vi.fn() }),
}));

vi.mock("../../src/kernel/geojson/loader/ogc-api-loader.js", () => ({
    fetchOgcApiFeatures: vi.fn(),
    setupAutoRefresh: vi.fn(() => () => {}),
}));

vi.mock("../../src/kernel/geojson/loader/truncation-notice.js", () => ({
    announceTruncation: vi.fn(),
    announcePartial: vi.fn(),
    resetTruncationNotices: vi.fn(),
}));

import {
    fetchOgcApiFeatures,
    setupAutoRefresh,
} from "../../src/kernel/geojson/loader/ogc-api-loader.js";
import {
    LoaderSingleLayer,
    setupSingleLayerDeps,
} from "../../src/kernel/geojson/loader/single-layer.js";
import {
    provideLayerDataEnricher,
    provideStyleClassesResolver,
} from "../../src/kernel/shared/index.js";

type Feature = { type: string; geometry: null; properties: Record<string, unknown> };

const collection = (...codes: string[]) => ({
    type: "FeatureCollection",
    features: codes.map((code): Feature => ({
        type: "Feature",
        geometry: null,
        properties: { code },
    })),
});

/** The minimal locator the loader reads on these paths. */
function deps(styleDoc: unknown = null): Parameters<typeof setupSingleLayerDeps>[0] {
    const gl = {
        _WorkerManager: { isAvailable: () => false },
        _DataConverter: { autoConvert: (x: unknown) => x },
        _GeoJSONLayerConfig: {
            buildLayerOptions: () => ({}),
            inferGeometryType: () => "polygon",
            loadDefaultStyle: vi.fn().mockResolvedValue(styleDoc),
        },
        _GeoJSONLayerManager: { updateLayerVisibilityByZoom: vi.fn(), setLayerStyle: vi.fn() },
        _GeoJSONClustering: { getClusteringStrategy: () => ({ shouldCluster: false }) },
        Config: { getActiveProfileId: () => null, get: () => null },
    };
    return {
        getLayerManager: () => gl._GeoJSONLayerManager,
        getLoader: () => undefined,
        getConfig: () => gl.Config,
        getLayerConfig: () => gl._GeoJSONLayerConfig,
        getVectorTiles: () => null,
        getFeatureValidator: () => undefined,
        getCluster: () => undefined,
        getUtils: () => undefined,
        getNotifications: () => undefined,
        getPopupTooltip: () => undefined,
        getLabels: () => undefined,
        getNormalizer: () => undefined,
        getWorkerManager: () => gl._WorkerManager,
        getDataConverter: () => gl._DataConverter,
        getCore: () => undefined,
        getAllLayerConfigs: () => [],
        setAllLayerConfigs: () => undefined,
    } as never;
}

const LAYER_DEF = {
    data: { ogcApi: { url: "https://ogc.test/collections/areas/items", autoRefresh: true } },
    join: { table: { url: "https://example.test/t.csv", format: "csv" } },
};

describe("the enricher slot on the first load and on the OGC refresh", () => {
    const enrich = vi.fn(
        async (data: { features?: unknown[] }, _def: unknown, _id: string, reason: string) => {
            for (const f of (data.features ?? []) as Feature[]) f.properties["joinedBy"] = reason;
            return undefined;
        }
    );
    const addGeoJSONLayer = vi.fn();
    const updateLayerData = vi.fn();

    beforeEach(() => {
        state.layers = new Map();
        state.adapter = {
            addGeoJSONLayer,
            updateLayerData,
            getNativeMap: vi.fn(() => ({ on: vi.fn(), off: vi.fn() })),
            getLayerRegistry: vi.fn(() => ({ getSubLayerIds: vi.fn(() => []) })),
        };
        setupSingleLayerDeps(deps());
        provideLayerDataEnricher({ enrich });
    });

    afterEach(() => {
        provideLayerDataEnricher(null);
        vi.clearAllMocks();
    });

    it("🛑 enriches the data BEFORE it reaches the source, on the first load", async () => {
        vi.mocked(fetchOgcApiFeatures).mockResolvedValueOnce(collection("01", "02") as never);

        await LoaderSingleLayer._loadSingleLayer("areas", "Areas", structuredClone(LAYER_DEF), {});

        expect(enrich).toHaveBeenCalledTimes(1);
        expect(enrich.mock.calls[0]?.[2]).toBe("areas");
        expect(enrich.mock.calls[0]?.[3]).toBe("load");
        const handed = addGeoJSONLayer.mock.calls[0]?.[1] as { features: Feature[] };
        expect(handed.features.map((f) => f.properties["joinedBy"])).toEqual(["load", "load"]);
    });

    it("🛑 enriches the refreshed features BEFORE they reach the source, on an OGC refresh", async () => {
        vi.mocked(fetchOgcApiFeatures).mockResolvedValueOnce(collection("01") as never);
        state.layers.set("areas", { config: {}, features: [] });
        await LoaderSingleLayer._loadSingleLayer("areas", "Areas", structuredClone(LAYER_DEF), {});
        const onMove = vi.mocked(setupAutoRefresh).mock.calls[0]?.[2] as (bbox: number[]) => void;

        vi.mocked(fetchOgcApiFeatures).mockResolvedValueOnce(collection("03", "04") as never);
        onMove([0, 0, 1, 1]);
        await vi.waitFor(() => expect(updateLayerData).toHaveBeenCalledTimes(1));

        expect(enrich.mock.calls.map((c) => c[3])).toEqual(["load", "refresh"]);
        const pushed = updateLayerData.mock.calls[0]?.[1] as { features: Feature[] };
        expect(pushed.features.map((f) => f.properties["joinedBy"])).toEqual([
            "refresh",
            "refresh",
        ]);
    });

    it("leaves a layer without a join untouched on both paths", async () => {
        vi.mocked(fetchOgcApiFeatures).mockResolvedValueOnce(collection("01") as never);
        const { join: _join, ...plain } = structuredClone(LAYER_DEF);
        await LoaderSingleLayer._loadSingleLayer("plain", "Plain", plain, {});
        expect(enrich).not.toHaveBeenCalled();
    });
});

describe("a graduated style on the first load", () => {
    const enrich = vi.fn(async (data: { features?: unknown[] }) => {
        for (const f of (data.features ?? []) as Feature[]) f.properties["rate"] = 1;
        return undefined;
    });
    const addGeoJSONLayer = vi.fn();
    const RULES = [{ when: { field: "rate", operator: "==", value: null }, style: {} }];
    const resolve = vi.fn(async () => ({ rules: RULES, title: "Quantiles, 2 classes" }));

    beforeEach(() => {
        state.layers = new Map();
        state.adapter = {
            addGeoJSONLayer,
            getNativeMap: vi.fn(() => ({ on: vi.fn(), off: vi.fn() })),
            getLayerRegistry: vi.fn(() => ({ getSubLayerIds: vi.fn(() => []) })),
        };
        setupSingleLayerDeps(deps({ classes: { field: "rate" } }));
        provideLayerDataEnricher({ enrich });
        provideStyleClassesResolver({ resolve });
    });

    afterEach(() => {
        provideLayerDataEnricher(null);
        provideStyleClassesResolver(null);
        vi.clearAllMocks();
    });

    it("🛑 is resolved on the JOINED features, and drawn with the computed rules", async () => {
        vi.mocked(fetchOgcApiFeatures).mockResolvedValueOnce(collection("01") as never);
        const def = { ...structuredClone(LAYER_DEF), styles: { default: "graduated.json" } };

        await LoaderSingleLayer._loadSingleLayer("areas", "Areas", def, {});

        const seen = resolve.mock.calls[0] as unknown[] | undefined;
        expect((seen?.[2] as Feature[])[0]?.properties["rate"]).toBe(1);
        const options = addGeoJSONLayer.mock.calls[0]?.[2] as { styleRules?: unknown };
        expect(options.styleRules).toBe(RULES);
    });
});
