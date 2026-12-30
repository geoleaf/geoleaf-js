/**
 * Unit tests for ResourceEnumerator — the offline download's shopping list.
 *
 * This 389-line module had **zero tests** and was imported by none, so it sat outside
 * the coverage denominator entirely: the global figure simply did not look at it. That
 * blind spot is what let C-7 live (the profile sprite was never cached, on all 9
 * profiles, silently). Covering it here is the other half of that fix — the enumerator
 * decides what an offline map will and will not have.
 *
 * Dependencies are mocked at the module boundary: the enumerator's job is to BUILD a
 * resource list from config, not to fetch tiles or resolve styles.
 *
 * Loaded via ESM `await import()` with `.js` specifiers — matching how the source
 * imports itself, so V8 keys the coverage to a single module instance.
 */
import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
("use strict");

/** The per-test knobs the mocked seams read off the global object. */
type TestGlobals = {
    __basemaps?: unknown;
    __selection?: unknown;
    __tileFlag?: unknown;
    __dataOrigins?: unknown;
    fetch?: unknown;
};

vi.mock("../../../src/capabilities/offline/config-seam.js", () => ({
    coreConfigGet: vi.fn((key: string, fallback: unknown) => {
        if (key === "data.profilesBasePath") return "../profiles";
        if (key === "basemaps") return (globalThis as TestGlobals).__basemaps ?? {};
        // The flag `_tilesRequested()` reads — drivable per test.
        if (key === "modules.offline.cache.enableTileCache")
            return (globalThis as TestGlobals).__tileFlag ?? true;
        // The profile's declared origins — absent by default, like a profile declaring none.
        if (key === "modules.offline.dataOrigins")
            return (globalThis as TestGlobals).__dataOrigins ?? fallback;
        return fallback;
    }),
}));

vi.mock("../../../src/capabilities/offline/cache/storage.js", () => ({
    CacheStorage: {
        loadLayerSelection: vi.fn(async () => (globalThis as TestGlobals).__selection ?? null),
    },
}));

vi.mock("../../../src/capabilities/offline/cache/calculator.js", () => ({
    CacheCalculator: { enumerateTiles: vi.fn(async () => [{ url: "t/1.png", type: "tile" }]) },
}));

vi.mock("../../../src/capabilities/offline/cache/style-resolver.js", () => ({
    StyleResolver: { enumerate: vi.fn(async () => [{ url: "style.json", type: "style" }]) },
}));

const { ResourceEnumerator } =
    await import("../../../src/capabilities/offline/cache/resource-enumerator.js");
const { CacheCalculator } = await import("../../../src/capabilities/offline/cache/calculator.js");
const { StyleResolver } = await import("../../../src/capabilities/offline/cache/style-resolver.js");
const { CacheStorage } = await import("../../../src/capabilities/offline/cache/storage.js");

type Resources = Parameters<typeof ResourceEnumerator._addConfigResources>[0];

const G = globalThis as TestGlobals;

/** profiles/tourism/profile.json as served (v2 layout: pointers only). */
const V2_PROFILE = Object.freeze({
    id: "tourism",
    Files: {
        layersFile: "config/core/layers.json",
        uiFile: "config/core/ui.json",
        menuFile: "config/core/menu.json",
        modules: {
            taxonomy: "config/plugins/taxonomy.json",
            cluster: "config/plugins/cluster.json",
        },
    },
});

const LAYER = { id: "hebergements", configFile: "layers/hebergements/hebergements_config.json" };

beforeEach(() => {
    G.__basemaps = {};
    G.__selection = null;
});

afterEach(() => {
    vi.clearAllMocks();
    delete G.fetch;
    delete G.__basemaps;
    delete G.__selection;
    delete G.__dataOrigins;
});

