/**
 * `populate()` step by step — what the table is built from.
 *
 * Characterisation of four decisions no other suite held: which basemaps get a row, which
 * switch each kind of row is handed, a layer directory already known, and a profile file that
 * is not an object. Rows themselves are judged elsewhere: here they are observed, not rendered.
 */
import { vi, describe, test, expect, beforeEach, afterEach } from "vitest";

import { LS } from "../cache/layer-selector/core.js";
import "../cache/layer-selector/data-fetching.js";
import "../cache/layer-selector/row-rendering.js";
import "../cache/layer-selector/selection-cache.js";
import type { BasemapLike, LayerLike } from "../cache/layer-selector/layer-selector-types.js";

const G = globalThis as unknown as { GeoLeaf?: Record<string, unknown> };

let cfg: Record<string, unknown>;
let profileBody: unknown;
let seq = 0;

function install(): void {
    G.GeoLeaf = G.GeoLeaf ?? {};
    G.GeoLeaf["Config"] = { get: (k: string, fb: unknown) => (k in cfg ? cfg[k] : fb) };
    const clear = (el: HTMLElement): void => el.replaceChildren();
    G.GeoLeaf["Utils"] = { DOMSecurity: { clearElement: clear, clearElementFast: clear } };
    G.GeoLeaf["Storage"] = {
        isPluginLoaded: () => true,
        isAvailable: () => true,
        Cache: {
            Storage: {
                loadLayerSelection: vi.fn(async () => ({ layers: [], basemaps: [] })),
                saveLayerSelection: vi.fn(async () => undefined),
            },
        },
        CacheManager: { getCacheStatus: vi.fn(async () => ({ resources: [] })) },
    };
    globalThis.fetch = vi.fn(async () => ({
        ok: true,
        status: 200,
        headers: { get: () => "10" },
        json: async () => profileBody,
    })) as unknown as typeof fetch;
}

const layerRows = (): LayerLike[] => vi.mocked(LS.createLayerRow).mock.calls.map((call) => call[1]);
const basemapRows = (): BasemapLike[] =>
    vi.mocked(LS.createBasemapRow).mock.calls.map((call) => call[1]);

beforeEach(() => {
    seq += 1;
    cfg = {
        "data.profilesBasePath": "profiles",
        "data.activeProfile": `steps-${seq}`,
        basemaps: {
            kept: { id: "kept", offline: true },
            online: { id: "online", offline: false },
            silent: { id: "silent" },
        },
    };
    profileBody = {
        layers: [
            { id: "known", configFile: "layers/known/known_config.json", layerDir: "elsewhere" },
        ],
    };
    install();
    LS._layersContent = document.createElement("div");
    vi.spyOn(LS, "createLayerRow").mockResolvedValue(undefined);
    vi.spyOn(LS, "createBasemapRow").mockResolvedValue(undefined);
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe("populate — ce dont la table est faite", () => {
    test("seuls les fonds déclarés hors ligne ont une ligne", async () => {
        await LS.populate();
        expect(basemapRows().map((b) => b.id)).toEqual(["kept"]);
        expect(LS._basemaps.map((b) => b.id)).toEqual(["kept"]);
    });

    test("chaque ligne reçoit SON interrupteur : profil pour une couche, tuiles pour un fond", async () => {
        cfg["modules.offline.cache.enableProfileCache"] = true;
        cfg["modules.offline.cache.enableTileCache"] = false;
        await LS.populate();
        expect(vi.mocked(LS.createLayerRow).mock.calls[0]?.[3]).toBe(true);
        expect(vi.mocked(LS.createBasemapRow).mock.calls[0]?.[3]).toBe(false);
    });

    test("🔴 sans réglage de cache au profil, les deux interrupteurs sont ouverts, comme le cache", async () => {
        delete cfg["modules.offline.cache.enableProfileCache"];
        delete cfg["modules.offline.cache.enableTileCache"];
        await LS.populate();
        expect(vi.mocked(LS.createLayerRow).mock.calls[0]?.[3]).toBe(true);
        expect(vi.mocked(LS.createBasemapRow).mock.calls[0]?.[3]).toBe(true);
    });

    test("🛑 un second remplissage prend la main : une seule table, entière avant d'être dite pleine", async () => {
        profileBody = { layers: [{ id: "a" }, { id: "b" }, { id: "c" }] };
        let onFirstRow = (): void => {};
        const firstRow = new Promise<void>((resolve) => (onFirstRow = resolve));
        vi.mocked(LS.createLayerRow).mockImplementation(async (tbody, layer) => {
            await new Promise((r) => setTimeout(r, 5));
            const row = document.createElement("tr");
            row.id = String(layer.id);
            tbody.appendChild(row);
            onFirstRow();
        });
        const fill = LS.beginFill();
        const rowsWhenFilled = fill.done.then(
            (filled) => filled && LS._layersContent?.querySelectorAll("tr[id]").length
        );
        const first = LS.populate();
        // The profile finishes loading while the first rows are drawn.
        await firstRow;
        const second = LS.populate();
        await Promise.all([first, second]);

        expect(await rowsWhenFilled).toBe(3);
        expect(LS._layers.map((l) => l.id)).toEqual(["a", "b", "c"]);
        expect(LS._layersContent?.querySelectorAll("table")).toHaveLength(1);
        expect(LS._fill).toBeNull();
    });

    test("un répertoire de couche déjà connu n'est pas recalculé", async () => {
        await LS.populate();
        expect(layerRows().map((l) => l.layerDir)).toEqual(["elsewhere"]);
    });

    test("un profile.json qui n'est pas un objet ne construit rien, sans message d'erreur de chargement", async () => {
        profileBody = "pas un objet";
        await LS.populate();
        expect(layerRows()).toEqual([]);
        expect(basemapRows()).toEqual([]);
        expect(LS._layersContent?.childElementCount).toBe(0);
    });
});
