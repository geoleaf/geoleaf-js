import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoaderProfile, setupProfileDeps } from "../../src/kernel/geojson/loader/profile.js";
import {
    announceLayerFailures,
    countLayerFailures,
    layerFailureMessage,
} from "../../src/kernel/geojson/loader/load-failures.js";
import { GeoJSONShared } from "../../src/kernel/geojson/shared.js";

/** The namespace these cases plant: what the loader reads of it, and what it writes back. */
type GeoLeafView = {
    Config?: unknown;
    _GeoJSONLoader?: { _loadSingleLayer?: unknown };
    _GeoJSONLayerManager?: unknown;
    _allLayerConfigs?: unknown;
    [key: string]: unknown;
};
const G = globalThis as typeof globalThis & { GeoLeaf?: GeoLeafView | undefined };

/** Reads a value the case expects present; throws, as the untyped read did, when it is not. */
function must<T>(value: T | null | undefined): T {
    if (value === null || value === undefined) throw new TypeError("expected a value");
    return value;
}

/**
 */
vi.mock("../../src/kernel/geojson/shared.js", () => ({
    GeoJSONShared: { state: { layerIdCounter: 0, layers: new Map(), map: null, layerGroup: null } },
}));
vi.mock("../../src/utils/log/index.js", () => ({
    Log: { warn: vi.fn(), info: vi.fn(), debug: vi.fn(), error: vi.fn() },
}));
vi.mock("../../src/utils/general/di-accessors.js", () => ({
    getLog: () => ({ warn: vi.fn(), info: vi.fn(), debug: vi.fn(), error: vi.fn() }),
}));

