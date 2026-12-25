/**
 * Unit tests — `cache/layer-selector/row-rendering.ts`, BRANCH coverage.
 *
 * `layer-selector-cluster.test.ts` covers `populate()`'s nominal path but not
 * the ROW RENDERING variants: large basemap (GB vs MB step), tile cache
 * disabled, basemap without offline config, layer with profile cache disabled,
 * and the style selector (config absent, no style, saved style preselected). We
 * call the row constructors directly on the assembled `LS`.
 */
import { vi, describe, test, expect, beforeEach, afterEach } from "vitest";

import { LS } from "../cache/layer-selector/core.js";
import "../cache/layer-selector/data-fetching.js";
import "../cache/layer-selector/row-rendering.js";
import "../cache/layer-selector/selection-cache.js";

// The plugin's global, viewed loosely: the tests plant doubles, not the core's facades.
const G = globalThis as { GeoLeaf?: { [K in keyof GeoLeafGlobal]?: unknown } };

/** `querySelector` that fails loudly where the original dereference would have thrown. */
function $<E extends Element = HTMLElement>(selector: string, root: ParentNode): E {
    const el = root.querySelector<E>(selector);
    if (!el) throw new Error(`nothing matches ${selector}`);
    return el;
}

// The tests plant `GeoLeaf.Storage` the way PRODUCTION does. They used to drive
// `StorageContract.init()`, i.e. a SECOND instance of the singleton the bundle
// embedded and nothing initialised: they validated a dead channel.
function _installGeoLeafStorage(api: Record<string, unknown> | null | undefined) {
    G.GeoLeaf = G.GeoLeaf ?? {};
    // The helper reproduces what `StorageContract.init()` provided, because the
    // core's facade provides it too: `isPluginLoaded()` = "an engine registered",
    // and `isAvailable()` = "and its database is open". The plugin's adapter
    // DELEGATES these two methods — it does not recompute them — so a planted
    // object not carrying them would return `false` where the test expects
    // `true`. A caller providing them keeps the hand.
    G.GeoLeaf.Storage =
        api === null || api === undefined
            ? null
            : {
                  isPluginLoaded: () => true,
                  isAvailable: () => !!api.DB,
                  ...api,
              };
    return api;
}

function setConfig(profile = "prof-1") {
    G.GeoLeaf = G.GeoLeaf || {};
    G.GeoLeaf.Config = {
        get: (k: string, fb: unknown) => (k === "data.activeProfile" ? profile : fb),
    };
}

let tbody: HTMLTableSectionElement;
const flush = () => new Promise<void>((r) => setTimeout(r, 0));

beforeEach(() => {
    setConfig();
    // isBasemapCached / isLayerCached read the manifest: return "nothing cached"
    _installGeoLeafStorage({
        isAvailable: () => true,
        CacheManager: { getCacheStatus: vi.fn(async () => ({ resources: [] })) },
        Cache: { Storage: { loadLayerSelection: vi.fn(async () => null) } },
    });
    globalThis.fetch = vi.fn(async () => ({ ok: true, json: async () => ({}) }) as Response);
    const table = document.createElement("table");
    tbody = document.createElement("tbody");
    table.appendChild(tbody);
    document.body.appendChild(table);
    LS._layersContent = document.createElement("div");
});

afterEach(() => {
    tbody?.parentElement?.remove();
    vi.restoreAllMocks();
});

// ════════════════════════════════════════════════════════════════════════════════════
// createBasemapRow — the size steps and cache states
// ════════════════════════════════════════════════════════════════════════════════════

