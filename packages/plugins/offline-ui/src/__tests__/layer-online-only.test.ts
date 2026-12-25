/**
 * A layer the preparation cannot keep is not said « cached ».
 *
 * The « Cache » column of a layer with no file of its own was judged on its CONFIGURATION: a
 * GeoTIFF read from a remote address and a layer of remote tiles read ✓ « cached » after a
 * download that had stored nothing of them, and came back empty off the network. Such a layer
 * is now said what it is — read online only — whatever the manifest holds.
 *
 * Witnesses: a raster layer that declares its offline tiles, and a layer with no source at all,
 * keep the mark of their configuration.
 */
import { vi, describe, test, expect, beforeEach, afterEach } from "vitest";

import { LS } from "../cache/layer-selector/core.js";
import "../cache/layer-selector/data-fetching.js";
import "../cache/layer-selector/row-rendering.js";
import "../cache/layer-selector/selection-cache.js";
import { beginCacheStatusPass } from "../cache/layer-selector/config-cache.js";
import { layerStoredData } from "../cache/layer-selector/layer-stored-data.js";
import type { LayerLike } from "../cache/layer-selector/layer-selector-types.js";

const G = globalThis as unknown as { GeoLeaf?: Record<string, unknown> };

const TILES = "https://tiles.test/sst/{z}/{y}/{x}.png";

/** The layer configurations served, by layer id. */
const CONFIGS: Record<string, Record<string, unknown>> = {
    geotiff: { label: "GeoTIFF", plugin: "cog", data: { url: "https://open.test/relief.tif" } },
    live_images: { label: "Images", data: { raster: { kind: "xyz", url: TILES } } },
    vector_tiles: {
        label: "Tuiles",
        data: { vectorTiles: { enabled: true, tilesUrl: "https://tiles.test/{z}/{x}/{y}.pbf" } },
    },
    direct: { label: "Adresse directe", data: { url: "https://open.test/sites.geojson" } },
    live_feed: {
        label: "Flux",
        data: { realtime: { enabled: true, url: "https://feed.test/now.json" } },
    },
    raster_kept: {
        label: "Raster préparé",
        data: {
            raster: { kind: "xyz", url: TILES, offline: true, offlineBounds: [0, 0, 1, 1] },
        },
    },
    sourceless: { label: "Sans source" },
    by_file: { label: "Par fichier", data: { file: "sites.geojson" } },
};

const ONLINE_ONLY = ["geotiff", "live_images", "vector_tiles", "direct", "live_feed"];

const layerOf = (id: string): LayerLike => ({
    id,
    configFile: `layers/${id}/${id}_config.json`,
    layerDir: `layers/${id}`,
});

let seq = 0;
let profileId = "";
let manifest: Array<{ url: string }> = [];
let container: HTMLElement;
let saved: { layers?: string[]; describedLayers?: string[] } | null = null;

const configUrl = (id: string): string => `profiles/${profileId}/layers/${id}/${id}_config.json`;

function install(): void {
    const cfg: Record<string, unknown> = {
        "data.profilesBasePath": "profiles",
        "data.activeProfile": profileId,
        "modules.offline.cache.enableProfileCache": true,
        "modules.offline.cache.enableTileCache": true,
        basemaps: {},
    };
    G.GeoLeaf = G.GeoLeaf ?? {};
    G.GeoLeaf["Config"] = { get: (k: string, fb: unknown) => (k in cfg ? cfg[k] : fb) };
    const clear = (el: HTMLElement): void => el.replaceChildren();
    G.GeoLeaf["Utils"] = { DOMSecurity: { clearElement: clear, clearElementFast: clear } };
    G.GeoLeaf["Storage"] = {
        isPluginLoaded: () => true,
        isAvailable: () => true,
        Cache: {
            Storage: {
                loadLayerSelection: vi.fn(async () => saved),
                saveLayerSelection: vi.fn(async (_id: string, selection: { layers?: string[] }) => {
                    saved = selection;
                }),
            },
        },
        CacheManager: { getCacheStatus: vi.fn(async () => ({ resources: manifest })) },
    };
    globalThis.fetch = vi.fn(async (url: unknown, opts?: { method?: string }) => {
        if ((opts?.method ?? "GET") === "HEAD") return { ok: true, headers: { get: () => "10" } };
        const u = String(url);
        if (u.endsWith("profile.json")) {
            return {
                ok: true,
                status: 200,
                json: async () => ({ Files: { layersFile: "config/core/layers.json" } }),
            };
        }
        if (u.endsWith("config/core/layers.json")) {
            const layers = Object.keys(CONFIGS).map((id) => ({
                id,
                configFile: `layers/${id}/${id}_config.json`,
            }));
            return { ok: true, status: 200, json: async () => ({ layers }) };
        }
        const id = Object.keys(CONFIGS).find((key) => u.includes(`/${key}_config.json`));
        return id
            ? { ok: true, status: 200, json: async () => ({ ...CONFIGS[id] }) }
            : { ok: false, status: 404, json: async () => ({}) };
    }) as unknown as typeof fetch;
}