describe("geojson/loader/profile", () => {
    beforeEach(() => {
        G.GeoLeaf = undefined;
        setupProfileDeps({
            getConfig: () => undefined,
            getLoader: () => undefined,
            getLayerManager: () => undefined,
            getAllLayerConfigs: () => undefined,
            setAllLayerConfigs: () => {},
            getFeatureValidator: () => undefined,
            getLayerConfig: () => undefined,
            getVectorTiles: () => undefined,
            getUtils: () => undefined,
            getNotifications: () => undefined,
            getCore: () => undefined,
            getPopupTooltip: () => undefined,
            getLabels: () => undefined,
            getWorkerManager: () => undefined,
            getDataConverter: () => undefined,
            getNormalizer: () => undefined,
        } as never);
    });

    it("loadFromActiveProfile resolves [] when Config missing", async () => {
        const result = await LoaderProfile.loadFromActiveProfile();
        expect(result).toEqual([]);
    });

    it("_getDefaultThemeLayerIds returns empty Set when profile has no themes", () => {
        const set = LoaderProfile._getDefaultThemeLayerIds({});
        expect(set).toBeInstanceOf(Set);
        expect(set.size).toBe(0);
    });

    it("_loadLayersByBatch returns empty array for empty tasks", async () => {
        const result = await LoaderProfile._loadLayersByBatch([], 3, 0);
        expect(result).toEqual([]);
    });

    it("loadAllLayersConfigsForLayerManager returns [] when profile has no layers", async () => {
        const result = await LoaderProfile.loadAllLayersConfigsForLayerManager({});
        expect(result).toEqual([]);
    });

    it("loadFromActiveProfile loads geojsonLayers and calls _loadSingleLayer", async () => {
        const loadedLayer = { id: "lyr1", label: "L1" };
        G.GeoLeaf = {
            Config: {
                getActiveProfile: () => ({
                    id: "p1",
                    geojsonLayers: [{ id: "lyr1", url: "https://example.com/d.json" }],
                    themes: {
                        defaultTheme: "t1",
                        themes: [{ id: "t1", layers: [{ id: "lyr1" }] }],
                    },
                }),
            },
            _GeoJSONLoader: { _loadSingleLayer: vi.fn(() => Promise.resolve(loadedLayer)) },
        };
        setupProfileDeps({
            getConfig: () => must(G.GeoLeaf).Config,
            getLoader: () => must(G.GeoLeaf)._GeoJSONLoader,
            getLayerManager: () => undefined,
            getAllLayerConfigs: () => undefined,
            setAllLayerConfigs: (c: unknown) => {
                if (G.GeoLeaf) G.GeoLeaf._allLayerConfigs = c;
            },
            getFeatureValidator: () => undefined,
            getLayerConfig: () => undefined,
            getVectorTiles: () => undefined,
            getUtils: () => undefined,
            getNotifications: () => undefined,
            getCore: () => undefined,
            getPopupTooltip: () => undefined,
            getLabels: () => undefined,
            getWorkerManager: () => undefined,
            getDataConverter: () => undefined,
            getNormalizer: () => undefined,
        } as never);
        const result = await LoaderProfile.loadFromActiveProfile();
        expect(result).toEqual([loadedLayer]);
        expect(must(must(G.GeoLeaf)._GeoJSONLoader)._loadSingleLayer).toHaveBeenCalled();
        G.GeoLeaf = undefined;
    });

    it("loadFromActiveProfile uses profile.geojson.layers when geojsonLayers missing", async () => {
        const loadedLayer = { id: "lyr1", label: "L1" };
        G.GeoLeaf = {
            Config: {
                getActiveProfile: () => ({
                    id: "p1",
                    geojson: { layers: [{ id: "lyr1", url: "https://example.com/d.json" }] },
                    themes: {
                        defaultTheme: "t1",
                        themes: [{ id: "t1", layers: [{ id: "lyr1" }] }],
                    },
                }),
            },
            _GeoJSONLoader: { _loadSingleLayer: vi.fn(() => Promise.resolve(loadedLayer)) },
        };
        setupProfileDeps({
            getConfig: () => must(G.GeoLeaf).Config,
            getLoader: () => must(G.GeoLeaf)._GeoJSONLoader,
            getLayerManager: () => undefined,
            getAllLayerConfigs: () => undefined,
            setAllLayerConfigs: () => {},
            getFeatureValidator: () => undefined,
            getLayerConfig: () => undefined,
            getVectorTiles: () => undefined,
            getUtils: () => undefined,
            getNotifications: () => undefined,
            getCore: () => undefined,
            getPopupTooltip: () => undefined,
            getLabels: () => undefined,
            getWorkerManager: () => undefined,
            getDataConverter: () => undefined,
            getNormalizer: () => undefined,
        } as never);
        const result = await LoaderProfile.loadFromActiveProfile();
        expect(result).toEqual([loadedLayer]);
        G.GeoLeaf = undefined;
    });

    it("loadFromActiveProfile resolves [] when profile null", async () => {
        G.GeoLeaf = { Config: { getActiveProfile: () => null } };
        const result = await LoaderProfile.loadFromActiveProfile();
        expect(result).toEqual([]);
        G.GeoLeaf = undefined;
    });

    it("loadFromActiveProfile skips layer with active false", async () => {
        const loadedLayer = { id: "lyr1", label: "L1" };
        G.GeoLeaf = {
            Config: {
                getActiveProfile: () => ({
                    id: "p1",
                    geojsonLayers: [
                        { id: "lyr1", url: "https://example.com/d.json" },
                        { id: "lyr2", url: "https://example.com/d2.json", active: false },
                    ],
                    themes: {
                        defaultTheme: "t1",
                        themes: [{ id: "t1", layers: [{ id: "lyr1" }, { id: "lyr2" }] }],
                    },
                }),
            },
            _GeoJSONLoader: {
                _loadSingleLayer: vi.fn((id) =>
                    id === "lyr2" ? Promise.resolve(null) : Promise.resolve(loadedLayer)
                ),
            },
        };
        setupProfileDeps({
            getConfig: () => must(G.GeoLeaf).Config,
            getLoader: () => must(G.GeoLeaf)._GeoJSONLoader,
            getLayerManager: () => undefined,
            getAllLayerConfigs: () => undefined,
            setAllLayerConfigs: () => {},
            getFeatureValidator: () => undefined,
            getLayerConfig: () => undefined,
            getVectorTiles: () => undefined,
            getUtils: () => undefined,
            getNotifications: () => undefined,
            getCore: () => undefined,
            getPopupTooltip: () => undefined,
            getLabels: () => undefined,
            getWorkerManager: () => undefined,
            getDataConverter: () => undefined,
            getNormalizer: () => undefined,
        } as never);
        const result = await LoaderProfile.loadFromActiveProfile();
        expect(result).toContainEqual(loadedLayer);
        G.GeoLeaf = undefined;
    });

    it("loadFromActiveProfile uses profile.layers when geojsonLayers and geojson.layers missing", async () => {
        const loadedLayer = { id: "lyr1", label: "L1" };
        G.GeoLeaf = {
            Config: {
                getActiveProfile: () => ({
                    id: "p1",
                    layers: [{ id: "lyr1", url: "https://example.com/d.json" }],
                    themes: {
                        defaultTheme: "t1",
                        themes: [{ id: "t1", layers: [{ id: "lyr1" }] }],
                    },
                }),
            },
            _GeoJSONLoader: { _loadSingleLayer: vi.fn(() => Promise.resolve(loadedLayer)) },
        };
        setupProfileDeps({
            getConfig: () => must(G.GeoLeaf).Config,
            getLoader: () => must(G.GeoLeaf)._GeoJSONLoader,
            getLayerManager: () => undefined,
            getAllLayerConfigs: () => undefined,
            setAllLayerConfigs: () => {},
            getFeatureValidator: () => undefined,
            getLayerConfig: () => undefined,
            getVectorTiles: () => undefined,
            getUtils: () => undefined,
            getNotifications: () => undefined,
            getCore: () => undefined,
            getPopupTooltip: () => undefined,
            getLabels: () => undefined,
            getWorkerManager: () => undefined,
            getDataConverter: () => undefined,
            getNormalizer: () => undefined,
        } as never);
        const result = await LoaderProfile.loadFromActiveProfile();
        expect(result).toEqual([loadedLayer]);
        G.GeoLeaf = undefined;
    });

    it("_getDefaultThemeLayerIds returns layer ids from default theme", () => {
        const profile = {
            themes: {
                defaultTheme: "t1",
                themes: [{ id: "t1", layers: [{ id: "a" }, { id: "b", visible: false }] }],
            },
        };
        const set = LoaderProfile._getDefaultThemeLayerIds(profile);
        expect(set.has("a")).toBe(true);
        expect(set.has("b")).toBe(false);
    });

    it("_getDefaultThemeLayerIds uses themes.config.defautTheme when present", () => {
        const profile = {
            themes: {
                config: { defautTheme: "t2" },
                themes: [{ id: "t2", layers: [{ id: "x" }] }],
            },
        };
        const set = LoaderProfile._getDefaultThemeLayerIds(profile);
        expect(set.has("x")).toBe(true);
    });

    it("_loadLayersByBatch runs tasks in batches with delay", async () => {
        const tasks = [
            () => Promise.resolve(1),
            () => Promise.resolve(2),
            () => Promise.resolve(3),
            () => Promise.resolve(4),
        ];
        const result = await LoaderProfile._loadLayersByBatch(tasks, 2, 0);
        expect(result).toEqual([1, 2, 3, 4]);
    });

    it("loadAllLayersConfigsForLayerManager returns configs with styles and labels", async () => {
        G.GeoLeaf = { _allLayerConfigs: null };
        setupProfileDeps({
            getConfig: () => undefined,
            getLoader: () => undefined,
            getLayerManager: () => undefined,
            getAllLayerConfigs: () => undefined,
            setAllLayerConfigs: (c: unknown) => {
                if (G.GeoLeaf) G.GeoLeaf._allLayerConfigs = c;
            },
            getFeatureValidator: () => undefined,
            getLayerConfig: () => undefined,
            getVectorTiles: () => undefined,
            getUtils: () => undefined,
            getNotifications: () => undefined,
            getCore: () => undefined,
            getPopupTooltip: () => undefined,
            getLabels: () => undefined,
            getWorkerManager: () => undefined,
            getDataConverter: () => undefined,
            getNormalizer: () => undefined,
        } as never);
        const profile = {
            layers: [
                {
                    id: "c1",
                    label: "C1",
                    // geometry lives directly on the layer at runtime (bundled profile),
                    // not under `config` — this is the path the legend depends on.
                    geometry: "polyline",
                    config: {
                        zIndex: 1,
                        styles: { default: "s1" },
                        labels: {},
                    },
                },
                { id: "c2", label: "C2", styles: { default: "s2" }, labels: { enabled: true } },
            ],
        };
        const result = (await LoaderProfile.loadAllLayersConfigsForLayerManager(profile)) as Record<
            string,
            unknown
        >[];
        expect(result).toHaveLength(2);
        expect(must(result[0]).id).toBe("c1");
        expect(must(result[0]).styles).toBeDefined();
        // Regression: geometry must be carried through so the legend resolves the
        // right symbol (line/polygon) instead of defaulting to a point/circle.
        expect(must(result[0]).geometry).toBe("polyline");
        expect(must(G.GeoLeaf)._allLayerConfigs).toEqual(result);
        G.GeoLeaf = undefined;
    });

    it("🛑 the rank is read ON the layer of a bundled profile, and never invented", async () => {
        // The projection read `config.zIndex` only, with 0 by default: the Layers panel got 0
        // for every layer of a bundled profile — where the rank lives on the layer — and the
        // populate path overwrote the real rank with it at each theme switch.
        G.GeoLeaf = { _allLayerConfigs: null };
        setupProfileDeps({
            getConfig: () => undefined,
            getLoader: () => undefined,
            getLayerManager: () => undefined,
            getAllLayerConfigs: () => undefined,
            setAllLayerConfigs: () => {},
            getFeatureValidator: () => undefined,
            getLayerConfig: () => undefined,
            getVectorTiles: () => undefined,
            getUtils: () => undefined,
            getNotifications: () => undefined,
            getCore: () => undefined,
            getPopupTooltip: () => undefined,
            getLabels: () => undefined,
            getWorkerManager: () => undefined,
            getDataConverter: () => undefined,
            getNormalizer: () => undefined,
        } as never);
        const result = (await LoaderProfile.loadAllLayersConfigsForLayerManager({
            layers: [
                { id: "porte", zIndex: 97 },
                { id: "imbrique", config: { zIndex: 40 } },
                { id: "aucun" },
            ],
        })) as Record<string, unknown>[];
        expect(result.map((r) => r.zIndex)).toEqual([97, 40, undefined]);
        expect("zIndex" in must(result[2])).toBe(false);
        G.GeoLeaf = undefined;
    });

    it("loadFromActiveProfile handles _loadSingleLayer rejection gracefully", async () => {
        G.GeoLeaf = {
            Config: {
                getActiveProfile: () => ({
                    id: "p1",
                    geojsonLayers: [{ id: "errLayer", url: "https://fail.com/d.json" }],
                }),
            },
            _GeoJSONLoader: {
                _loadSingleLayer: vi.fn(() => Promise.reject(new Error("load error"))),
            },
        };
        const result = await LoaderProfile.loadFromActiveProfile();
        expect(Array.isArray(result)).toBe(true);
        G.GeoLeaf = undefined;
    });

    it("_getDefaultThemeLayerIds returns empty set when themes array is empty", () => {
        const profile = { themes: { themes: [] } };
        const set = LoaderProfile._getDefaultThemeLayerIds(profile);
        expect(set.size).toBe(0);
    });

    // 🛑 This test read « handles undefined defaultTheme (no matching theme) » and asserted an
    // EMPTY set. It pinned the defect: `theme-engine` applies `themes[0]` to such a profile (the
    // theme loader's fallback), while this loader answered « no default theme » and loaded every
    // layer in the background — 19 to 21 layers visible for a 7-layer theme on the former test-bench profile, a
    // different count from one load to the next. The loader now resolves the default like the
    // theme loader does (`kernel/config/default-theme.ts`).
    it("_getDefaultThemeLayerIds falls back to the FIRST theme when no default is declared", () => {
        const profile = {
            themes: {
                themes: [
                    { id: "t1", layers: [{ id: "x", visible: true }] },
                    { id: "t2", layers: [{ id: "y" }] },
                ],
            },
        };
        const set = LoaderProfile._getDefaultThemeLayerIds(profile);
        expect([...set]).toEqual(["x"]);
    });

    it("_loadLayersByBatch handles tasks that resolve null", async () => {
        const tasks = [() => Promise.resolve(null), () => Promise.resolve({ id: "lyr1" })];
        const result = await LoaderProfile._loadLayersByBatch(tasks, 2, 0);
        expect(result).toContain(null);
        expect(result).toContainEqual({ id: "lyr1" });
    });

    it("loadAllLayersConfigsForLayerManager returns [] when profile has no layers", async () => {
        G.GeoLeaf = { _allLayerConfigs: null };
        const result = await LoaderProfile.loadAllLayersConfigsForLayerManager({
            geojsonLayers: [],
        });
        expect(result).toEqual([]);
        G.GeoLeaf = undefined;
    });

    // ── F0 (S8) — boot-time initial visibility of deferred layers ───────────
    const _f0Deps = (GeoLeaf: GeoLeafView) => ({
        getConfig: () => GeoLeaf.Config,
        getLoader: () => GeoLeaf._GeoJSONLoader,
        getLayerManager: () => undefined,
        getAllLayerConfigs: () => undefined,
        setAllLayerConfigs: () => {},
        getFeatureValidator: () => undefined,
        getLayerConfig: () => undefined,
        getVectorTiles: () => undefined,
        getUtils: () => undefined,
        getNotifications: () => undefined,
        getCore: () => undefined,
        getPopupTooltip: () => undefined,
        getLabels: () => undefined,
        getWorkerManager: () => undefined,
        getDataConverter: () => undefined,
        getNormalizer: () => undefined,
    });

    it("F0: with a default theme, only its layers load — non-theme layers are skipped at boot", async () => {
        const calls: string[] = [];
        G.GeoLeaf = {
            Config: {
                getActiveProfile: () => ({
                    id: "p1",
                    geojsonLayers: [
                        { id: "lyr1", url: "https://example.com/d1.json" },
                        { id: "lyr2", url: "https://example.com/d2.json" },
                    ],
                    themes: {
                        defaultTheme: "t1",
                        themes: [{ id: "t1", layers: [{ id: "lyr1" }] }],
                    },
                }),
            },
            _GeoJSONLoader: {
                _loadSingleLayer: vi.fn((id: string, label: string) => {
                    calls.push(id);
                    return Promise.resolve({ id, label });
                }),
            },
        };
        setupProfileDeps(_f0Deps(G.GeoLeaf) as never);
        await LoaderProfile.loadFromActiveProfile();
        // Let any (skipped) deferred idle pass drain — nothing more should load.
        await new Promise((r) => setTimeout(r, 250));

        expect(calls).toContain("lyr1"); // in the default theme → loaded
        expect(calls).not.toContain("lyr2"); // off-theme → not loaded at boot (loads on switch)
        G.GeoLeaf = undefined;
    });

    it("F0: themes WITHOUT a declared default boot like `themes[0]` declared — its layers only", async () => {
        const calls: string[] = [];
        G.GeoLeaf = {
            Config: {
                getActiveProfile: () => ({
                    id: "p1",
                    geojsonLayers: [
                        { id: "lyr1", url: "https://example.com/d1.json" },
                        { id: "lyr2", url: "https://example.com/d2.json" },
                    ],
                    themes: {
                        themes: [
                            { id: "t1", layers: [{ id: "lyr1" }] },
                            { id: "t2", layers: [{ id: "lyr2" }] },
                        ],
                    },
                }),
            },
            _GeoJSONLoader: {
                _loadSingleLayer: vi.fn((id: string, label: string) => {
                    calls.push(id);
                    return Promise.resolve({ id, label });
                }),
            },
        };
        setupProfileDeps(_f0Deps(G.GeoLeaf) as never);
        await LoaderProfile.loadFromActiveProfile();
        await new Promise((r) => setTimeout(r, 250));

        expect(calls).toEqual(["lyr1"]); // the theme `theme-engine` applies — nothing else
        G.GeoLeaf = undefined;
    });

    it("F0: with no default theme, all declared layers load (kernel shows the data)", async () => {
        const calls: string[] = [];
        G.GeoLeaf = {
            Config: {
                getActiveProfile: () => ({
                    id: "p1",
                    geojsonLayers: [
                        { id: "lyr1", url: "https://example.com/d1.json" },
                        { id: "lyr2", url: "https://example.com/d2.json" },
                    ],
                    // no themes → the kernel shows every declared layer
                }),
            },
            _GeoJSONLoader: {
                _loadSingleLayer: vi.fn((id: string, label: string) => {
                    calls.push(id);
                    return Promise.resolve({ id, label });
                }),
            },
        };
        setupProfileDeps(_f0Deps(G.GeoLeaf) as never);
        await LoaderProfile.loadFromActiveProfile();
        await new Promise((r) => setTimeout(r, 250));

        expect(calls).toContain("lyr1");
        expect(calls).toContain("lyr2");
        G.GeoLeaf = undefined;
    });
});