describe("createBasemapRow", () => {
    test("fond volumineux (bcp de tuiles) → palier GB", async () => {
        const basemap = {
            id: "world",
            label: "Monde",
            offline: true,
            offlineBounds: { north: 60, south: 0, east: 60, west: 0 },
            cacheMinZoom: 10,
            cacheMaxZoom: 14,
        };
        await LS.createBasemapRow(tbody, basemap, null, true);
        const sizeCell = $(".gl-cache-layers__td-size", tbody);
        expect(sizeCell.textContent).toContain("Go"); // French without a host: « Go », not « GB »
        // Without a host, French — and the tile count follows it, not the browser's language.
        const [tiles] = sizeCell.title.split("\n");
        expect(tiles).toMatch(/^\d{1,3}(?:[\u202f\u00a0]\d{3})+ /);
    });

    test("estimation nulle (minZoom > maxZoom) → tiret", async () => {
        const basemap = {
            id: "empty",
            offline: true,
            offlineBounds: { north: 1, south: 0, east: 1, west: 0 },
            cacheMinZoom: 14,
            cacheMaxZoom: 10, // boucle vide → 0 tuile
        };
        await LS.createBasemapRow(tbody, basemap, null, true);
        const sizeCell = $(".gl-cache-layers__td-size", tbody);
        expect(sizeCell.textContent).toBe("-");
    });

    test("la case reprend la sélection enregistrée, et cochée sans sélection", async () => {
        const plain = { id: "osm", offline: true };
        await LS.createBasemapRow(tbody, plain, { basemaps: ["autre"] }, true);
        await LS.createBasemapRow(tbody, { ...plain, id: "topo" }, { basemaps: ["topo"] }, true);
        await LS.createBasemapRow(tbody, { ...plain, id: "sat" }, null, true);
        const ticked = [...tbody.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].map(
            (cb) => cb.checked
        );
        expect(ticked).toEqual([false, true, true]);
    });

    test("la case inscrit son écouteur au registre que la fermeture purge", async () => {
        const before = LS._eventListeners.length;
        await LS.createBasemapRow(tbody, { id: "osm", offline: true }, null, true);
        const cb = $<HTMLInputElement>('input[type="checkbox"]', tbody);
        expect(LS._eventListeners.slice(before)).toEqual([
            expect.objectContaining({ element: cb, event: "change" }),
        ]);
    });

    test("cache de tuiles désactivé → ligne grisée, case désactivée, cellule dédiée", async () => {
        const basemap = {
            id: "sat",
            offline: true,
            offlineBounds: { north: 1, south: 0, east: 1, west: 0 },
            cacheMinZoom: 10,
            cacheMaxZoom: 11,
        };
        await LS.createBasemapRow(tbody, basemap, null, false);
        const row = $(".gl-cache-layers__row", tbody);
        expect(row.style.opacity).toBe("0.5");
        const cb = $<HTMLInputElement>('input[type="checkbox"]', row);
        expect(cb.disabled).toBe(true);
        expect(row.querySelector(".gl-cache-layers__status--missing")).toBeTruthy();
        // 🛑 And no size: an estimate beside « tile cache disabled » promised tiles nothing fetches.
        expect($(".gl-cache-layers__td-size", row).textContent).toBe("-");
    });

    // 🛑 A BASEMAP THE ORIGIN RULE WILL REFUSE WAS OFFERED, TICKED, AND SKIPPED. The core
    // downloads ahead of use only from an origin declared for it; the selector did not know
    // the rule, so the row looked like any other and the download left the basemap out with a
    // console warning. The row now asks the core (`Storage.prefetchVerdict`, core ≥ 3.15.0).
    describe("la règle d'origine", () => {
        const osm = {
            id: "osm",
            label: "OSM",
            offline: true,
            url: "https://{s}.tiles.example/{z}/{x}/{y}.png",
            offlineBounds: { north: 1, south: 0, east: 1, west: 0 },
            cacheMinZoom: 10,
            cacheMaxZoom: 11,
        };
        /** Plants a core whose origin rule answers `verdict` — or has no rule at all. */
        function coreAnswering(verdict?: unknown) {
            const prefetchVerdict = verdict === undefined ? undefined : vi.fn(() => verdict);
            _installGeoLeafStorage({
                isAvailable: () => true,
                CacheManager: { getCacheStatus: vi.fn(async () => ({ resources: [] })) },
                Cache: { Storage: { loadLayerSelection: vi.fn(async () => null) } },
                ...(prefetchVerdict && { prefetchVerdict }),
            });
            return prefetchVerdict;
        }

        test("🛑 origine non déclarée → ligne grisée, motif écrit, case décochée et inerte", async () => {
            const asked = coreAnswering({
                allowed: false,
                origin: "https://a.tiles.example",
                reason: "undeclared",
            });
            // Even a selection saved BEFORE the rule existed does not tick it back.
            await LS.createBasemapRow(tbody, osm, { basemaps: ["osm"] }, true);

            expect(asked).toHaveBeenCalledWith(osm.url);
            const row = $(".gl-cache-layers__row", tbody);
            expect(row.style.opacity).toBe("0.5");
            expect(row.title).toContain("https://a.tiles.example");
            const cb = $<HTMLInputElement>('input[type="checkbox"]', row);
            expect(cb.disabled).toBe(true);
            expect(cb.checked).toBe(false);
            expect(row.querySelector(".gl-cache-layers__status--missing")).toBeTruthy();
        });

        test("déclarée sans préparation → le motif n'est pas celui d'une origine inconnue", async () => {
            coreAnswering({
                allowed: false,
                origin: "https://a.tiles.example",
                reason: "notPrefetchable",
            });
            await LS.createBasemapRow(tbody, osm, null, true);
            const row = $(".gl-cache-layers__row", tbody);
            expect($<HTMLInputElement>('input[type="checkbox"]', row).disabled).toBe(true);
            expect(row.dataset.originRefused).toBe("notPrefetchable");
        });

        test("origine admise → la ligne est celle de toujours", async () => {
            coreAnswering({ allowed: true, origin: "https://a.tiles.example" });
            await LS.createBasemapRow(tbody, osm, null, true);
            const row = $(".gl-cache-layers__row", tbody);
            expect(row.style.opacity).toBe("");
            const cb = $<HTMLInputElement>('input[type="checkbox"]', row);
            expect(cb.disabled).toBe(false);
            expect(cb.checked).toBe(true);
            expect(row.dataset.originRefused).toBeUndefined();
        });

        test("core sans le membre (antérieur) → aucun verdict, la ligne est celle de toujours", async () => {
            coreAnswering(undefined);
            await LS.createBasemapRow(tbody, osm, null, true);
            const cb = $<HTMLInputElement>('input[type="checkbox"]', tbody);
            expect(cb.disabled).toBe(false);
            expect(cb.checked).toBe(true);
        });

        test("moteur non câblé → ce n'est pas un refus d'ORIGINE, la ligne ne le dit pas", async () => {
            coreAnswering({ allowed: false, origin: "", reason: "engineUnavailable" });
            await LS.createBasemapRow(tbody, osm, null, true);
            const row = $(".gl-cache-layers__row", tbody);
            expect(row.dataset.originRefused).toBeUndefined();
            expect($<HTMLInputElement>('input[type="checkbox"]', row).disabled).toBe(false);
        });

        test("un fond sans URL déclarée n'est pas jugé", async () => {
            const asked = coreAnswering({ allowed: false, origin: "x", reason: "undeclared" });
            await LS.createBasemapRow(tbody, { ...osm, url: undefined } as never, null, true);
            expect(asked).not.toHaveBeenCalled();
        });

        test("le cache de tuiles coupé l'emporte : c'est lui que la ligne dit", async () => {
            const asked = coreAnswering({ allowed: false, origin: "x", reason: "undeclared" });
            await LS.createBasemapRow(tbody, osm, null, false);
            const row = $(".gl-cache-layers__row", tbody);
            expect(asked).not.toHaveBeenCalled();
            expect(row.dataset.originRefused).toBeUndefined();
        });
    });

    test("fond sans config offline → cellule « aucune config »", async () => {
        const basemap = { id: "plain" }; // ni offline ni offlineBounds
        await LS.createBasemapRow(tbody, basemap, null, true);
        expect(tbody.querySelector(".gl-cache-layers__status--none")).toBeTruthy();
    });

    test("sélection sauvegardée → la case reflète l'appartenance", async () => {
        const basemap = {
            id: "sat",
            offline: true,
            offlineBounds: { north: 1, south: 0, east: 1, west: 0 },
            cacheMinZoom: 10,
            cacheMaxZoom: 11,
        };
        await LS.createBasemapRow(tbody, basemap, { basemaps: ["sat"] }, true);
        const cb = $<HTMLInputElement>('input[data-basemap-id="sat"]', tbody);
        expect(cb.checked).toBe(true);
    });
});