describe("_addConfigResources — reads the Files manifest (the v2 layout)", () => {
    // The counter-example to C-7: this method never assumes a path, it walks the
    // manifest. That is why the plugin config files were cached all along — while the
    // sprite one of them points at was not.
    const push = (profile: Record<string, unknown>) => {
        const resources: Resources = [];
        ResourceEnumerator._addConfigResources(resources, profile, "tourism", "../profiles");
        return resources;
    };

    test("always caches profile.json, non-optional", () => {
        expect(push({})[0]).toEqual({
            url: "../profiles/tourism/profile.json",
            type: "config",
            priority: 1,
        });
    });

    test("caches each section file, and walks INTO Files.modules", () => {
        const urls = push(V2_PROFILE).map((r) => r.url);

        expect(urls).toContain("../profiles/tourism/config/core/layers.json");
        expect(urls).toContain("../profiles/tourism/config/core/ui.json");
        expect(urls).toContain("../profiles/tourism/config/core/menu.json");
        expect(urls).toContain("../profiles/tourism/config/plugins/taxonomy.json");
        expect(urls).toContain("../profiles/tourism/config/plugins/cluster.json");
    });

    test("caches the pre-built bundle when declared, as optional", () => {
        expect(push({ ...V2_PROFILE, bundleFile: "bundle.json" })).toContainEqual({
            url: "../profiles/tourism/bundle.json",
            type: "config",
            priority: 1,
            optional: true,
        });
    });

    test("skips the bundle when absent", () => {
        expect(push({}).some((r) => r.url.includes("bundle"))).toBe(false);
    });

    test("ignores non-string manifest entries instead of caching 'undefined'", () => {
        const urls = push({ Files: { layersFile: null, uiFile: "", modules: { x: 42 } } }).map(
            (r) => r.url
        );

        expect(urls.some((u) => u.includes("null") || u.includes("undefined"))).toBe(false);
    });
});

describe("_addConfigResources — the root mapping.json follows the profile loader's rule", () => {
    // The runtime loader fetches `<profile>/mapping.json` only for a LEGACY profile with a
    // `normalized: false` layer (kernel/config/profile.ts). Asking for it in any other case
    // made every offline preparation of a modular profile retry a 404 and log errors.
    const push = (profile: Record<string, unknown>) => {
        const resources: Resources = [];
        ResourceEnumerator._addConfigResources(resources, profile, "tourism", "../profiles");
        return resources;
    };
    const rootMapping = (resources: Resources) =>
        resources.filter((r) => r.url === "../profiles/tourism/mapping.json");

    test("a modular profile without a mapping file requests no mapping.json", () => {
        const urls = push(V2_PROFILE).map((r) => r.url);

        expect(urls.some((u) => u.endsWith("mapping.json"))).toBe(false);
    });

    test("a modular profile with Files.mappingFile caches that file, not the root one", () => {
        const profile = { ...V2_PROFILE, Files: { ...V2_PROFILE.Files, mappingFile: "m.json" } };
        const resources = push(profile);

        expect(resources.map((r) => r.url)).toContain("../profiles/tourism/m.json");
        expect(rootMapping(resources)).toEqual([]);
    });

    test("a modular profile by version (>= 1.2, no Files) requests no mapping.json", () => {
        const profile = { version: "1.2.0", layers: [{ id: "a", normalized: false }] };

        expect(rootMapping(push(profile))).toEqual([]);
    });

    test("a legacy profile with a normalized:false layer caches it, as optional", () => {
        const profile = { version: "1.1", layers: [{ id: "a" }, { id: "b", normalized: false }] };

        expect(rootMapping(push(profile))).toEqual([
            {
                url: "../profiles/tourism/mapping.json",
                type: "config",
                priority: 1,
                optional: true,
            },
        ]);
    });

    test("a legacy profile whose layers are all normalized requests no mapping.json", () => {
        expect(rootMapping(push({ layers: [{ id: "a" }, { id: "b", normalized: true }] }))).toEqual(
            []
        );
        expect(rootMapping(push({}))).toEqual([]);
    });

    test("the local modular predicate agrees with ProfileLoader.isModularProfile", async () => {
        const { ProfileLoader } = await import("../../../src/kernel/config/profile-loader.js");
        const cases = [
            {},
            { Files: {} },
            { Files: null },
            { version: "1.1" },
            { version: "1.2" },
            { version: "2.0.0" },
            { version: "0.9" },
            { version: "x" },
            { version: 1.3 },
        ];
        for (const profile of cases) {
            const layers = [{ id: "a", normalized: false }];
            const requested = rootMapping(push({ ...profile, layers })).length === 1;
            expect(requested, JSON.stringify(profile)).toBe(
                !ProfileLoader.isModularProfile(profile)
            );
        }
    });
});