// ── T22 — geojson/loader/profile.ts branch coverage ─────────────────────────
describe("geojson/loader/profile — T22 branch coverage", () => {
    beforeEach(() => {
        setupProfileDeps({
            getConfig: () => undefined,
            getLoader: () => undefined,
            getLayerManager: () => undefined,
            getAllLayerConfigs: () => undefined,
            setAllLayerConfigs: () => {},
            getFeatureValidator: () => undefined,
            getLayerConfig: () => undefined,
            getVectorTiles: () => undefined,
            getUtils: () => undefined,
            getNotifications: () => undefined,
            getCore: () => undefined,
            getPopupTooltip: () => undefined,
            getLabels: () => undefined,
            getWorkerManager: () => undefined,
            getDataConverter: () => undefined,
            getNormalizer: () => undefined,
        } as never);
    });
    afterEach(() => {
        G.GeoLeaf = undefined;
        GeoJSONShared.state.map = null;
        GeoJSONShared.state.layerGroup = null;
    });

    it("loadAllLayersConfigsForLayerManager: layer with no styles/labels returns null (branch 71.1)", async () => {
        G.GeoLeaf = { _allLayerConfigs: null };
        const result = (await LoaderProfile.loadAllLayersConfigsForLayerManager({
            layers: [{ id: "bare", label: "Bare" }],
        })) as Record<string, unknown>[];
        expect(must(result[0]).styles).toBeNull();
        expect(must(result[0]).labels).toBeNull();
    });

    // The projection is a WHITELIST: a key it does not copy never reaches the populate
    // path, which re-lists every configured layer on each theme switch.
    it("loadAllLayersConfigsForLayerManager: carries `showInLayerManager`, flat or nested", async () => {
        G.GeoLeaf = { _allLayerConfigs: null };
        const result = (await LoaderProfile.loadAllLayersConfigsForLayerManager({
            layers: [
                { id: "flat", showInLayerManager: false },
                { id: "nested", config: { showInLayerManager: false } },
                { id: "plain" },
            ],
        })) as Record<string, unknown>[];
        expect(must(result[0]).showInLayerManager).toBe(false);
        expect(must(result[1]).showInLayerManager).toBe(false);
        // Absent stays ABSENT — a key present with `undefined` overwrites in a spread merge.
        expect("showInLayerManager" in must(result[2])).toBe(false);
    });

    it("loadFromActiveProfile calls registerWithLayerManager when immediate layers loaded (branch 32.0)", async () => {
        const registerWithLayerManager = vi.fn();
        G.GeoLeaf = {
            Config: {
                getActiveProfile: () => ({
                    id: "p1",
                    geojsonLayers: [{ id: "l1", url: "https://example.com/l1.json" }],
                    themes: {
                        defaultTheme: "t1",
                        themes: [{ id: "t1", layers: [{ id: "l1", visible: true }] }],
                    },
                }),
            },
            _GeoJSONLoader: {
                _loadSingleLayer: vi.fn(() => Promise.resolve({ id: "l1", label: "L1" })),
            },
            _GeoJSONLayerManager: { registerWithLayerManager },
        };
        setupProfileDeps({
            getConfig: () => must(G.GeoLeaf).Config,
            getLoader: () => must(G.GeoLeaf)._GeoJSONLoader,
            getLayerManager: () => must(G.GeoLeaf)._GeoJSONLayerManager,
            getAllLayerConfigs: () => undefined,
            setAllLayerConfigs: () => {},
            getFeatureValidator: () => undefined,
            getLayerConfig: () => undefined,
            getVectorTiles: () => undefined,
            getUtils: () => undefined,
            getNotifications: () => undefined,
            getCore: () => undefined,
            getPopupTooltip: () => undefined,
            getLabels: () => undefined,
            getWorkerManager: () => undefined,
            getDataConverter: () => undefined,
            getNormalizer: () => undefined,
        } as never);
        await LoaderProfile.loadFromActiveProfile();
        expect(registerWithLayerManager).toHaveBeenCalled();
    });

    it("loadFromActiveProfile with map+layerGroup triggers fitBounds (branches 34-37)", async () => {
        const fitBounds = vi.fn();
        const fire = vi.fn();
        const on = vi.fn();
        GeoJSONShared.state.map = { fitBounds, fire, on } as never;
        GeoJSONShared.state.layerGroup = {
            getBounds: vi.fn(() => ({ isValid: () => true })),
        };
        G.GeoLeaf = {
            Config: {
                getActiveProfile: () => ({
                    id: "p1",
                    geojsonLayers: [{ id: "l1", url: "https://example.com/l1.json" }],
                    themes: {
                        defaultTheme: "t1",
                        themes: [{ id: "t1", layers: [{ id: "l1", visible: true }] }],
                    },
                }),
            },
            _GeoJSONLoader: {
                _loadSingleLayer: vi.fn(() => Promise.resolve({ id: "l1", label: "L1" })),
            },
        };
        setupProfileDeps({
            getConfig: () => must(G.GeoLeaf).Config,
            getLoader: () => must(G.GeoLeaf)._GeoJSONLoader,
            getLayerManager: () => undefined,
            getAllLayerConfigs: () => undefined,
            setAllLayerConfigs: () => {},
            getFeatureValidator: () => undefined,
            getLayerConfig: () => undefined,
            getVectorTiles: () => undefined,
            getUtils: () => undefined,
            getNotifications: () => undefined,
            getCore: () => undefined,
            getPopupTooltip: () => undefined,
            getLabels: () => undefined,
            getWorkerManager: () => undefined,
            getDataConverter: () => undefined,
            getNormalizer: () => undefined,
        } as never);
        await LoaderProfile.loadFromActiveProfile({ maxZoomOnFit: 15 });
        expect(fitBounds).toHaveBeenCalled();
    });

    it("loadFromActiveProfile with deferred layers schedules idle loading (branch 42.0)", async () => {
        vi.useFakeTimers();
        G.GeoLeaf = {
            Config: {
                getActiveProfile: () => ({
                    id: "p1",
                    geojsonLayers: [
                        { id: "l1", url: "https://example.com/l1.json" },
                        { id: "l2", url: "https://example.com/l2.json" },
                    ],
                    themes: {
                        defaultTheme: "t1",
                        themes: [{ id: "t1", layers: [{ id: "l1", visible: true }] }],
                    },
                }),
            },
            _GeoJSONLoader: {
                _loadSingleLayer: vi.fn(() => Promise.resolve({ id: "l1", label: "L1" })),
            },
        };
        // l1 is immediate, l2 is deferred → _scheduleDeferredLayers is called
        const result = await LoaderProfile.loadFromActiveProfile();
        expect(Array.isArray(result)).toBe(true);
        vi.useRealTimers();
    });

    it("loadFromActiveProfile with 25 layers exercises _warnLayerCount > 20 branch (branch 74.0)", async () => {
        vi.useFakeTimers();
        const layers = Array.from({ length: 25 }, (_, i) => ({
            id: `l${i}`,
            url: `https://example.com/l${i}.json`,
        }));
        G.GeoLeaf = {
            Config: {
                getActiveProfile: () => ({ id: "p1", geojsonLayers: layers }),
            },
            _GeoJSONLoader: {
                _loadSingleLayer: vi.fn(() => Promise.resolve({ id: "x" })),
            },
        };
        // _warnLayerCount(25, Log) → layersDef.length > 20 branch hit
        const result = await LoaderProfile.loadFromActiveProfile();
        expect(Array.isArray(result)).toBe(true);
        vi.useRealTimers();
    });

    it("_getLayersDef: uses Config.Profile.getActiveProfileLayersConfig when other sources missing (branches 6-8)", async () => {
        const layerConfigs = [{ id: "lp1", url: "https://example.com/lp1.json" }];
        G.GeoLeaf = {
            Config: {
                Profile: {
                    getActiveProfileLayersConfig: vi.fn(() => layerConfigs),
                },
                getActiveProfile: () => ({
                    id: "p1",
                    // no geojsonLayers, no geojson.layers, no layers
                }),
            },
            _GeoJSONLoader: {
                _loadSingleLayer: vi.fn(() => Promise.resolve({ id: "lp1" })),
            },
        };
        const result = await LoaderProfile.loadFromActiveProfile();
        expect(Array.isArray(result)).toBe(true);
    });

    it("loadFromActiveProfile: layer with popup config covers _applyPopupConfig (branches 12, 14)", async () => {
        G.GeoLeaf = {
            Config: {
                getActiveProfile: () => ({
                    id: "p1",
                    geojsonLayers: [
                        {
                            id: "l1",
                            url: "https://example.com/l1.json",
                            popup: { enabled: true, fields: ["name", "type"] },
                            tooltip: { enabled: true, fields: ["name"], mode: "hover" },
                            sidepanel: { detailLayout: ["section1"] },
                            clustering: {
                                enabled: true,
                                maxClusterRadius: 80,
                                disableClusteringAtZoom: 15,
                            },
                            vectorTiles: { url: "https://tiles.example.com/{z}/{x}/{y}.pbf" },
                        },
                    ],
                    themes: {
                        defaultTheme: "t1",
                        themes: [{ id: "t1", layers: [{ id: "l1", visible: true }] }],
                    },
                }),
            },
            _GeoJSONLoader: {
                _loadSingleLayer: vi.fn(() => Promise.resolve({ id: "l1", label: "L1" })),
            },
        };
        setupProfileDeps({
            getConfig: () => must(G.GeoLeaf).Config,
            getLoader: () => must(G.GeoLeaf)._GeoJSONLoader,
            getLayerManager: () => undefined,
            getAllLayerConfigs: () => undefined,
            setAllLayerConfigs: () => {},
            getFeatureValidator: () => undefined,
            getLayerConfig: () => undefined,
            getVectorTiles: () => undefined,
            getUtils: () => undefined,
            getNotifications: () => undefined,
            getCore: () => undefined,
            getPopupTooltip: () => undefined,
            getLabels: () => undefined,
            getWorkerManager: () => undefined,
            getDataConverter: () => undefined,
            getNormalizer: () => undefined,
        } as never);
        const result = await LoaderProfile.loadFromActiveProfile();
        expect(result).toContainEqual({ id: "l1", label: "L1" });
    });
});

