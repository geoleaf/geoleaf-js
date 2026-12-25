/**
 * The « Cache » column of a layer row is judged on the layer's ENTITIES.
 *
 * Two defects held by this suite. A layer whose configuration was stored and whose data was
 * not read « cached » — for a layer described by a file the data address was not even searched.
 * And a plugin layer read by window, whose file the preparation never downloads, was offered,
 * ticked, and shown like any other.
 *
 * Each assertion has its witness: the same layer with its data in the manifest reads ✓, so a ✗
 * without it is the rule's doing, not the harness's.
 */
import { vi, describe, test, expect, beforeEach, afterEach } from "vitest";

import { LS } from "../cache/layer-selector/core.js";
import "../cache/layer-selector/data-fetching.js";
import "../cache/layer-selector/row-rendering.js";
import "../cache/layer-selector/selection-cache.js";
import { beginCacheStatusPass } from "../cache/layer-selector/config-cache.js";
import { layerStoredData, storedDataAddress } from "../cache/layer-selector/layer-stored-data.js";
import type { LayerLike } from "../cache/layer-selector/layer-selector-types.js";

const G = globalThis as unknown as { GeoLeaf?: Record<string, unknown> };

/** The layer configurations served, by layer id. */
const CONFIGS: Record<string, Record<string, unknown>> = {
    by_file: { label: "Par fichier", data: { file: "sites.geojson" } },
    whole: { label: "Entier", plugin: "flatgeobuf", data: { url: "layers/whole/data/w.fgb" } },
    windowed: {
        label: "Par emprise",
        plugin: "flatgeobuf",
        data: { url: "layers/windowed/data/w.fgb", bbox: [2, 41, 8, 51] },
    },
    service: { label: "Service", data: { raster: { kind: "wms", url: "https://wms.test/wms" } } },
};

const layerOf = (id: string): LayerLike => ({
    id,
    configFile: `layers/${id}/${id}_config.json`,
    layerDir: `layers/${id}`,
});

let seq = 0;
let profileId = "";
let manifest: Array<{ url: string }> = [];
let container: HTMLElement;
let saved: { layers?: string[] } | null = null;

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

describe("layerStoredData — which file holds a layer's entities", () => {
    test("a data file, placed under its directory", () => {
        expect(layerStoredData({ data: { file: "a.geojson" } })).toEqual({
            kind: "file",
            path: "data/a.geojson",
        });
        expect(layerStoredData({ data: { directory: "raw", file: "a.json" } })).toEqual({
            kind: "file",
            path: "raw/a.json",
        });
        expect(layerStoredData({ dataFile: "data/a.geojson" })).toEqual({
            kind: "file",
            path: "data/a.geojson",
        });
    });

    test("a plugin file read whole, and one read by window", () => {
        expect(layerStoredData(CONFIGS["whole"])).toEqual({
            kind: "wholeFile",
            url: "layers/whole/data/w.fgb",
        });
        expect(layerStoredData(CONFIGS["windowed"])).toEqual({ kind: "windowed" });
    });

    test("no file: a service or a plugin of another format reads online, no config is nothing", () => {
        expect(layerStoredData(CONFIGS["service"])).toEqual({ kind: "online" });
        expect(layerStoredData({ plugin: "cog", data: { url: "https://x.test/a.tif" } })).toEqual({
            kind: "online",
        });
        expect(layerStoredData({ label: "Sans source" })).toEqual({ kind: "none" });
        expect(layerStoredData(null)).toEqual({ kind: "none" });
    });

    test("the address follows the loader's rule; none for a window or no file", () => {
        const profile = { base: "profiles", profileId: "p" };
        expect(
            storedDataAddress({ kind: "file", path: "data/a.geojson" }, profile, "layers/a")
        ).toBe("profiles/p/layers/a/data/a.geojson");
        expect(storedDataAddress({ kind: "wholeFile", url: "layers/a/a.fgb" }, profile)).toBe(
            "profiles/p/layers/a/a.fgb"
        );
        expect(storedDataAddress({ kind: "wholeFile", url: "/shared/a.fgb" }, profile)).toBe(
            "/shared/a.fgb"
        );
        expect(storedDataAddress({ kind: "windowed" }, profile)).toBeNull();
        expect(storedDataAddress({ kind: "none" }, profile)).toBeNull();
    });
});

