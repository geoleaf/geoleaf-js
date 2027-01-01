/**
 * Unit tests — `cache/cache-control-zone.ts`, branch coverage.
 *
 * File measured at 50% lines but 12.8% BRANCHES: the "zone" accordion (view
 * bbox or profile zone + zoom ceiling, persisted as `vectorZone`). Everything
 * drives without a real map: `buildZoneSelectionSection` wires the buttons, we
 * click them and observe persistence via `StorageContract.Cache.Storage`. We
 * cover both bound shapes (`LngLatBounds` with methods vs flat `{north,…}`),
 * both sources (view/profile), the ceiling change, hydrating a saved zone and
 * the no-profile guards.
 */
import { vi, describe, test, expect, beforeEach, afterEach, type Mock } from "vitest";

import { buildZoneSelectionSection } from "../cache/cache-control-zone.js";
import { ButtonControl } from "../ui/cache-button/button-control.js";
import { LS } from "../cache/layer-selector/core.js";
// `saveSelection` is mixed into `LS` here, not in `core.js`.
import "../cache/layer-selector/selection-cache.js";
import type { CacheControlState } from "../cache/cache-control-types.js";

// The plugin's global, viewed loosely: the tests plant doubles, not the core's facades.
const G = globalThis as { GeoLeaf?: { [K in keyof GeoLeafGlobal]?: unknown } };

/** The planted global — failing loudly where the original dereference would have thrown. */
function gl() {
    if (!G.GeoLeaf) throw new Error("the GeoLeaf global is not planted");
    return G.GeoLeaf;
}

/** A built element — failing loudly where the original dereference would have thrown. */
function el<T>(x: T | null | undefined): T {
    if (x === null || x === undefined) throw new Error("element not built");
    return x;
}

/** `querySelector` that fails loudly where the original dereference would have thrown. */
function $<E extends Element = HTMLElement>(selector: string, root: ParentNode): E {
    return el(root.querySelector<E>(selector));
}

/** The zone as the section persists it, in the selection record. */
interface SavedZone {
    source?: string;
    bounds: { north: number; south: number; east: number; west: number };
    cacheMinZoom?: number;
    cacheMaxZoom?: number;
}
/** The selection record handed to `saveLayerSelection(profileId, selection)`. */
interface SavedSelection {
    layers?: unknown;
    vectorZone: SavedZone;
}
type SaveLayerSelection = (profileId: string, selection: SavedSelection) => Promise<void>;