describe("geojson/loader/profile — a profile without a theme says its layers are shown", () => {
    /** Loads two layers in the background; `decide` runs once `mine` is drawn, before the end. */
    async function shownEvents(decide: (entry: Record<string, unknown>) => void) {
        const state = GeoJSONShared.state as unknown as {
            layers: Map<string, unknown>;
            adapter?: unknown;
            map?: unknown;
        };
        const before = { map: state.map, adapter: state.adapter };
        state.map = { fire: vi.fn() };
        state.adapter = { showLayer: vi.fn(), hideLayer: vi.fn() };
        const heard: string[] = [];
        const hear = (e: Event) =>
            heard.push((e as CustomEvent<{ layerId: string }>).detail.layerId);
        document.addEventListener("geoleaf:geojson:visibility-changed", hear);
        const load = vi.fn((id: string) => {
            const entry = {
                id,
                visible: true,
                _visibility: { current: true, logicalState: true, source: "system" },
            };
            if (id === "mine") decide(entry._visibility);
            state.layers.set(id, entry);
            return Promise.resolve({ id, label: id });
        });
        const profile = {
            id: "p1",
            geojsonLayers: ["drawn", "mine"].map((id) => ({
                id,
                url: `https://x.test/${id}.json`,
            })),
        };
        setupProfileDeps({
            getConfig: () => ({ getActiveProfile: () => profile }),
            getLoader: () => ({ _loadSingleLayer: load }),
            getLayerManager: () => undefined,
            getAllLayerConfigs: () => undefined,
            setAllLayerConfigs: () => {},
        } as never);
        try {
            await LoaderProfile.loadFromActiveProfile();
            await vi.waitFor(() => expect(heard).toContain("drawn"));
            return heard;
        } finally {
            document.removeEventListener("geoleaf:geojson:visibility-changed", hear);
            state.layers.clear();
            Object.assign(state, before);
        }
    }

    it("announces each layer once it is drawn: the panel, the legend and the table follow", async () => {
        expect(await shownEvents(() => {})).toEqual(["drawn", "mine"]);
    });

    it("leaves a layer the user hid in the meantime as the user left it", async () => {
        const hidden = { current: false, logicalState: false, source: "user", userOverride: true };
        expect(await shownEvents((meta) => Object.assign(meta, hidden))).toEqual(["drawn"]);
    });
});