describe("_addLayerResources — layers are hydrated upstream, NOT a stale reader", () => {
    // `if (!profile.layers) return;` looks exactly like the C-7 bug — it is not.
    // loadProfileConfig resolves `layers` from Files.layersFile before the enumerator
    // sees the profile (the "Bug B" fix). Pinned here so nobody "fixes" a healthy path.
    test("no layers → nothing added (the hydrated-empty case)", async () => {
        const resources: Resources = [];

        await ResourceEnumerator._addLayerResources(resources, {}, "tourism", "../profiles", null);

        expect(resources).toEqual([]);
    });

    test("caches a layer's config file and the dataFile it declares", async () => {
        globalThis.fetch = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({ dataFile: "hebergements.geojson", type: "geojson" }),
        });
        const resources: Resources = [];

        await ResourceEnumerator._addLayerResources(
            resources,
            { layers: [LAYER] },
            "tourism",
            "../profiles",
            null
        );

        expect(resources.map((r) => r.url)).toEqual([
            "../profiles/tourism/layers/hebergements/hebergements_config.json",
            "../profiles/tourism/layers/hebergements/hebergements.geojson",
        ]);
        expect(resources[1]?.type).toBe("geojson");
    });

    // 🛑 THE TEST ABOVE WAS GREEN ON A FICTION, AND THAT IS WHY THIS ONE EXISTS.
    //
    // It feeds `{ dataFile: "..." }` — the NORMALISED shape, produced by
    // `profile-loader.ts` when hydrating a profile. **No layer config file in
    // the repo carries it**: measured, 46 of 48 declare
    // `data: { directory, file }`, and 0 declare `dataFile`. Yet this path
    // refetches the RAW config.
    //
    // The test thus described an input production never sees, and it stayed
    // green while the data was enumerated for no layer. The instrument
    // carried the bias it should have measured — it is kept as-is (the
    // normalised shape stays accepted) and the two below cover the REAL shape.
    test("4.2 — la forme RÉELLE `data: { directory, file }` est énumérée", async () => {
        globalThis.fetch = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({
                data: { directory: "data", file: "hebergements.geojson" },
                type: "geojson",
            }),
        });
        const resources: Resources = [];

        await ResourceEnumerator._addLayerResources(
            resources,
            { layers: [LAYER] },
            "tourism",
            "../profiles",
            null
        );

        expect(resources.map((r) => r.url)).toEqual([
            "../profiles/tourism/layers/hebergements/hebergements_config.json",
            "../profiles/tourism/layers/hebergements/data/hebergements.geojson",
        ]);
        expect(resources[1]?.type).toBe("geojson");
    });

    test("4.2 — `directory` omis retombe sur `data/`, jamais sur la racine", async () => {
        globalThis.fetch = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({ data: { file: "hebergements.geojson" } }),
        });
        const resources: Resources = [];

        await ResourceEnumerator._addLayerResources(
            resources,
            { layers: [LAYER] },
            "tourism",
            "../profiles",
            null
        );

        // The sneaky failure if the default vanished: a directory-less URL
        // answers 404, and a 404 on an optional resource stays quiet.
        expect(resources[1]?.url).toBe(
            "../profiles/tourism/layers/hebergements/data/hebergements.geojson"
        );
    });

    test("a config without dataFile yields the config alone", async () => {
        globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
        const resources: Resources = [];

        await ResourceEnumerator._addLayerResources(
            resources,
            { layers: [LAYER] },
            "tourism",
            "../profiles",
            null
        );

        expect(resources).toHaveLength(1);
    });

    test("a non-ok config response is tolerated (config still cached)", async () => {
        globalThis.fetch = vi.fn().mockResolvedValue({ ok: false, status: 404 });
        const resources: Resources = [];

        await ResourceEnumerator._addLayerResources(
            resources,
            { layers: [LAYER] },
            "tourism",
            "../profiles",
            null
        );

        expect(resources).toHaveLength(1);
    });

    test("honours the user's layer selection", async () => {
        globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
        const resources: Resources = [];

        await ResourceEnumerator._addLayerResources(
            resources,
            { layers: [LAYER, { id: "autre", configFile: "layers/autre/autre_config.json" }] },
            "tourism",
            "../profiles",
            { layers: ["hebergements"] }
        );

        expect(resources.every((r) => r.layerId === "hebergements")).toBe(true);
    });

    // ── templated layers ─────────────────────────────────────────────────────────
    //
    // 🛑 These three cases guard a defect that lived SILENTLY: a
    // `layerTemplates` instance carries its config INLINE and has no
    // `configFile`, so it crossed `_addLayerResources` producing not a single
    // resource. On the former test-bench profile, 24 layers out of 42 — 57% of the demo profile —
    // were checkable in the offline selector and pulled nothing. An
    // unenumerated layer is not a failing layer: nothing said so.

    test("une couche à config EN LIGNE énumère sa donnée, sans aucun fetch", async () => {
        globalThis.fetch = vi.fn();
        const resources: Resources = [];

        await ResourceEnumerator._addLayerResources(
            resources,
            {
                layers: [
                    {
                        id: "pluviometrie_janvier",
                        inlineConfig: {
                            id: "pluviometrie_janvier",
                            data: { directory: "data", file: "pluviometrie_janvier.geojson" },
                        },
                    },
                ],
            },
            "tourism",
            "../profiles",
            null
        );

        // The directory is `layers/<id>` — the convention
        // `profile-loader.ts` applies to the same layers. Reusing it
        // rather than inventing one is what keeps the offline path and the
        // boot path from diverging.
        expect(resources).toEqual([
            {
                url: "../profiles/tourism/layers/pluviometrie_janvier/data/pluviometrie_janvier.geojson",
                type: "geojson",
                priority: 3,
                layerId: "pluviometrie_janvier",
            },
        ]);
        // The config is already in `layers.json`, enumerated with the profile: nothing to refetch.
        expect(globalThis.fetch).not.toHaveBeenCalled();
    });

    test("une couche à config EN LIGNE sans donnée déclarée n'énumère rien, sans jeter", async () => {
        globalThis.fetch = vi.fn();
        const resources: Resources = [];

        await ResourceEnumerator._addLayerResources(
            resources,
            { layers: [{ id: "tuilee", inlineConfig: { id: "tuilee", type: "tile" } }] },
            "tourism",
            "../profiles",
            null
        );

        expect(resources).toEqual([]);
    });

    test("configFile et inlineConfig coexistent sans se marcher dessus", async () => {
        globalThis.fetch = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({ data: { directory: "data", file: "h.geojson" } }),
        });
        const resources: Resources = [];

        await ResourceEnumerator._addLayerResources(
            resources,
            {
                layers: [
                    LAYER,
                    {
                        id: "templatee",
                        inlineConfig: { id: "templatee", data: { file: "t.geojson" } },
                    },
                ],
            },
            "tourism",
            "../profiles",
            null
        );

        // The classic layer yields its config AND its data; the templated one its data alone.
        expect(resources.filter((r) => r.layerId === "hebergements")).toHaveLength(2);
        expect(resources.filter((r) => r.layerId === "templatee")).toEqual([
            {
                url: "../profiles/tourism/layers/templatee/data/t.geojson",
                type: "geojson",
                priority: 3,
                layerId: "templatee",
            },
        ]);
    });

    test("a layer with a direct url needs no config fetch", async () => {
        globalThis.fetch = vi.fn();
        const resources: Resources = [];

        await ResourceEnumerator._addLayerResources(
            resources,
            { layers: [{ id: "direct", url: "https://example.com/d.geojson", type: "geojson" }] },
            "tourism",
            "../profiles",
            null
        );

        expect(resources).toEqual([
            {
                url: "https://example.com/d.geojson",
                type: "geojson",
                priority: 3,
                layerId: "direct",
            },
        ]);
        expect(globalThis.fetch).not.toHaveBeenCalled();
    });

    test("an unreachable layer config degrades to config-only, without throwing", async () => {
        globalThis.fetch = vi.fn().mockRejectedValue(new Error("offline"));
        const resources: Resources = [];

        await expect(
            ResourceEnumerator._addLayerResources(
                resources,
                { layers: [LAYER] },
                "tourism",
                "../profiles",
                null
            )
        ).resolves.toBeUndefined();
        expect(resources).toHaveLength(1);
    });

    test("a tile layer enumerates its tiles only when the user asked for them", async () => {
        // NB: the layer descriptor itself is pushed with `type: "tile"` too, so assert on
        // the calculator's output (t/1.png), not on the type — they are different things.
        const tiled = { layers: [{ id: "t", url: "x/{z}/{x}/{y}.png", type: "tile" }] };
        const withTiles: Resources = [];
        const without: Resources = [];

        await ResourceEnumerator._addLayerResources(withTiles, tiled, "p", "../profiles", {
            includeTiles: true,
        });
        await ResourceEnumerator._addLayerResources(without, tiled, "p", "../profiles", {
            includeTiles: false,
        });

        expect(withTiles.map((r) => r.url)).toContain("t/1.png");
        expect(without.map((r) => r.url)).not.toContain("t/1.png");
        expect(without).toHaveLength(1);
    });
});