/** The row of a layer, once the table is filled. */
function rowOf(id: string): HTMLElement {
    const box = container.querySelector<HTMLInputElement>(`input[data-layer-id="${id}"]`);
    const row = box?.closest<HTMLElement>(".gl-cache-layers__row");
    if (!row) throw new Error(`no row for ${id}`);
    return row;
}

beforeEach(() => {
    seq += 1;
    // Distinct profile per test: the layer-config memo outlives a test.
    profileId = `stored-data-${seq}`;
    manifest = [];
    saved = null;
    install();
    beginCacheStatusPass();
    container = document.createElement("div");
    document.body.appendChild(container);
    LS._layers = [];
    LS._basemaps = [];
    LS._eventListeners = [];
    LS._selectAllCheckbox = null;
    LS.init({}, container);
});

afterEach(() => {
    container?.remove();
    vi.restoreAllMocks();
    if (G.GeoLeaf) {
        G.GeoLeaf["Storage"] = undefined;
        G.GeoLeaf["Utils"] = undefined;
    }
});

describe("layerStoredData — a source the preparation does not download", () => {
    test.each(ONLINE_ONLY)("%s is `online`", (id) => {
        expect(layerStoredData(CONFIGS[id])).toEqual({ kind: "online" });
    });

    test("witnesses: declared offline tiles, no source, a data file are not `online`", () => {
        expect(layerStoredData(CONFIGS["raster_kept"])).toEqual({ kind: "none" });
        expect(layerStoredData(CONFIGS["sourceless"])).toEqual({ kind: "none" });
        expect(layerStoredData(CONFIGS["by_file"]).kind).toBe("file");
        // Entities pulled from a declared source are kept by another road than a file.
        expect(
            layerStoredData({
                data: { url: "https://api.test/items" },
                offline: { source: { url: "https://api.test/items" } },
            })
        ).toEqual({ kind: "none" });
        // A live feed WITH a snapshot file is stored through that file.
        expect(
            layerStoredData({ data: { file: "snapshot.geojson", realtime: { enabled: true } } })
        ).toEqual({ kind: "file", path: "data/snapshot.geojson" });
    });
});

describe("a layer read online only — never said cached", () => {
    test.each(ONLINE_ONLY)("%s: `online` with its configuration in the manifest", async (id) => {
        manifest = [{ url: configUrl(id) }];
        beginCacheStatusPass();
        await expect(LS.layerCacheState(layerOf(id))).resolves.toBe("online");
        await expect(LS.isLayerCached(layerOf(id))).resolves.toBe(false);
    });

    test("witnesses keep the mark of their configuration", async () => {
        manifest = [{ url: configUrl("raster_kept") }, { url: configUrl("sourceless") }];
        beginCacheStatusPass();
        await expect(LS.layerCacheState(layerOf("raster_kept"))).resolves.toBe("cached");
        await expect(LS.layerCacheState(layerOf("sourceless"))).resolves.toBe("cached");
    });

    test.each(ONLINE_ONLY)("%s: its box is not offered, whatever was saved", async (id) => {
        // The box stayed ticked and counted in the selection beside a cell saying "Online
        // only": the preparation was promised a layer it stores nothing of.
        saved = { layers: [...ONLINE_ONLY, "raster_kept", "by_file"] };
        await LS.populate();
        const row = rowOf(id);
        const box = row.querySelector<HTMLInputElement>("input[data-layer-id]");
        expect(box?.disabled).toBe(true);
        expect(box?.checked).toBe(false);
        expect(row.dataset["offlineUnavailable"]).toBe("online");
        expect(row.title).toBe("storage.layers.onlineOnly");
    });

    test("the selection written holds none of them, and keeps the layers that are stored", async () => {
        await LS.populate();
        expect(saved?.layers).toEqual(expect.arrayContaining(["raster_kept", "by_file"]));
        for (const id of ONLINE_ONLY) expect(saved?.layers).not.toContain(id);
        // Named apart: a start off the network has to know them, without their data.
        expect(saved?.describedLayers).toEqual(ONLINE_ONLY);
        const kept = rowOf("raster_kept").querySelector<HTMLInputElement>("input[data-layer-id]");
        expect(kept?.disabled).toBe(false);
        expect(kept?.checked).toBe(true);
    });

    test("its cell says so, first drawn and redrawn after a download", async () => {
        await LS.populate();
        const title = (id: string): string | undefined =>
            rowOf(id).querySelector<HTMLElement>(".gl-cache-layers__td-cache")?.title;
        expect(title("geotiff")).toBe("storage.layers.onlineOnly");

        manifest = Object.keys(CONFIGS).map((id) => ({ url: configUrl(id) }));
        await LS.refreshCacheIcons();
        expect(title("geotiff")).toBe("storage.layers.onlineOnly");
        expect(title("live_images")).toBe("storage.layers.onlineOnly");
        expect(rowOf("geotiff").querySelector(".gl-cache-layers__status--cached")).toBeNull();
        expect(title("sourceless")).toBe("storage.layers.cached");
    });
});