// ── S10 — plugin: layer dispatch (flatgeobuf et al.) ─────────────────────────
describe("geojson/loader/profile — plugin dispatch (S10)", () => {
    const baseDeps = () => ({
        getConfig: () => must(G.GeoLeaf).Config,
        getLoader: () => must(G.GeoLeaf)._GeoJSONLoader,
        getLayerManager: () => undefined,
        getAllLayerConfigs: () => undefined,
        setAllLayerConfigs: () => {},
        getFeatureValidator: () => undefined,
        getLayerConfig: () => undefined,
        getVectorTiles: () => undefined,
        getUtils: () => undefined,
        getNotifications: () => undefined,
        getCore: () => undefined,
        getPopupTooltip: () => undefined,
        getLabels: () => undefined,
        getWorkerManager: () => undefined,
        getDataConverter: () => undefined,
        getNormalizer: () => undefined,
    });

    /** Wires the loader with this plugin registry. */
    const wirePlugin = (getPluginLayerLoader: (id: string) => unknown) =>
        setupProfileDeps({ ...baseDeps(), getPluginLayerLoader } as never);

    afterEach(() => {
        G.GeoLeaf = undefined;
    });

    // The boot does not call the plugin by itself: it takes `_loadSingleLayer`, the path a theme
    // and the layer manager take too, so a plugin that hands back features gets a layer of the
    // store whoever asked for it.
    it("hands a `plugin:` layer to `_loadSingleLayer`, with its profile id", async () => {
        const pluginLoader = vi.fn(() => Promise.resolve("gl-fgb-1"));
        const singleLayer = vi.fn(() =>
            Promise.resolve({ id: "fgb1", label: "FGB", featureCount: 3 })
        );
        G.GeoLeaf = {
            Config: {
                getActiveProfile: () => ({
                    id: "p1",
                    geojsonLayers: [
                        {
                            id: "fgb1",
                            plugin: "flatgeobuf",
                            label: "FGB",
                            data: { url: "data/x.fgb" },
                        },
                    ],
                    themes: {
                        defaultTheme: "t1",
                        themes: [{ id: "t1", layers: [{ id: "fgb1", visible: true }] }],
                    },
                }),
            },
            _GeoJSONLoader: { _loadSingleLayer: singleLayer },
        };
        wirePlugin((id) => (id === "flatgeobuf" ? pluginLoader : undefined));

        const result = await LoaderProfile.loadFromActiveProfile();

        expect(singleLayer).toHaveBeenCalledWith(
            "fgb1",
            "FGB",
            expect.objectContaining({ plugin: "flatgeobuf", _profileId: "p1" }),
            expect.any(Object)
        );
        expect(pluginLoader).not.toHaveBeenCalled();
        expect(result).toContainEqual({ id: "fgb1", label: "FGB", featureCount: 3 });
    });

    it("skips a `plugin:` layer when no loader is registered", async () => {
        G.GeoLeaf = {
            Config: {
                getActiveProfile: () => ({
                    id: "p1",
                    geojsonLayers: [{ id: "ghostLayer", plugin: "ghost", data: { url: "x.fgb" } }],
                    themes: {
                        defaultTheme: "t1",
                        themes: [{ id: "t1", layers: [{ id: "ghostLayer", visible: true }] }],
                    },
                }),
            },
            _GeoJSONLoader: { _loadSingleLayer: vi.fn() },
        };
        wirePlugin(() => undefined);

        const result = await LoaderProfile.loadFromActiveProfile();
        expect(result).toEqual([]);
        // Skipped, not hidden: the boot counts it as missing, with its own reason.
        expect(countLayerFailures(["ghostLayer"])).toBe(1);
        expect(layerFailureMessage("ghostLayer", "Ghost")).toContain("ne peut pas s'afficher");
    });

    it("off the network, a `plugin:` layer that fails is counted and not named", async () => {
        const network = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
        const layer = { id: "offlineImage", plugin: "image", data: { url: "x.tif" } };
        G.GeoLeaf = {
            Config: {
                getActiveProfile: () => ({
                    id: "p1",
                    geojsonLayers: [layer],
                    themes: {
                        defaultTheme: "t1",
                        themes: [{ id: "t1", layers: [{ id: layer.id, visible: true }] }],
                    },
                }),
            },
            _GeoJSONLoader: { _loadSingleLayer: vi.fn(() => Promise.reject(new Error("off"))) },
        };
        wirePlugin(() => vi.fn());

        await LoaderProfile.loadFromActiveProfile();

        expect(countLayerFailures([layer.id])).toBe(1);
        expect(announceLayerFailures([layer.id])).toBe(false);
        network.mockRestore();
    });

    it("does not affect ordinary GeoJSON layers (no plugin field)", async () => {
        const singleLayer = vi.fn(() => Promise.resolve({ id: "l1", label: "L1" }));
        const pluginLoader = vi.fn();
        G.GeoLeaf = {
            Config: {
                getActiveProfile: () => ({
                    id: "p1",
                    geojsonLayers: [{ id: "l1", url: "https://example.com/d.json" }],
                    themes: {
                        defaultTheme: "t1",
                        themes: [{ id: "t1", layers: [{ id: "l1", visible: true }] }],
                    },
                }),
            },
            _GeoJSONLoader: { _loadSingleLayer: singleLayer },
        };
        wirePlugin(() => pluginLoader);

        const result = await LoaderProfile.loadFromActiveProfile();
        expect(singleLayer).toHaveBeenCalled();
        expect(pluginLoader).not.toHaveBeenCalled();
        expect(result).toContainEqual({ id: "l1", label: "L1" });
    });
});