describe("_addLayerResources — a layer read online only is described, not prepared", () => {
    const service = { id: "service", configFile: "layers/service/service_config.json" };
    const other = { id: "other", configFile: "layers/other/other_config.json" };
    const selection = { layers: [] as string[], describedLayers: ["service"] };

    async function urlsOf(profile: Record<string, unknown>): Promise<unknown[]> {
        globalThis.fetch = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({
                data: { file: "extract.geojson" },
                styles: { default: "default.json" },
            }),
        });
        const resources: Resources = [];
        await ResourceEnumerator._addLayerResources(
            resources,
            { layers: [service, other], ...profile },
            "monde",
            "../profiles",
            selection
        );
        return resources.map((r) => r.url);
    }

    test("🛑 its configuration and its styles are kept, without its data", async () => {
        expect(await urlsOf({})).toEqual([
            "../profiles/monde/layers/service/service_config.json",
            "../profiles/monde/layers/service/styles/default.json",
        ]);
    });

    test("a profile served with its bundle needs neither: the bundle holds them", async () => {
        expect(await urlsOf({ bundleFile: "profile-bundle.json" })).toEqual([]);
        expect(globalThis.fetch).not.toHaveBeenCalled();
    });
});

describe("_resolveUrl — absolute stays, relative gets the profile base", () => {
    const resolve = (u: string) => ResourceEnumerator._resolveUrl(u, "../profiles", "tourism");

    test("keeps an http(s) URL untouched", () => {
        expect(resolve("https://example.com/a.json")).toBe("https://example.com/a.json");
        expect(resolve("http://example.com/a.json")).toBe("http://example.com/a.json");
    });

    test("keeps an already-relative ../ URL untouched", () => {
        expect(resolve("../profiles/tourism/x.json")).toBe("../profiles/tourism/x.json");
    });

    test("anchors a bare or ./ path under the profile", () => {
        expect(resolve("data/x.json")).toBe("../profiles/tourism/data/x.json");
        expect(resolve("./data/x.json")).toBe("../profiles/tourism/data/x.json");
    });
});