describe("isLayerCached — the entities, never the configuration alone", () => {
    test("a layer whose configuration alone is stored is NOT cached", async () => {
        manifest = [{ url: configUrl("by_file") }];
        beginCacheStatusPass();
        await expect(LS.isLayerCached(layerOf("by_file"))).resolves.toBe(false);

        // Witness: with its data file, the same layer is.
        manifest = [
            { url: configUrl("by_file") },
            { url: `profiles/${profileId}/layers/by_file/data/sites.geojson` },
        ];
        beginCacheStatusPass();
        await expect(LS.isLayerCached(layerOf("by_file"))).resolves.toBe(true);
    });

    test("a plugin layer read whole is cached with its file, not with its configuration", async () => {
        manifest = [{ url: configUrl("whole") }];
        beginCacheStatusPass();
        await expect(LS.isLayerCached(layerOf("whole"))).resolves.toBe(false);

        manifest = [{ url: `../profiles/${profileId}/layers/whole/data/w.fgb` }];
        beginCacheStatusPass();
        await expect(LS.isLayerCached(layerOf("whole"))).resolves.toBe(true);
    });

    test("a service read online is not cached by its stored configuration", async () => {
        // The other side — a layer with nothing to download keeps the mark of its
        // configuration — is held by `layer-online-only.test.ts`.
        manifest = [{ url: configUrl("service") }];
        beginCacheStatusPass();
        await expect(LS.isLayerCached(layerOf("service"))).resolves.toBe(false);
        await expect(LS.layerCacheState(layerOf("service"))).resolves.toBe("online");
    });

    test("a configuration that cannot be read does not make its layer cached", async () => {
        const unknown = layerOf("unreadable");
        manifest = [{ url: configUrl("unreadable") }];
        beginCacheStatusPass();
        await expect(LS.isLayerCached(unknown)).resolves.toBe(false);
    });
});

describe("a layer read by window — said unavailable off the network", () => {
    test("its state is `unavailable`, whatever the manifest holds", async () => {
        manifest = [
            { url: configUrl("windowed") },
            { url: `profiles/${profileId}/layers/windowed/data/w.fgb` },
        ];
        beginCacheStatusPass();
        await expect(LS.layerCacheState(layerOf("windowed"))).resolves.toBe("unavailable");
        await expect(LS.isLayerCached(layerOf("windowed"))).resolves.toBe(false);
        // Witness: the same file read whole is a layer like any other.
        await expect(LS.layerCacheState(layerOf("whole"))).resolves.toBe("missing");
    });

    test("its row is dimmed, unticked, not selectable, and says why", async () => {
        saved = { layers: ["windowed", "whole", "by_file", "service"] };
        await LS.populate();

        const row = rowOf("windowed");
        const box = row.querySelector<HTMLInputElement>("input[data-layer-id]");
        expect(row.dataset["offlineUnavailable"]).toBe("windowed");
        expect(row.title).toBe("storage.layers.notAvailableOffline");
        expect(box?.disabled).toBe(true);
        expect(box?.checked).toBe(false);
        const cell = row.querySelector<HTMLElement>(".gl-cache-layers__td-cache");
        expect(cell?.title).toBe("storage.layers.notAvailableOffline");
        expect(cell?.querySelector(".gl-cache-layers__status--none")).not.toBeNull();

        // Witness: the layer read whole keeps its box, ticked as saved.
        const whole = rowOf("whole").querySelector<HTMLInputElement>("input[data-layer-id]");
        expect(whole?.disabled).toBe(false);
        expect(whole?.checked).toBe(true);
        expect(rowOf("whole").dataset["offlineUnavailable"]).toBeUndefined();
    });

    test("it is left out of the selection written, and of « select all »", async () => {
        await LS.populate();
        // The service read online only is left out with it: nothing of it is prepared either.
        expect(saved?.layers).toEqual(["by_file", "whole"]);
        expect(LS._selectAllCheckbox?.checked).toBe(true);
        LS.updateSelectAllCheckbox();
        expect(LS._selectAllCheckbox?.indeterminate).toBe(false);
    });

    test("a refresh after a download leaves it unavailable", async () => {
        await LS.populate();
        manifest = [
            { url: configUrl("windowed") },
            { url: `profiles/${profileId}/layers/by_file/data/sites.geojson` },
        ];
        await LS.refreshCacheIcons();

        const title = (id: string): string | undefined =>
            rowOf(id).querySelector<HTMLElement>(".gl-cache-layers__td-cache")?.title;
        expect(title("windowed")).toBe("storage.layers.notAvailableOffline");
        expect(title("by_file")).toBe("storage.layers.cached");
        expect(title("whole")).toBe("storage.layers.notCached");
    });
});