/**
 * The clustering normalisation this loader applies used to
 * be duplicated verbatim in `themes/theme-applier/deferred.ts`. It is now shared through
 * `resolveClusteringNormalization()`. A mutation run over the whole core suite (8 576
 * tests) showed that ONLY the `deferred.ts` side was covered: neutralising the logic
 * broke exactly one test, and none of them was here. These cases close that hole, so the
 * shared helper is provable from both call sites rather than from one.
 */
describe("geojson/loader/profile — clustering normalisation", () => {
    const baseDeps = () => ({
        getConfig: () => must(G.GeoLeaf).Config,
        getLoader: () => must(G.GeoLeaf)._GeoJSONLoader,
        getLayerManager: () => undefined,
        getAllLayerConfigs: () => undefined,
        setAllLayerConfigs: () => {},
        getFeatureValidator: () => undefined,
        getLayerConfig: () => undefined,
        getVectorTiles: () => undefined,
        getUtils: () => undefined,
        getNotifications: () => undefined,
        getCore: () => undefined,
        getPopupTooltip: () => undefined,
        getLabels: () => undefined,
        getWorkerManager: () => undefined,
        getDataConverter: () => undefined,
        getNormalizer: () => undefined,
    });

    /** Runs one layer through the loader and returns the normalisedDef it produced. */
    async function normalizedDefFor(clustering: unknown) {
        const singleLayer = vi.fn<(...args: unknown[]) => Promise<unknown>>(() =>
            Promise.resolve({ id: "l1", label: "L1" })
        );
        const layer: { id: string; url: string; clustering?: unknown } = {
            id: "l1",
            url: "https://example.com/d.json",
        };
        if (clustering !== undefined) layer.clustering = clustering;
        G.GeoLeaf = {
            Config: {
                getActiveProfile: () => ({
                    id: "p1",
                    geojsonLayers: [layer],
                    themes: {
                        defaultTheme: "t1",
                        themes: [{ id: "t1", layers: [{ id: "l1", visible: true }] }],
                    },
                }),
            },
            _GeoJSONLoader: { _loadSingleLayer: singleLayer },
        };
        setupProfileDeps(baseDeps() as never);
        await LoaderProfile.loadFromActiveProfile();
        expect(singleLayer).toHaveBeenCalled();
        // _loadSingleLayer(layerId, layerLabel, normalizedDef, baseOptions)
        return must(singleLayer.mock.calls[0])[2] as Record<string, unknown>;
    }

    afterEach(() => {
        G.GeoLeaf = undefined;
    });

    it("hoists maxClusterRadius to both maxClusterRadius and clusterRadius", async () => {
        const nd = await normalizedDefFor({
            enabled: true,
            maxClusterRadius: 80,
            disableClusteringAtZoom: 12,
        });
        expect(nd.clustering).toBe(true);
        expect(nd.maxClusterRadius).toBe(80);
        // Two names for the same value — dropping either silently changes rendering.
        expect(nd.clusterRadius).toBe(80);
        expect(nd.disableClusteringAtZoom).toBe(12);
    });

    it("treats a missing `enabled` as enabled, and `enabled:false` as disabled", async () => {
        expect((await normalizedDefFor({ maxClusterRadius: 50 })).clustering).toBe(true);
        expect((await normalizedDefFor({ enabled: false })).clustering).toBe(false);
    });

    it("leaves the definition untouched when `clustering` is absent or not an object", async () => {
        for (const value of [undefined, "yes", 42, null]) {
            const nd = await normalizedDefFor(value);
            // An absent clustering block is NOT the same as `clustering: false`:
            // the boolean flag must not be written at all.
            expect(nd.clustering).toBe(value === undefined ? undefined : value);
            expect(nd.maxClusterRadius).toBeUndefined();
            expect(nd.clusterRadius).toBeUndefined();
        }
    });

    it("ignores non-numeric radius and zoom overrides", async () => {
        const nd = await normalizedDefFor({
            enabled: true,
            maxClusterRadius: "80",
            disableClusteringAtZoom: null,
        });
        expect(nd.clustering).toBe(true);
        expect(nd.maxClusterRadius).toBeUndefined();
        expect(nd.clusterRadius).toBeUndefined();
        expect(nd.disableClusteringAtZoom).toBeUndefined();
    });
});