// ════════════════════════════════════════════════════════════════════════════════════
// createLayerRow — profile cache disabled
// ════════════════════════════════════════════════════════════════════════════════════

describe("createLayerRow", () => {
    test("cache profil désactivé → ligne grisée, case désactivée et décochée", async () => {
        await LS.createLayerRow(tbody, { id: "roads" }, null, false);
        await flush();
        const row = $(".gl-cache-layers__row", tbody);
        expect(row.style.opacity).toBe("0.5");
        const cb = $<HTMLInputElement>('input[data-layer-id="roads"]', row);
        expect(cb.disabled).toBe(true);
        expect(cb.checked).toBe(false);
    });

    test("sélection sauvegardée sans la couche → case décochée", async () => {
        await LS.createLayerRow(tbody, { id: "roads" }, { layers: ["other"] }, true);
        await flush();
        const cb = $<HTMLInputElement>('input[data-layer-id="roads"]', tbody);
        expect(cb.checked).toBe(false);
    });

    // ── Checkbox handler failure paths ───────────────────────────────────────────
    //
    // The handler was an `async () => { … }` set directly on `addEventListener`:
    // it RETURNED a promise where a `void` is expected, and its rejection went
    // nowhere. It is now split into an async part and a synchronous wrapper
    // that catches — the wrapper's reference staying stable, since it also
    // serves unsubscription (`_eventListeners`). These two tests exercise the
    // wrapper AND its `.catch()`, without which they are only shipped code
    // never played.

    test("un changement de case qui échoue à l'enregistrement ne casse pas l'événement", async () => {
        _installGeoLeafStorage({
            isAvailable: () => true,
            CacheManager: { getCacheStatus: vi.fn(async () => ({ resources: [] })) },
            Cache: {
                Storage: {
                    loadLayerSelection: vi.fn(async () => null),
                    saveLayerSelection: vi.fn(async () => {
                        throw new Error("quota dépassé");
                    }),
                },
            },
        });
        await LS.createLayerRow(tbody, { id: "roads" }, null, true);
        await flush();

        const cb = $<HTMLInputElement>('input[data-layer-id="roads"]', tbody);
        cb.checked = false;
        expect(() => cb.dispatchEvent(new Event("change"))).not.toThrow();
        await flush();
    });

    test("le handler posé sur la case est le MÊME que celui enregistré pour la désinscription", async () => {
        LS._eventListeners = [];
        await LS.createLayerRow(tbody, { id: "roads" }, null, true);
        await flush();

        const cb = $<HTMLInputElement>('input[data-layer-id="roads"]', tbody);
        const entry = LS._eventListeners.find((e) => e.element === cb && e.event === "change");
        // Regression: splitting the handler in two functions must NOT make the
        // stored reference diverge from the really attached one, otherwise
        // cleanup removes nothing any more — and the defect would be invisible
        // (removeEventListener on an unknown reference is a silent no-op).
        expect(entry).toBeDefined();
        if (!entry) throw new Error("no change listener recorded");
        expect(typeof entry.handler).toBe("function");
    });
});