describe("_enumerateTiles — delegates to the calculator, never throws", () => {
    test("returns what the calculator enumerates", async () => {
        expect(await ResourceEnumerator._enumerateTiles({ url: "x" }, "p")).toEqual([
            { url: "t/1.png", type: "tile" },
        ]);
    });

    test("a calculator failure degrades to an empty list", async () => {
        vi.mocked(CacheCalculator.enumerateTiles).mockRejectedValueOnce(new Error("boom"));

        expect(await ResourceEnumerator._enumerateTiles({ url: "x" }, "p")).toEqual([]);
    });
});

describe("_addBasemapResources — only offline basemaps, only on demand", () => {
    test("does nothing unless the user asked for tiles", async () => {
        G.__basemaps = { osm: { id: "osm", offline: true, url: "x/{z}/{x}/{y}.png" } };
        const resources: Resources = [];

        await ResourceEnumerator._addBasemapResources(resources, "p", { includeTiles: false });

        expect(resources).toEqual([]);
    });

    test("skips basemaps not flagged offline", async () => {
        G.__basemaps = { osm: { id: "osm", offline: false, url: "x" } };
        const resources: Resources = [];

        await ResourceEnumerator._addBasemapResources(resources, "p", { includeTiles: true });

        expect(resources).toEqual([]);
    });

    test("enumerates tiles for a raster offline basemap", async () => {
        G.__basemaps = { osm: { id: "osm", offline: true, url: "x/{z}/{x}/{y}.png" } };
        const resources: Resources = [];

        await ResourceEnumerator._addBasemapResources(resources, "p", { includeTiles: true });

        expect(resources).toEqual([{ url: "t/1.png", type: "tile" }]);
    });

    test("honours the basemap selection", async () => {
        G.__basemaps = {
            osm: { id: "osm", offline: true, url: "x" },
            ign: { id: "ign", offline: true, url: "y" },
        };
        const resources: Resources = [];

        await ResourceEnumerator._addBasemapResources(resources, "p", {
            includeTiles: true,
            basemaps: ["osm"],
        });

        expect(CacheCalculator.enumerateTiles).toHaveBeenCalledTimes(1);
        expect(resources).toHaveLength(1);
    });

    test("routes a vector basemap to the style resolver, not the tile calculator", async () => {
        G.__basemaps = {
            v: { id: "v", offline: true, type: "maplibre", style: "s.json" },
        };
        const resources: Resources = [];

        await ResourceEnumerator._addBasemapResources(resources, "p", {
            includeTiles: true,
            vectorZone: { bbox: [0, 0, 1, 1], maxZoom: 10 } as never,
        });

        // Third argument: the preparation trace, absent when the caller passes none.
        expect(StyleResolver.enumerate).toHaveBeenCalledWith(
            "s.json",
            { bbox: [0, 0, 1, 1], maxZoom: 10 },
            undefined
        );
        expect(CacheCalculator.enumerateTiles).not.toHaveBeenCalled();
        expect(resources).toEqual([{ url: "style.json", type: "style" }]);
    });

    test("a style without url is treated as vector too (style && !url)", async () => {
        G.__basemaps = { v: { id: "v", offline: true, style: "s.json" } };
        const resources: Resources = [];

        await ResourceEnumerator._addBasemapResources(resources, "p", { includeTiles: true });

        expect(StyleResolver.enumerate).toHaveBeenCalled();
    });
});