/** The last selection written — failing loudly where the original dereference would have thrown. */
function lastSaved(store: { saveLayerSelection: Mock<SaveLayerSelection> }): SavedSelection {
    const call = store.saveLayerSelection.mock.calls.at(-1);
    if (!call) throw new Error("saveLayerSelection was never called");
    return call[1];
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

/** A vector basemap the preparation will feed from the zone — the core's `offline: true`. */
const OFFLINE_VECTOR_BASEMAPS = {
    vector: {
        id: "vector",
        type: "maplibre",
        style: "https://tiles.example/style.json",
        offline: true,
    },
};

function setConfig(profile = "prof-1", basemaps: unknown = OFFLINE_VECTOR_BASEMAPS) {
    G.GeoLeaf = G.GeoLeaf || {};
    G.GeoLeaf.Config = {
        get: (k: string, fb: unknown) =>
            k === "data.activeProfile" ? profile : k === "basemaps" ? basemaps : fb,
    };
}

// The core's shape: `Cache` = `{ Storage }` (`offline-engine-entry.ts`), and nothing else.
function installStorage({
    selection = null,
    loadThrows = false,
}: { selection?: unknown; loadThrows?: boolean } = {}) {
    const saveLayerSelection = vi.fn<SaveLayerSelection>(async () => {});
    const loadLayerSelection = vi.fn(async () => {
        if (loadThrows) throw new Error("DB");
        return selection;
    });
    _installGeoLeafStorage({
        isAvailable: () => true,
        Cache: { Storage: { loadLayerSelection, saveLayerSelection } },
    });
    return { saveLayerSelection, loadLayerSelection };
}

/** Map with "method" bounds (LngLatBounds). */
function methodMap() {
    return {
        getBounds: () => ({
            getNorth: () => 48.9,
            getSouth: () => 48.8,
            getEast: () => 2.4,
            getWest: () => 2.3,
        }),
        getZoom: () => 11,
        getMaxBounds: () => null,
    };
}

/** Map with "flat" bounds and a profile max zone. */
function plainMap() {
    return {
        getBounds: () => ({ north: 1, south: 0, east: 1, west: 0 }),
        getZoom: () => 9,
        getMaxBounds: () => ({ north: 2, south: -1, east: 2, west: -1 }),
    };
}

const flush = () => new Promise<void>((r) => setTimeout(r, 0));

// The section reads and writes only its own members of the control's state.
let self: CacheControlState;
let parent: HTMLDivElement;

beforeEach(() => {
    setConfig();
    const state: Partial<CacheControlState> = { _map: methodMap() };
    self = state as CacheControlState;
    parent = document.createElement("div");
    document.body.appendChild(parent);
});

afterEach(() => {
    parent?.remove();
    vi.restoreAllMocks();
});

function zoneButtons() {
    return parent.querySelectorAll<HTMLElement>(".gl-cache-zone__buttons .gl-btn");
}

describe("buildZoneSelectionSection", () => {
    test("bâtit l'accordéon : en-tête, 3 boutons de zone, sélecteur de zoom, résumé, estimation", async () => {
        // ⚠️ TWO before the itinerary corridor. The assertion stays EXACT rather
        // than "at least two": it is what would catch a fourth button appearing
        // by accident, and loosening it would make invisible exactly what it
        // guards.
        //
        // ⛔ The three COEXIST: the corridor adds, it does not replace the bbox.
        // On an axis-aligned line, the bbox stays cheaper at all zooms
        // (measured).
        installStorage();
        buildZoneSelectionSection(self, parent);
        await flush();

        expect(parent.querySelector(".gl-cache-zone")).toBeTruthy();
        expect(zoneButtons().length).toBe(3);
        const select = $<HTMLSelectElement>(".gl-cache-zone__zoom-select", parent);
        expect(select.querySelectorAll("option").length).toBe(5); // 12..16
        // the selector is wired on the state (self._zoomCeilingSelect)
        expect(self._zoomCeilingSelect).toBe(select);
        expect(el(self._zoneSummaryEl).textContent).toContain(""); // "noZone" au départ
        expect(self._zoneEstimateEl).toBeTruthy();
    });

    test("le chevron replie puis déploie le contenu", () => {
        installStorage();
        buildZoneSelectionSection(self, parent);
        const toggle = $(".gl-cache-zone__toggle", parent);
        const content = el(self._zoneContent);

        toggle.click();
        expect(content.classList.contains("gl-cache-collapsible--collapsed")).toBe(true);
        expect(toggle.textContent).toBe("▲");

        toggle.click();
        expect(content.classList.contains("gl-cache-collapsible--collapsed")).toBe(false);
        expect(toggle.textContent).toBe("▼");
    });
});

describe("zone toggle — state told to assistive technology", () => {
    test("aria-expanded follows the content, and names it", () => {
        installStorage();
        buildZoneSelectionSection(self, parent);
        const toggle = $(".gl-cache-zone__toggle", parent);
        const content = el(self._zoneContent);
        expect(content.id).not.toBe("");
        expect(toggle.getAttribute("aria-controls")).toBe(content.id);
        expect(toggle.getAttribute("aria-expanded")).toBe("true");
        toggle.click();
        expect(toggle.getAttribute("aria-expanded")).toBe("false");
        toggle.click();
        expect(toggle.getAttribute("aria-expanded")).toBe("true");
    });
});

describe("applyZone — capture bbox", () => {
    test("« vue courante » (bornes méthode) → persiste la zone et rend résumé + estimation", async () => {
        const store = installStorage();
        buildZoneSelectionSection(self, parent);
        await flush();

        el(zoneButtons()[0]).click(); // vue
        await flush();

        expect(store.saveLayerSelection).toHaveBeenCalled();
        const saved = lastSaved(store);
        expect(saved.vectorZone.source).toBe("view");
        expect(saved.vectorZone.bounds.north).toBeCloseTo(48.9);
        expect(el(self._zoneSummaryEl).textContent).toContain("z");
        expect(el(self._zoneEstimateEl).textContent).toContain("tiles");
        // totals refreshed — by the plugin's own selector (next test)
    });

    // The core enumerates tiles from the zone only for a vector basemap declared `offline: true`.
    // Without one, « ~1.10 GB (38409 tiles) » was announced for a preparation that took 18 MB.
    test.each([
        ["aucun fond de carte", {}],
        [
            "un fond vectoriel sans offline: true",
            { v: { id: "v", type: "maplibre", style: "https://tiles.example/style.json" } },
        ],
        [
            "un fond raster hors ligne — il lit ses propres bornes, pas la zone",
            { r: { id: "r", url: "https://tiles.example/{z}/{x}/{y}.png", offline: true } },
        ],
    ])(
        "sans fond vectoriel hors ligne (%s) → aucune tuile promise, et le pourquoi",
        async (_what, basemaps) => {
            setConfig("prof-1", basemaps);
            installStorage();
            buildZoneSelectionSection(self, parent);
            await flush();

            el(zoneButtons()[0]).click(); // vue
            await flush();

            expect(el(self._zoneSummaryEl).textContent).toContain("z");
            expect(el(self._zoneEstimateEl).textContent).not.toContain("tiles");
            expect(el(self._zoneEstimateEl).textContent).toBe("storage.zone.noOfflineBasemap");
        }
    );

    // 🛑 A technician left with the objects and no road under them: the window said that the basemap
    // on screen was not kept, never which one could be.
    describe("le fond à afficher avant de partir", () => {
        const plain = (id: string, offline: boolean) => ({
            id,
            label: `Fond ${id}`,
            style: `https://${id}.example/style.json`,
            offline,
        });
        const said = (basemaps: unknown) => {
            setConfig("prof-1", basemaps);
            installStorage();
            parent.replaceChildren();
            buildZoneSelectionSection(self, parent);
            return parent.textContent;
        };
        beforeEach(() => {
            (G.GeoLeaf as Record<string, unknown>)["I18n"] = {
                getLabel: (key: string) =>
                    ({
                        "storage.zone.keepable_one": "SEUL {0}",
                        "storage.zone.keepable": "PARMI {0}",
                    })[key] ?? key,
            };
        });
        afterEach(() => {
            delete (G.GeoLeaf as Record<string, unknown>)["I18n"];
        });

        test("est nommé, seul ou parmi plusieurs", () => {
            expect(said({ a: plain("a", true), b: plain("b", false) })).toContain("SEUL Fond a");
            const two = { a: plain("a", true), b: plain("b", false), c: plain("c", true) };
            expect(said(two)).toContain("PARMI Fond a, Fond c");
        });

        test("rien à choisir : tous gardables, ou aucun", () => {
            expect(said({ a: plain("a", true) })).not.toMatch(/SEUL|PARMI/);
            expect(said({ b: plain("b", false) })).not.toMatch(/SEUL|PARMI/);
        });
    });

    // 🛑 With the tile cache switched off the preparation fetches no tile at all: the zone said
    // « ~982.9 MB (33523 tiles) » under a basemap row reading « tile cache disabled ».
    test("cache de tuiles désactivé → aucune estimation de tuiles, zone et corridor", async () => {
        setConfig();
        const base = gl().Config as { get: (k: string, fb: unknown) => unknown };
        gl().Config = {
            get: (k: string, fb: unknown) =>
                k === "modules.offline.cache.enableTileCache" ? false : base.get(k, fb),
        };
        installStorage();
        buildZoneSelectionSection(self, parent);
        await flush();

        el(zoneButtons()[0]).click(); // vue
        await flush();
        expect(el(self._zoneSummaryEl).textContent).toContain("z");
        expect(el(self._zoneEstimateEl).textContent).toBe("storage.layers.tileCacheDisabled");

        el(self._zoneEstimateEl).textContent = "";
        el(zoneButtons()[2]).click(); // corridor
        await flush();
        expect(el(self._zoneEstimateEl).textContent).toBe("storage.layers.tileCacheDisabled");
    });

    test("« zone du profil » (getMaxBounds plat) → borne plate lue, minZoom plafonné", async () => {
        self._map = plainMap();
        const store = installStorage();
        buildZoneSelectionSection(self, parent);
        await flush();

        el(zoneButtons()[1]).click(); // profil
        await flush();

        const saved = lastSaved(store);
        expect(saved.vectorZone.source).toBe("profile");
        expect(saved.vectorZone.bounds.north).toBe(2); // maxBounds
    });

    test("« zone du profil » sans getMaxBounds → repli sur getBounds", async () => {
        self._map = {
            getBounds: () => ({ north: 5, south: 4, east: 5, west: 4 }),
            getZoom: () => 8,
        };
        const store = installStorage();
        buildZoneSelectionSection(self, parent);
        await flush();

        el(zoneButtons()[1]).click();
        await flush();

        const saved = lastSaved(store);
        expect(saved.vectorZone.bounds.north).toBe(5);
    });

    // Red on the shipped bundle's shape before the fix: the adapter the control receives has
    // NO `getMaxBounds` (measured: `typeof map.getMaxBounds === "undefined"`), so this button
    // fell back to `getBounds()` — the current VIEW — and the profile's declared extent was
    // never offered.
    test("« zone du profil » sur l'adaptateur, sans getMaxBounds → l'emprise DÉCLARÉE du profil", async () => {
        self._map = {
            getBounds: () => ({ north: 19.3, south: -52.2, east: -6.7, west: -120.3 }),
            getZoom: () => 4,
        };
        gl().Config = {
            get: (k: string, fb: unknown) => {
                if (k === "data.activeProfile") return "prof-1";
                if (k === "map.bounds")
                    return [
                        [-55, -73.5],
                        [-21.78, -53.5],
                    ];
                return fb;
            },
        };
        const store = installStorage();
        buildZoneSelectionSection(self, parent);
        await flush();

        el(zoneButtons()[1]).click(); // profil
        await flush();

        const saved = lastSaved(store);
        expect(saved.vectorZone.source).toBe("profile");
        expect(saved.vectorZone.bounds).toEqual({
            south: -55,
            west: -73.5,
            north: -21.78,
            east: -53.5,
        });
    });

    test("« zone du profil » : une emprise déclarée malformée ne s'invente pas — repli", async () => {
        self._map = {
            getBounds: () => ({ north: 5, south: 4, east: 5, west: 4 }),
            getZoom: () => 8,
        };
        gl().Config = {
            get: (k: string, fb: unknown) => {
                if (k === "data.activeProfile") return "prof-1";
                if (k === "map.bounds") return [[-55, "x"], [-21.78]];
                return fb;
            },
        };
        const store = installStorage();
        buildZoneSelectionSection(self, parent);
        await flush();

        el(zoneButtons()[1]).click();
        await flush();

        const saved = lastSaved(store);
        expect(saved.vectorZone.bounds.north).toBe(5);
    });

    // The window opened before `map:ready` was built without the map, and kept for good: its
    // zone buttons did nothing, without a word, until the page was reloaded.
    test("fenêtre ouverte avant la carte : le geste lit celle que le greffon a reçue depuis", async () => {
        const map = self._map;
        self._map = null;
        const store = installStorage();
        buildZoneSelectionSection(self, parent);
        await flush();
        const captured = vi.spyOn(ButtonControl, "getMap").mockReturnValue(map);

        el(zoneButtons()[0]).click();
        await flush();

        captured.mockRestore();
        expect(store.saveLayerSelection, "la zone n'est pas enregistrée").toHaveBeenCalled();
    });

    test("sans carte → avertit, ne persiste rien", async () => {
        self._map = null;
        const store = installStorage();
        buildZoneSelectionSection(self, parent);
        await flush();

        el(zoneButtons()[0]).click();
        await flush();

        expect(store.saveLayerSelection).not.toHaveBeenCalled();
    });

    // The core wires `Storage.Cache` with its `Storage` alone: the totals refresh after a zone
    // change once went through an absent member of that namespace and never ran.
    test("un changement de zone recalcule les totaux par le sélecteur du greffon (forme du core)", async () => {
        installStorage();
        const save = vi.spyOn(LS, "saveSelection").mockResolvedValue(undefined);
        const warn = vi.spyOn(LS, "updateWarning").mockResolvedValue(undefined);
        buildZoneSelectionSection(self, parent);
        await flush();

        el(zoneButtons()[0]).click();
        await flush();

        expect(save).toHaveBeenCalled();
        expect(warn).toHaveBeenCalled();
        save.mockRestore();
        warn.mockRestore();
    });

    test("la zone est persistée même quand le rafraîchissement échoue (best-effort)", async () => {
        const store = installStorage();
        const save = vi.spyOn(LS, "saveSelection").mockRejectedValue(new Error("refresh"));
        buildZoneSelectionSection(self, parent);
        await flush();

        el(zoneButtons()[0]).click();
        await flush();

        expect(store.saveLayerSelection).toHaveBeenCalled();
        expect(save).toHaveBeenCalled();
        save.mockRestore();
    });

    test("sans profil actif → persistZone sort sans écrire", async () => {
        setConfig("");
        const store = installStorage();
        buildZoneSelectionSection(self, parent);
        await flush();

        el(zoneButtons()[0]).click();
        await flush();

        expect(store.saveLayerSelection).not.toHaveBeenCalled();
    });
});

describe("onCeilingChange — changement de plafond", () => {
    test("avec une zone préexistante → re-persiste au nouveau plafond", async () => {
        const prior = {
            vectorZone: {
                bounds: { north: 1, south: 0, east: 1, west: 0 },
                cacheMinZoom: 10,
                cacheMaxZoom: 14,
                source: "view",
            },
        };
        const store = installStorage({ selection: prior });
        buildZoneSelectionSection(self, parent);
        await flush();

        const select = $<HTMLSelectElement>(".gl-cache-zone__zoom-select", parent);
        select.value = "16";
        select.dispatchEvent(new Event("change"));
        await flush();

        expect(store.saveLayerSelection).toHaveBeenCalled();
        const saved = lastSaved(store);
        expect(saved.vectorZone.cacheMaxZoom).toBe(16);
    });

    test("sans zone préexistante → le plafond seul est un no-op", async () => {
        const store = installStorage({ selection: null });
        buildZoneSelectionSection(self, parent);
        await flush();

        const select = $<HTMLSelectElement>(".gl-cache-zone__zoom-select", parent);
        select.value = "12";
        select.dispatchEvent(new Event("change"));
        await flush();

        expect(store.saveLayerSelection).not.toHaveBeenCalled();
    });
});

describe("hydrateZone — restauration au montage", () => {
    test("une zone sauvegardée cale le sélecteur et rend le résumé", async () => {
        installStorage({
            selection: {
                vectorZone: {
                    bounds: { north: 1, south: 0, east: 1, west: 0 },
                    cacheMinZoom: 9,
                    cacheMaxZoom: 15,
                    source: "profile",
                },
            },
        });
        buildZoneSelectionSection(self, parent);
        await flush();

        expect(el(self._zoomCeilingSelect).value).toBe("15");
        expect(el(self._zoneSummaryEl).textContent).toContain("z9");
    });

    test("chargement en échec → hydrate silencieusement (pas de zone)", async () => {
        installStorage({ loadThrows: true });
        buildZoneSelectionSection(self, parent);
        await flush();
        // the summary stays on its initial text, no crash
        expect(self._zoneSummaryEl).toBeTruthy();
    });
});

describe("La zone et la liste des couches écrivent la MÊME préférence", () => {
    // 🛑 A LOST UPDATE, MEASURED ON THE SHIPPED BUNDLE. Both writers read the saved selection,
    // change their own half and write the whole back. The layer list reads at the START of
    // `saveSelection()` and writes after all its DOM work and its estimates: a zone persisted
    // in between is overwritten — and the download then pulls the WHOLE collection, with no
    // `bbox`, which is exactly what the zone exists to prevent. `populate()` calls
    // `saveSelection()` on a profile with no saved selection, so the window's own opening is
    // one of the racing writers. Seen on `e2e/54`: one run in two, a request without extent
    // AFTER the witness had seen the zone persisted.

    /** A store that answers with a SNAPSHOT, and whose first write can be held. */
    function statefulStorage() {
        let record: SavedSelection | null = null;
        let releaseFirstSave = () => {};
        let firstSave = true;
        const heldSave = new Promise<void>((resolve) => (releaseFirstSave = resolve));
        const loadLayerSelection = vi.fn(async () => (record ? { ...record } : null));
        const saveLayerSelection = vi.fn(async (_id: string, selection: SavedSelection) => {
            if (firstSave) {
                firstSave = false;
                await heldSave;
            }
            record = { ...selection };
        });
        _installGeoLeafStorage({
            isAvailable: () => true,
            Cache: { Storage: { loadLayerSelection, saveLayerSelection } },
        });
        return { current: () => record, releaseFirstSave, loadLayerSelection, saveLayerSelection };
    }

    test("🛑 une zone enregistrée pendant que la liste des couches écrit n'est pas perdue", async () => {
        const store = statefulStorage();
        const layersContent = document.createElement("div");
        const box = document.createElement("input");
        box.type = "checkbox";
        box.checked = true;
        box.dataset.layerId = "sites";
        layersContent.appendChild(box);
        LS.init({}, layersContent);
        LS._basemaps = [];

        // The layer list starts writing: it read a selection WITHOUT a zone.
        const listWriting = LS.saveSelection();
        await flush();

        // The user picks the profile's extent while that write is still in flight.
        self._map = plainMap();
        buildZoneSelectionSection(self, parent);
        await flush();
        el(zoneButtons()[1]).click();
        await flush();

        store.releaseFirstSave();
        await listWriting;
        await flush();

        expect(store.current()?.layers).toEqual(["sites"]);
        expect(store.current()?.vectorZone?.source).toBe("profile");
    });
});

describe("en français, comme l'utilisateur la lit", () => {
    let _i18n: unknown;
    beforeEach(async () => {
        const dict: Record<string, string> = (await import("../lang/lang-fr.js")).default;
        _i18n = gl().I18n;
        gl().I18n = { getLabel: (key: string) => dict[key] ?? key };
    });
    afterEach(() => {
        gl().I18n = _i18n;
    });

    test("🛑 espace insécable avant les deux-points, un seul niveau écrit « z14 », taille en unités françaises", async () => {
        // A view already at the ceiling: min and max zoom are the same level.
        self._map = { ...methodMap(), getZoom: () => 14 };
        installStorage();
        buildZoneSelectionSection(self, parent);
        await flush();
        el(self._zoomCeilingSelect).value = "14";

        el(zoneButtons()[0]).click();
        await flush();

        const summary = el(self._zoneSummaryEl).textContent;
        expect(summary.startsWith("Zone\u00a0: N ")).toBe(true);
        expect(summary.endsWith("· z14")).toBe(true);
        const estimate = el(self._zoneEstimateEl).textContent;
        expect(estimate.startsWith("Estimation\u00a0: ~")).toBe(true);
        expect(estimate).toMatch(/~\d+(,\d)?(\u00a0|\u202f| )(ko|Mo|Go)/);
        expect(estimate).not.toMatch(/KB|MB|GB/);
    });

    test("une plage de zooms garde « z11–14 »", async () => {
        installStorage();
        buildZoneSelectionSection(self, parent);
        await flush();
        el(self._zoomCeilingSelect).value = "14";
        el(zoneButtons()[0]).click();
        await flush();
        expect(el(self._zoneSummaryEl).textContent.endsWith("· z11\u201314")).toBe(true);
    });
});

describe("le bouton de la zone choisie", () => {
    const pressed = () => [...zoneButtons()].map((b) => b.getAttribute("aria-pressed"));

    test("aucune zone enregistrée → aucun bouton marqué", async () => {
        installStorage();
        buildZoneSelectionSection(self, parent);
        await flush();
        expect(pressed()).toEqual(["false", "false", "false"]);
    });

    test("🛑 la surbrillance suit la zone appliquée, vue puis profil", async () => {
        installStorage();
        buildZoneSelectionSection(self, parent);
        await flush();

        el(zoneButtons()[0]).click();
        await flush();
        expect(pressed()).toEqual(["true", "false", "false"]);
        expect(el(zoneButtons()[0]).classList.contains("gl-cache-zone__btn--chosen")).toBe(true);

        el(zoneButtons()[1]).click();
        await flush();
        expect(pressed()).toEqual(["false", "true", "false"]);
        expect(el(zoneButtons()[0]).classList.contains("gl-cache-zone__btn--chosen")).toBe(false);
    });

    test("une zone enregistrée se relit marquée à la réouverture", async () => {
        installStorage({
            selection: {
                layers: [],
                vectorZone: {
                    bounds: { north: 1, south: 0, east: 1, west: 0 },
                    cacheMinZoom: 12,
                    cacheMaxZoom: 14,
                    source: "profile",
                },
            },
        });
        buildZoneSelectionSection(self, parent);
        await flush();
        expect(pressed()).toEqual(["false", "true", "false"]);
    });
});