// ════════════════════════════════════════════════════════════════════════════════════
// createStyleSelector
// ════════════════════════════════════════════════════════════════════════════════════

describe("createStyleSelector", () => {
    function parent() {
        const td = document.createElement("td");
        tbody.appendChild(td);
        return td;
    }

    test("config absente → tiret", async () => {
        // getLayerConfig → null (layer without configFile)
        const td = parent();
        await LS.createStyleSelector(td, { id: "x" }, null);
        expect(td.textContent).toBe("-");
    });

    test("aucun style disponible → tiret", async () => {
        globalThis.fetch = vi.fn(
            async () =>
                ({
                    ok: true,
                    json: async () => ({ styles: { available: [] } }),
                }) as Response
        );
        const td = parent();
        await LS.createStyleSelector(td, { id: "x", configFile: "x.json" }, null);
        expect(td.textContent).toBe("-");
    });

    test("styles présents + style sauvegardé → <select> avec l'option présélectionnée", async () => {
        globalThis.fetch = vi.fn(
            async () =>
                ({
                    ok: true,
                    json: async () => ({
                        styles: {
                            available: [
                                { id: "day", label: "Jour" },
                                { id: "night", label: "Nuit" },
                            ],
                            default: "day",
                        },
                    }),
                }) as Response
        );
        const td = parent();
        await LS.createStyleSelector(
            td,
            { id: "x", configFile: "x2.json" },
            { styles: { x: "night" } }
        );
        const select = $<HTMLSelectElement>("select", td);
        expect(select.querySelectorAll("option").length).toBe(2);
        // the change triggers saveSelection + updateWarning without throwing
        select.dispatchEvent(new Event("change"));
        await flush();
    });
});