describe("_addVectorBasemapResources — a zone is optional, a style is not", () => {
    test("no style URL → nothing, and no resolver call", async () => {
        expect(await ResourceEnumerator._addVectorBasemapResources({ id: "v" }, {})).toEqual([]);
        expect(StyleResolver.enumerate).not.toHaveBeenCalled();
    });

    test("without a download zone the style is still resolved (zone = null)", async () => {
        await ResourceEnumerator._addVectorBasemapResources({ id: "v", style: "s.json" }, {});

        expect(StyleResolver.enumerate).toHaveBeenCalledWith("s.json", null, undefined);
    });
});

describe("_loadSelection — reads the user's stored choice", () => {
    test("returns the stored selection", async () => {
        G.__selection = { layers: ["a"], basemaps: [] };

        expect(await ResourceEnumerator._loadSelection("tourism")).toEqual({
            layers: ["a"],
            basemaps: [],
        });
        expect(CacheStorage.loadLayerSelection).toHaveBeenCalledWith("tourism");
    });

    test("returns null when nothing was stored", async () => {
        expect(await ResourceEnumerator._loadSelection("tourism")).toBeNull();
    });
});

describe("enumerateAll — the whole shopping list", () => {
    test("assembles config + sprite + layers, and loads the selection when not given", async () => {
        G.__selection = { layers: ["hebergements"] };
        globalThis.fetch = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({ dataFile: "hebergements.geojson", type: "geojson" }),
        });
        const profile = {
            ...V2_PROFILE,
            // Both hydrated by loadProfileConfig before we get here.
            layers: [LAYER],
            icons: { spriteUrl: "../profiles/tourism/icons/sprite_tourism.svg" },
        };

        const resources = await ResourceEnumerator.enumerateAll(profile, "tourism");
        const urls = resources.map((r) => r.url);

        expect(CacheStorage.loadLayerSelection).toHaveBeenCalledWith("tourism");
        expect(urls).toContain("../profiles/tourism/profile.json");
        // C-7: the sprite is in the list. Before the fix it never was.
        expect(urls).toContain("../profiles/tourism/icons/sprite_tourism.svg");
        expect(urls).toContain("../profiles/tourism/layers/hebergements/hebergements.geojson");
    });

    test("an explicit selection short-circuits the stored one", async () => {
        globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });

        await ResourceEnumerator.enumerateAll({ ...V2_PROFILE, layers: [] }, "tourism", {
            layers: [],
        });

        expect(CacheStorage.loadLayerSelection).not.toHaveBeenCalled();
    });

    test("a profile with no sprite still enumerates its config", async () => {
        const resources = await ResourceEnumerator.enumerateAll(V2_PROFILE, "tourism", {
            layers: [],
        });

        expect(resources.some((r) => r.type === "icon")).toBe(false);
        expect(resources.some((r) => r.url.endsWith("profile.json"))).toBe(true);
    });
    // ── `enableTileCache` is READ by the engine, and it is a VETO ────────────────────────
    //
    // 🛑 THIS BLOCK EXISTS BECAUSE THE FLAG WAS READ BY NOBODY core-side. It
    // was written in four places and read in none; the engine only knew
    // `selection.includeTiles`, a value the INTERFACE persists. Measured in
    // the browser on 03/08 (`scripts/probe-tile-cache-arbitration.mjs`):
    // without a persisted selection, `cacheProfile()` enumerated NO tile —
    // the exact opposite of what the removal inventory announced.

    describe("enableTileCache — le drapeau atteint enfin le moteur (3.13)", () => {
        beforeEach(() => {
            G.__tileFlag = undefined;
            G.__basemaps = { osm: { id: "osm", offline: true, url: "https://t/{z}.png" } };
        });

        afterEach(() => {
            G.__tileFlag = undefined;
        });

        test("sans sélection persistée, le drapeau à `true` fait énumérer les tuiles", async () => {
            // The case of the UI-less host: it has no other way to express
            // the setting, and before the fix it never got tiles.
            const resources: Resources = [];

            await ResourceEnumerator._addBasemapResources(resources, "p", null);

            expect(resources.length).toBeGreaterThan(0);
        });

        test("le drapeau à `false` VETO, même sur une sélection qui dit oui", async () => {
            // A veto, not a default: a selection persisted before the profile
            // changed its mind must not be able to override it.
            G.__tileFlag = false;
            const resources: Resources = [];

            await ResourceEnumerator._addBasemapResources(resources, "p", { includeTiles: true });

            expect(resources).toEqual([]);
        });

        test("le drapeau à `true` laisse la sélection refuser", async () => {
            // Counter-proof: without it, a read always returning `true` would
            // pass the two previous tests.
            const resources: Resources = [];

            await ResourceEnumerator._addBasemapResources(resources, "p", { includeTiles: false });

            expect(resources).toEqual([]);
        });

        test("le veto porte AUSSI sur les couches tuilées, pas seulement sur les fonds", async () => {
            // The two enumeration sites are distinct; wiring one without the
            // other would leave half the flag mute.
            G.__tileFlag = false;
            const resources: Resources = [];

            await ResourceEnumerator._addLayerResources(
                resources,
                { layers: [{ id: "l1", type: "tile", url: "https://t/{z}.png" }] },
                "p",
                "../profiles",
                { includeTiles: true }
            );

            // ⚠️ We assert on the ENUMERATED URL (the calculator mock returns
            // `t/1.png`), not on `r.type === "tile"`: the layer itself is
            // pushed with that type, so a type assertion would have turned
            // red on the layer entry — my first instrument measured something
            // other than what it announced.
            expect(resources.some((r) => r.url === "t/1.png")).toBe(false);
        });
    });
});

