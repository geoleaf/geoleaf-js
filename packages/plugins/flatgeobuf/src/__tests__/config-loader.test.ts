/*!
 * Tests — config-loader.ts
 * Declarative JSON config parser: loadLayerFromConfig.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { loadLayerFromConfig, readLayerFromConfig } from "../config-loader.js";
import type { FgbLayerJsonConfig } from "../config-loader.js";

// ─── Mock public-api ──────────────────────────────────────────────────────────

vi.mock("../public-api.js", () => ({
    load: vi.fn(),
    loadBbox: vi.fn(),
    loadAsLayer: vi.fn().mockResolvedValue("layer-id"),
    loadBboxAsLayer: vi.fn().mockResolvedValue("layer-id"),
}));

// Import mocks after vi.mock() declaration
import { load, loadBbox, loadAsLayer, loadBboxAsLayer } from "../public-api.js";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeConfig(overrides: Partial<FgbLayerJsonConfig> = {}): FgbLayerJsonConfig {
    return {
        id: "test-layer",
        plugin: "flatgeobuf",
        data: { url: "https://example.com/data.fgb" },
        ...overrides,
    };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("loadLayerFromConfig", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("routes to loadBboxAsLayer when data.bbox is present", async () => {
        const config = makeConfig({
            data: { url: "https://example.com/data.fgb", bbox: [2.225, 41.362, 8.227, 51.089] },
        });

        await loadLayerFromConfig(config);

        expect(loadBboxAsLayer).toHaveBeenCalledOnce();
        expect(loadAsLayer).not.toHaveBeenCalled();
    });

    it("converts bbox [W, S, E, N] to {minX, minY, maxX, maxY}", async () => {
        const config = makeConfig({
            data: { url: "https://example.com/data.fgb", bbox: [2.225, 41.362, 8.227, 51.089] },
        });

        await loadLayerFromConfig(config);

        expect(loadBboxAsLayer).toHaveBeenCalledWith(
            "https://example.com/data.fgb",
            { minX: 2.225, minY: 41.362, maxX: 8.227, maxY: 51.089 },
            expect.any(Object)
        );
    });

    it("routes to loadAsLayer when data.bbox is absent", async () => {
        const config = makeConfig();

        await loadLayerFromConfig(config);

        expect(loadAsLayer).toHaveBeenCalledOnce();
        expect(loadBboxAsLayer).not.toHaveBeenCalled();
    });

    it("maps data.limit to maxFeatures", async () => {
        const config = makeConfig({ data: { url: "https://example.com/data.fgb", limit: 1000 } });

        await loadLayerFromConfig(config);

        expect(loadAsLayer).toHaveBeenCalledWith(
            "https://example.com/data.fgb",
            expect.objectContaining({ maxFeatures: 1000 })
        );
    });

    it("maps data.autoRefresh and data.debounceMs when bbox is present", async () => {
        const config = makeConfig({
            data: {
                url: "https://example.com/data.fgb",
                bbox: [-5, 41, 10, 51],
                autoRefresh: true,
                debounceMs: 500,
            },
        });

        await loadLayerFromConfig(config);

        expect(loadBboxAsLayer).toHaveBeenCalledWith(
            expect.any(String),
            expect.any(Object),
            expect.objectContaining({ autoRefresh: true, debounceMs: 500 })
        );
    });

    it("defaults autoRefresh to false when absent (bbox path)", async () => {
        const config = makeConfig({
            data: { url: "https://example.com/data.fgb", bbox: [-5, 41, 10, 51] },
        });

        await loadLayerFromConfig(config);

        expect(loadBboxAsLayer).toHaveBeenCalledWith(
            expect.any(String),
            expect.any(Object),
            expect.objectContaining({ autoRefresh: false })
        );
    });

    it("maps defaultVisible to visible in layer options", async () => {
        const config = makeConfig({ defaultVisible: false });

        await loadLayerFromConfig(config);

        expect(loadAsLayer).toHaveBeenCalledWith(
            expect.any(String),
            expect.objectContaining({ visible: false })
        );
    });

    it("maps cluster to layer options", async () => {
        const config = makeConfig({ cluster: true });

        await loadLayerFromConfig(config);

        expect(loadAsLayer).toHaveBeenCalledWith(
            expect.any(String),
            expect.objectContaining({ cluster: true })
        );
    });

    it("maps label to layerName", async () => {
        const config = makeConfig({ label: "Éco-régions (FlatGeobuf)" });

        await loadLayerFromConfig(config);

        expect(loadAsLayer).toHaveBeenCalledWith(
            expect.any(String),
            expect.objectContaining({ layerName: "Éco-régions (FlatGeobuf)" })
        );
    });

    it("maps id to layerId", async () => {
        const config = makeConfig({ id: "eco_regions_fgb" });

        await loadLayerFromConfig(config);

        expect(loadAsLayer).toHaveBeenCalledWith(
            expect.any(String),
            expect.objectContaining({ layerId: "eco_regions_fgb" })
        );
    });

    it("forwards geometry and zIndex to layer options (full-file path)", async () => {
        const config = makeConfig({ geometry: "polygon", zIndex: 51 });

        await loadLayerFromConfig(config);

        expect(loadAsLayer).toHaveBeenCalledWith(
            expect.any(String),
            expect.objectContaining({ geometry: "polygon", zIndex: 51 })
        );
    });

    it("forwards geometry and zIndex to layer options (bbox path)", async () => {
        const config = makeConfig({
            geometry: "polygon",
            zIndex: 30,
            data: { url: "https://example.com/data.fgb", bbox: [-5, 41, 10, 51] },
        });

        await loadLayerFromConfig(config);

        expect(loadBboxAsLayer).toHaveBeenCalledWith(
            expect.any(String),
            expect.any(Object),
            expect.objectContaining({ geometry: "polygon", zIndex: 30 })
        );
    });

    it("resolves a profile-relative data.url against profilesBasePath + _profileId", async () => {
        // A distinctive base: the default "profiles" would let a read that never happened pass.
        (globalThis as any).GeoLeaf = {
            Config: {
                get: (key: string) =>
                    key === "data.profilesBasePath" ? "geo/profiles" : undefined,
            },
        };
        const config = makeConfig({
            _profileId: "france-rail",
            data: { url: "data/zones.fgb" },
        });

        await loadLayerFromConfig(config);

        expect(loadAsLayer).toHaveBeenCalledWith(
            expect.stringContaining("geo/profiles/france-rail/data/zones.fgb"),
            expect.any(Object)
        );
        (globalThis as any).GeoLeaf = undefined;
    });

    // A base copied with its trailing slash — the way an integrator writes a remote server's
    // address — used to double it: `…/geoleaf//france-rail/…`, a 404 on an object store.
    it("joins an absolute profilesBasePath written with a trailing slash without doubling it", async () => {
        (globalThis as any).GeoLeaf = {
            Config: {
                get: (key: string) =>
                    key === "data.profilesBasePath"
                        ? "https://cdn.test/geoleaf/"
                        : key === "data"
                          ? { profilesBasePath: "https://cdn.test/geoleaf/" }
                          : undefined,
            },
        };
        const config = makeConfig({
            _profileId: "france-rail",
            data: { url: "data/zones.fgb" },
        });

        try {
            await loadLayerFromConfig(config);

            expect(loadAsLayer).toHaveBeenCalledWith(
                "https://cdn.test/geoleaf/france-rail/data/zones.fgb",
                expect.any(Object)
            );
        } finally {
            (globalThis as any).GeoLeaf = undefined;
        }
    });

    it("leaves an absolute data.url unchanged", async () => {
        const config = makeConfig({
            _profileId: "france-rail",
            data: { url: "https://cdn.example.com/zones.fgb" },
        });

        await loadLayerFromConfig(config);

        expect(loadAsLayer).toHaveBeenCalledWith(
            "https://cdn.example.com/zones.fgb",
            expect.any(Object)
        );
    });

    it("returns the layer ID from the underlying function", async () => {
        vi.mocked(loadAsLayer).mockResolvedValue("returned-layer-id");
        const config = makeConfig();

        const result = await loadLayerFromConfig(config);

        expect(result).toBe("returned-layer-id");
    });
});

describe("a declarative layer — its address and its style", () => {
    it("resolves a profile-relative url against the DOCUMENT, not the origin", async () => {
        // Served under a sub-path, the origin-rooted address answered 404. A `<base>` puts the
        // document under one, so the origin and the document no longer resolve alike.
        const tag = document.createElement("base");
        tag.href = `${location.origin}/app/`;
        document.head.append(tag);
        const base = document.baseURI;
        const config = makeConfig({ data: { url: "layers/x/data/x.fgb" } });
        (config as { _profileId?: string })._profileId = "tourism";
        await loadLayerFromConfig(config);
        const url = (loadAsLayer as unknown as { mock: { lastCall: unknown[] } }).mock.lastCall![0];
        tag.remove();
        expect(url).toBe(new URL("profiles/tourism/layers/x/data/x.fgb", base).href);
        expect(String(url)).toContain("/app/profiles/");
    });

    it("hands the layer's declared style — flat keys and rules — to the drawing", async () => {
        const style = {
            style: { fillColor: "#b9b177", fillOpacity: 0.5 },
            styleRules: [{ when: {} }],
        };
        const fetchMock = vi.fn(async () => ({ ok: true, status: 200, json: async () => style }));
        vi.stubGlobal("fetch", fetchMock);
        const config = makeConfig();
        (config as { styles?: unknown }).styles = { directory: "styles", default: "defaut.json" };
        await loadLayerFromConfig(config);
        expect(loadAsLayer).toHaveBeenCalledWith(
            expect.any(String),
            expect.objectContaining({
                __declaredStyle: {
                    fillColor: "#b9b177",
                    fillOpacity: 0.5,
                    styleRules: [{ when: {} }],
                },
            })
        );
        vi.unstubAllGlobals();
    });
});

describe("loadLayerFromConfig — a style file of another shape", () => {
    async function declaredStyleFor(body: unknown): Promise<unknown> {
        vi.mocked(loadAsLayer).mockClear();
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => ({ ok: true, status: 200, json: async () => body }))
        );
        const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
        const config = makeConfig();
        (config as { styles?: unknown }).styles = { directory: "styles", default: "defaut.json" };
        await loadLayerFromConfig(config);
        warn.mockRestore();
        vi.unstubAllGlobals();
        const options = vi.mocked(loadAsLayer).mock.calls[0]?.[1] as
            { __declaredStyle?: unknown } | undefined;
        return options?.__declaredStyle;
    }

    it("a `style` that is a text is not spread into one key per character", async () => {
        const declared = await declaredStyleFor({ style: "red", styleRules: [{ when: {} }] });
        expect(declared).toEqual({ styleRules: [{ when: {} }] });
    });

    it("a `style` that is a list is not spread into numbered keys", async () => {
        const declared = await declaredStyleFor({ style: ["#fff"] });
        expect(declared ?? {}).toEqual({});
    });
});

// ─── readLayerFromConfig — what the core's layer loader is served ─────────────

describe("readLayerFromConfig", () => {
    const collection = { type: "FeatureCollection" as const, features: [] };
    const read = { data: collection, featureCount: 0, truncated: false };

    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(load).mockResolvedValue(read as never);
        vi.mocked(loadBbox).mockResolvedValue(read as never);
    });

    it("hands back the features of the whole file, and draws nothing", async () => {
        const out = await readLayerFromConfig(
            makeConfig({ data: { url: "https://example.com/data.fgb", limit: 500 } })
        );

        expect(out).toEqual({ data: collection });
        expect(load).toHaveBeenCalledWith("https://example.com/data.fgb", { maxFeatures: 500 });
        expect(loadAsLayer).not.toHaveBeenCalled();
        expect(loadBboxAsLayer).not.toHaveBeenCalled();
    });

    it("reads a declared window through the spatial index", async () => {
        const out = await readLayerFromConfig(
            makeConfig({ data: { url: "https://example.com/data.fgb", bbox: [1, 2, 3, 4] } })
        );

        expect(out).toEqual({ data: collection });
        expect(loadBbox).toHaveBeenCalledWith(
            "https://example.com/data.fgb",
            { minX: 1, minY: 2, maxX: 3, maxY: 4 },
            {}
        );
        expect(load).not.toHaveBeenCalled();
    });

    it("leaves a viewport-refreshed window to the plugin, and answers with its layer id", async () => {
        const out = await readLayerFromConfig(
            makeConfig({
                data: {
                    url: "https://example.com/data.fgb",
                    bbox: [1, 2, 3, 4],
                    autoRefresh: true,
                },
            })
        );

        expect(out).toBe("layer-id");
        expect(loadBboxAsLayer).toHaveBeenCalledOnce();
        expect(loadBbox).not.toHaveBeenCalled();
    });
});