/**
 * The Phase 1 batching DEFAULTS, which gate the reveal.
 *
 * ⚠️ These call `_loadLayersByBatch` with NO arguments on purpose. The pre-existing suite always
 * passed `(tasks, 2, 0)`, so it exercised the mechanism while leaving the shipped values — the
 * only ones that ever run — untested. That is how a 200 ms serialisation survived on the reveal
 * path unnoticed: the delay had a test in its name and none in its assertions.
 */
describe("geojson/loader/profile — Phase 1 batching defaults", () => {
    it("runs six tasks concurrently, not three", async () => {
        const started: number[] = [];
        let releaseFirstBatch: ((value: unknown) => void) | undefined;
        const gate = new Promise((resolve) => {
            releaseFirstBatch = resolve;
        });
        const tasks = Array.from({ length: 8 }, (_, i) => () => {
            started.push(i);
            return i === 0 ? gate : Promise.resolve(i);
        });

        const pending = LoaderProfile._loadLayersByBatch(tasks);
        await Promise.resolve();

        // The first batch is held open, so whatever started is exactly the cap.
        expect(started).toEqual([0, 1, 2, 3, 4, 5]);

        must(releaseFirstBatch)(0);
        await expect(pending).resolves.toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
        expect(started).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    });

    it("arms no timer between batches", async () => {
        vi.useFakeTimers();
        try {
            const tasks = Array.from({ length: 8 }, (_, i) => () => Promise.resolve(i));
            let resolved = false;
            const pending = LoaderProfile._loadLayersByBatch(tasks).then(() => {
                resolved = true;
            });

            // Flushes microtasks and fires anything due at 0 ms — a `setTimeout(…, 200)` between
            // batches would still be pending, leaving `resolved` false.
            await vi.advanceTimersByTimeAsync(0);

            expect(resolved).toBe(true);
            expect(vi.getTimerCount()).toBe(0);
            await pending;
        } finally {
            vi.useRealTimers();
        }
    });

    it("still throttles when a caller asks for it — the mechanism is disarmed, not removed", async () => {
        vi.useFakeTimers();
        try {
            const tasks = Array.from({ length: 4 }, (_, i) => () => Promise.resolve(i));
            let resolved = false;
            const pending = LoaderProfile._loadLayersByBatch(tasks, 2, 200).then(() => {
                resolved = true;
            });

            await vi.advanceTimersByTimeAsync(0);
            expect(resolved).toBe(false);

            await vi.advanceTimersByTimeAsync(200);
            expect(resolved).toBe(true);
            await pending;
        } finally {
            vi.useRealTimers();
        }
    });
});