describe("les ressources NOMMÉES par le profil sont jugées sur leur origine", () => {
    // A direct layer `url`, a `fetchOptions` list and the icon sprite took their URL as
    // written, third parties included. They now obey the rule a layer's entity source obeys
    // (`pullVerdict`): silent in a profile that declares nothing, and from the first
    // declaration on, a declared origin or the page's own — nothing else.
    const THIRD = "https://tiers.example";
    const API = "https://api.example";
    const DECLARED = [{ origin: API, roles: ["data"], cacheable: false, authenticated: true }];
    const fieldsWith = (url: string) => ({
        attributes: { fields: [{ options: { fetchOptions: url } }] },
    });

    /** Enumerates the three kinds at once, each served by `host`. */
    const enumerate = async (host: string, trace?: { refusedOrigins?: unknown }) => {
        const resources: Resources = [];
        ResourceEnumerator._addSpriteResources(
            resources,
            { profile: { icons: { spriteUrl: `${host}/sprite.svg` } }, profileId: "p" },
            trace as never
        );
        await ResourceEnumerator._addLayerResources(
            resources,
            {
                layers: [
                    { id: "direct", type: "geojson", url: `${host}/data.geojson` },
                    { id: "form", inlineConfig: fieldsWith(`${host}/options.json`) },
                ],
            },
            "p",
            "../profiles",
            null,
            trace as never
        );
        return resources.map((r) => r.url);
    };
    const three = (host: string) => [
        `${host}/sprite.svg`,
        `${host}/data.geojson`,
        `${host}/options.json`,
    ];

    test("sans déclaration, rien ne change : un tiers est préparé comme avant", async () => {
        expect(await enumerate(THIRD)).toEqual(three(THIRD));
    });

    test("🛑 dans un profil qui déclare, un tiers non déclaré n'est pas préparé — et il est nommé", async () => {
        G.__dataOrigins = DECLARED;
        const trace: { refusedOrigins?: unknown } = {};

        expect(await enumerate(THIRD, trace)).toEqual([]);
        expect(trace.refusedOrigins).toEqual([
            { source: "icon sprite", origin: THIRD },
            { source: "layer direct", origin: THIRD },
            { source: "layer form", origin: THIRD },
        ]);
    });

    test("🛑 une origine déclarée `authenticated` reste préparable — ce n'est pas la règle des tuiles", async () => {
        // `prefetch` is dropped from an authenticated declaration: under the tile rule the
        // option list of the data API would never be prepared.
        G.__dataOrigins = DECLARED;
        const trace: { refusedOrigins?: unknown } = {};

        expect(await enumerate(API, trace)).toEqual(three(API));
        expect(trace.refusedOrigins).toBeUndefined();
    });

    test("l'origine de la page reste implicite dans un profil qui déclare", async () => {
        G.__dataOrigins = DECLARED;
        const resources: Resources = [];
        ResourceEnumerator._addSpriteResources(resources, {
            profile: {
                icons: { spriteUrl: "../profiles/p/icons/sprite.svg" },
            },
            profileId: "p",
        });
        await ResourceEnumerator._addLayerResources(
            resources,
            { layers: [{ id: "direct", type: "geojson", url: "data/d.geojson" }] },
            "p",
            "../profiles",
            null
        );

        expect(resources.map((r) => r.url)).toEqual([
            "../profiles/p/icons/sprite.svg",
            "../profiles/p/data/d.geojson",
        ]);
    });

    test("le gabarit d'une couche tuilée n'est pas jugé ici : ses tuiles le sont, par leur règle", async () => {
        G.__dataOrigins = DECLARED;
        const resources: Resources = [];
        const trace: { refusedOrigins?: unknown } = {};

        await ResourceEnumerator._addLayerResources(
            resources,
            { layers: [{ id: "t", type: "tile", url: `${THIRD}/{z}/{x}/{y}.png` }] },
            "p",
            "../profiles",
            { includeTiles: false },
            trace as never
        );

        expect(resources.map((r) => r.url)).toEqual([`${THIRD}/{z}/{x}/{y}.png`]);
        expect(trace.refusedOrigins).toBeUndefined();
    });
});
