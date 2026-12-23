/**
 * Unit tests — `cache/download-handler.ts`, real coverage.
 *
 * File measured at 0%: the orchestrator of downloading and cache purging,
 * entirely drivable without a map — `ensureEngineReady`, `coreConfigGet`, the
 * `StorageContract` singleton, notifications (`GeoLeaf._UINotifications`) and
 * `confirmDialog` (field-renderer mock) are all controllable. We exercise the
 * two big flows (`handleDownload`, `handleClear`) and the helpers
 * (`_checkQuota`, `_updateProgressUI`, `_formatDownloadError`,
 * `_loadSelection`). `setTimeout`s are driven with a fake clock.
 */
import { vi, describe, test, expect, beforeEach, afterEach, type Mock } from "vitest";

import { DownloadHandler } from "../cache/download-handler.js";
import { StorageContract } from "../shared/storage-contract.js";
import { LayerSelectorCore } from "../cache/layer-selector/core.js";
import { confirmDialog } from "@geoleaf/host-runtime";
import type { TableFill } from "../cache/layer-selector/layer-selector-types.js";

// The plugin's global, viewed loosely: the tests plant doubles, not the core's facades.
const G = globalThis as { GeoLeaf?: { [K in keyof GeoLeafGlobal]?: unknown } };

/** The planted global — failing loudly where the original dereference would have thrown. */
function gl() {
    if (!G.GeoLeaf) throw new Error("the GeoLeaf global is not planted");
    return G.GeoLeaf;
}

// `nav.storage` is read-only in the DOM typings; the tests plant and remove it.
const nav = navigator as { storage?: unknown };

/** A built element — failing loudly where the original dereference would have thrown. */
function el<T>(x: T | null | undefined): T {
    if (x === null || x === undefined) throw new Error("element not built");
    return x;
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

// ── Config (coreConfigGet lit globalThis.GeoLeaf.Config.get) ────────────────────────
function setConfig(overrides: Record<string, unknown> = {}) {
    const cfg: Record<string, unknown> = {
        "data.activeProfile": "prof-1",
        "modules.offline.enabled": true,
        "modules.pwa.enabled": true,
        ...overrides,
    };
    G.GeoLeaf = G.GeoLeaf || {};
    G.GeoLeaf.Config = { get: (k: string, fb: unknown) => (k in cfg ? cfg[k] : fb) };
}

// ── Injected notifications ──────────────────────────────────────────────────────────
let notif: { error: Mock; success: Mock; warning: Mock; info: Mock };
function installNotifications() {
    notif = { error: vi.fn(), success: vi.fn(), warning: vi.fn(), info: vi.fn() };
    gl()._UINotifications = notif;
    return notif;
}

// ── Injected storage (ensureEngineReady reads StorageContract.isAvailable) ───────────
function installStorage({
    available = true,
    selection = { totalEstimatedSize: 1_048_576 },
    cacheProfileResult = { resourcesCount: 5, totalSize: 2_097_152 },
    onProgressTick = { percentage: 50, current: 1, total: 2 },
}: {
    available?: boolean;
    selection?: unknown;
    cacheProfileResult?: unknown;
    onProgressTick?: unknown;
} = {}) {
    const cacheProfile = vi.fn(
        async (_id: string, opts?: { onProgress?: (tick: unknown) => void }) => {
            if (onProgressTick) opts?.onProgress?.(onProgressTick);
            return cacheProfileResult;
        }
    );
    const clearCache = vi.fn(async () => 7);
    // The handler refreshes the plugin's OWN selector: the core's `Cache` bag carries no
    // `LayerSelector`, so the double below does not plant one either.
    const refreshCacheIcons = vi
        .spyOn(LayerSelectorCore, "refreshCacheIcons")
        .mockImplementation(async () => {});
    const loadLayerSelection = vi.fn(async () => selection);

    const storage = {
        isAvailable: () => available,
        CacheManager: { cacheProfile, clearCache },
        Cache: {
            Storage: { loadLayerSelection },
        },
    };
    _installGeoLeafStorage(storage);
    return { storage, cacheProfile, clearCache, refreshCacheIcons, loadLayerSelection };
}

// ── The handler's DOM elements ──────────────────────────────────────────────────────
function buildElements() {
    const btn = (label: string) => {
        const b = document.createElement("button");
        const span = document.createElement("span");
        span.className = "gl-btn__text";
        span.textContent = label;
        b.appendChild(span);
        return b;
    };
    return {
        progressEl: document.createElement("div"),
        progressFill: document.createElement("div"),
        progressText: document.createElement("div"),
        downloadBtn: btn("Télécharger"),
        clearBtn: btn("Vider"),
    };
}

let control: { _updateStatus: Mock<() => Promise<void>> };
let elements: ReturnType<typeof buildElements>;

beforeEach(() => {
    setConfig();
    installNotifications();
    control = { _updateStatus: vi.fn(async () => {}) };
    elements = buildElements();
    DownloadHandler.init(control, elements);
    // confirmDialog is a module mock (singleton): reset calls + impl.
    vi.mocked(confirmDialog).mockReset();
    vi.mocked(confirmDialog).mockResolvedValue(true);
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

// ════════════════════════════════════════════════════════════════════════════════════
// handleDownload
// ════════════════════════════════════════════════════════════════════════════════════

describe("handleDownload", () => {
    test("flux nominal : télécharge, met à jour la barre, notifie, rafraîchit les icônes", async () => {
        const store = installStorage();
        vi.useFakeTimers();

        const p = DownloadHandler.handleDownload();
        await vi.runAllTimersAsync();
        await p;

        expect(store.cacheProfile).toHaveBeenCalledWith("prof-1", expect.any(Object));
        // progressText keeps the resource count (the 3 s cleanup does not touch it)
        expect(elements.progressText.textContent).toContain("5");
        // the deferred cleanup hid the bar
        expect(elements.progressEl.style.display).toBe("none");
        expect(notif.success).toHaveBeenCalled();
        expect(control._updateStatus).toHaveBeenCalled();
        expect(store.refreshCacheIcons).toHaveBeenCalled();
        // the button is re-enabled in the finally
        expect(elements.downloadBtn.disabled).toBe(false);
    });

    test("🛑 une source que la règle d'origine a refusée n'est pas annoncée réussie", async () => {
        // The download resolved, and it left a basemap out: the core says so in its result
        // (`preparation.refusedOrigins`, core ≥ 3.15.0). A plain "profile downloaded" over it
        // told the user the basemap was prepared.
        installStorage({
            cacheProfileResult: {
                profileId: "prof-1",
                resourcesCount: 5,
                totalSize: 2048,
                preparation: {
                    zone: null,
                    skippedZooms: [],
                    capped: false,
                    refusedOrigins: [
                        { source: "basemap osm", origin: "https://a.tiles.example" },
                        { source: "basemap sat", origin: "https://sat.example" },
                    ],
                },
            },
        });
        vi.useFakeTimers();

        const p = DownloadHandler.handleDownload();
        await vi.runAllTimersAsync();
        await p;

        expect(notif.success).not.toHaveBeenCalled();
        expect(notif.warning).toHaveBeenCalledTimes(1);
        const [message] = el(notif.warning.mock.calls[0]);
        // The count, and what was left out — named, so the user knows which basemap.
        expect(message).toContain("2");
        expect(message).toContain("https://a.tiles.example");
        expect(message).toContain("https://sat.example");
        // The bar still ends: the rest of the profile WAS downloaded.
        expect(elements.progressText.textContent).toContain("5");
    });

    test("des zooms omis par la préparation sont dits — pas un succès plein", async () => {
        // The core skips a zoom past its per-zoom tile cap and records it; « profile downloaded »
        // over it read as a complete zone.
        installStorage({
            cacheProfileResult: {
                profileId: "prof-1",
                resourcesCount: 5,
                totalSize: 2048,
                preparation: {
                    zone: null,
                    skippedZooms: [
                        { source: "fond", zoom: 13, tiles: 41000 },
                        { source: "fond", zoom: 14, tiles: 160000 },
                    ],
                    capped: false,
                    refusedOrigins: [],
                },
            },
        });
        vi.useFakeTimers();

        const p = DownloadHandler.handleDownload();
        await vi.runAllTimersAsync();
        await p;

        expect(notif.success).not.toHaveBeenCalled();
        expect(notif.warning).toHaveBeenCalledTimes(1);
        expect(el(notif.warning.mock.calls[0])[0]).toContain("2");
    });

    test("sans rien de refusé, le succès s'annonce comme avant", async () => {
        installStorage({
            cacheProfileResult: {
                profileId: "prof-1",
                resourcesCount: 5,
                totalSize: 2048,
                preparation: { zone: null, skippedZooms: [], capped: false, refusedOrigins: [] },
            },
        });
        vi.useFakeTimers();

        const p = DownloadHandler.handleDownload();
        await vi.runAllTimersAsync();
        await p;

        expect(notif.success).toHaveBeenCalledTimes(1);
        expect(notif.warning).not.toHaveBeenCalled();
    });

    test("une zone déjà sur l'appareil se dit « à jour », avec sa taille réelle", async () => {
        // The core says `upToDate` when nothing was left to fetch, and counts the bytes already
        // held: a second preparation announced « 12 ressources téléchargées » over nothing.
        installStorage({
            cacheProfileResult: {
                profileId: "prof-1",
                resourcesCount: 12,
                totalSize: 2_097_152,
                upToDate: true,
                downloadedThisRun: 0,
                preparation: { zone: null, skippedZooms: [], capped: false, refusedOrigins: [] },
            },
        });
        vi.useFakeTimers();

        const p = DownloadHandler.handleDownload();
        await vi.runAllTimersAsync();
        await p;

        expect(notif.success).toHaveBeenCalledTimes(1);
        const said = el(notif.success.mock.calls[0])[0];
        expect(said).toContain("upToDate");
        expect(said).not.toMatch(/\b0(\.0+)?\s?(B|o|MB|Mo)\b/);
        expect(elements.progressText.textContent).not.toContain("12");
    });

    test("🛑 un téléchargement ARRÊTÉ ne s'annonce pas réussi", async () => {
        // « Arrêter » has already said so: on `geoleaf:cache:cancelled`, the control showed
        // "stopped" and handed the button back. When `cacheProfile` resolves afterwards, its
        // result says `cancelled` — a success announced over it contradicts what the user saw.
        const store = installStorage({
            cacheProfileResult: { cancelled: true, profileId: "prof-1", resourcesCount: 2 },
        });
        vi.useFakeTimers();

        const p = DownloadHandler.handleDownload();
        await vi.runAllTimersAsync();
        await p;

        expect(store.cacheProfile).toHaveBeenCalled();
        expect(notif.success).not.toHaveBeenCalled();
        expect(elements.progressText.textContent).not.toContain("✅");
        // What a partial download stored still shows: the status and the icons are re-read.
        expect(control._updateStatus).toHaveBeenCalled();
        expect(store.refreshCacheIcons).toHaveBeenCalled();
        expect(elements.downloadBtn.disabled).toBe(false);
    });

    test("🛑 un résultat d'ERREUR ne s'annonce pas réussi", async () => {
        // `cacheProfile` RESOLVES with `{ error }` when nothing was downloaded: a second click
        // while a download is still finishing, a disabled cache. Only `cancelled` was read, so
        // it took the success branch — "0 resources", then "profile downloaded: 0 B".
        const store = installStorage({
            cacheProfileResult: { error: "Already caching", profileId: "prof-1" },
        });
        vi.useFakeTimers();

        const p = DownloadHandler.handleDownload();
        await vi.runAllTimersAsync();
        await p;

        expect(store.cacheProfile).toHaveBeenCalled();
        expect(notif.success).not.toHaveBeenCalled();
        expect(elements.progressText.textContent).not.toContain("✅");
        expect(notif.error).toHaveBeenCalledWith(expect.stringContaining("Already caching"), 5000);
        expect(elements.downloadBtn.disabled).toBe(false);
    });

    test("moteur indisponible → notifie et sort sans télécharger", async () => {
        const store = installStorage({ available: false });
        setConfig({ "modules.offline.enabled": false });

        await DownloadHandler.handleDownload();

        expect(store.cacheProfile).not.toHaveBeenCalled();
        expect(notif.error).toHaveBeenCalled();
    });

    test("moteur NON EMBARQUÉ, configuration à vrai → notifie au lieu d'attendre à jamais", async () => {
        // The bundle without the offline capability: the profile still says `offline` and
        // `pwa` are on, and `whenReady()` never settles. The verdict comes from the core's
        // introspection, not from the keys.
        const store = installStorage({ available: false });
        setConfig({ "modules.offline.enabled": true, "modules.pwa.enabled": true });
        gl().Introspection = {
            getCapabilityStatus: () => [{ id: "legend", embarked: true, enabled: true }],
        };
        (store as typeof store & { whenReady?: unknown }).whenReady = () => new Promise(() => {});

        const settled = await Promise.race([
            DownloadHandler.handleDownload().then(() => "settled"),
            new Promise((r) => setTimeout(() => r("hung"), 500)),
        ]);

        expect(settled).toBe("settled");
        expect(store.cacheProfile).not.toHaveBeenCalled();
        expect(notif.error).toHaveBeenCalled();
        delete gl().Introspection;
    });

    test("sans profil actif → notifie et sort", async () => {
        const store = installStorage();
        setConfig({ "data.activeProfile": "" });

        await DownloadHandler.handleDownload();

        expect(store.cacheProfile).not.toHaveBeenCalled();
        expect(notif.error).toHaveBeenCalled();
    });

    test("quota insuffisant → abandonne avant de télécharger", async () => {
        const store = installStorage({ selection: { totalEstimatedSize: 5_000_000_000 } });
        nav.storage = {
            estimate: vi.fn(async () => ({ quota: 1_000_000_000, usage: 0 })),
        };

        await DownloadHandler.handleDownload();

        expect(store.cacheProfile).not.toHaveBeenCalled();
        expect(notif.error).toHaveBeenCalled();
        delete nav.storage;
    });

    test("échec du téléchargement → message d'erreur et bouton réactivé", async () => {
        installStorage();
        StorageContract.CacheManager.cacheProfile = vi.fn(async () => {
            throw new Error("réseau coupé");
        });
        vi.useFakeTimers();

        const p = DownloadHandler.handleDownload();
        await vi.runAllTimersAsync();
        await p;

        expect(elements.progressText.textContent).toContain("réseau coupé");
        expect(notif.error).toHaveBeenCalled();
        expect(elements.downloadBtn.disabled).toBe(false);
    });

    test("résultat sans resourcesCount → repli sur total puis cached.length", async () => {
        const store = installStorage({ cacheProfileResult: { total: 3, totalSize: 0 } });
        vi.useFakeTimers();
        const p = DownloadHandler.handleDownload();
        await vi.runAllTimersAsync();
        await p;
        expect(store.cacheProfile).toHaveBeenCalled();
        expect(elements.progressText.textContent).toContain("3");
    });

    test("chemins alternatifs : résultat vide, contrôle sans _updateStatus, bouton sans libellé", async () => {
        const cacheProfile = vi.fn(async () => ({})); // ni resourcesCount ni total ni cached → 0
        _installGeoLeafStorage({
            isAvailable: () => true,
            CacheManager: { cacheProfile, clearCache: vi.fn() },
            Cache: {
                Storage: { loadLayerSelection: vi.fn(async () => ({ totalEstimatedSize: 1 })) },
            },
        });
        const bareBtn = () => document.createElement("button"); // sans .gl-btn__text
        DownloadHandler.init(
            {}, // contrôle sans _updateStatus → `if (this._control && this._control._updateStatus)` faux
            {
                progressEl: document.createElement("div"),
                progressFill: document.createElement("div"),
                progressText: document.createElement("div"),
                downloadBtn: bareBtn(),
                clearBtn: bareBtn(),
            }
        );
        vi.useFakeTimers();
        const p = DownloadHandler.handleDownload();
        await vi.runAllTimersAsync();
        await p;
        expect(cacheProfile).toHaveBeenCalled();
    });
});

// ════════════════════════════════════════════════════════════════════════════════════
// handleClear
// ════════════════════════════════════════════════════════════════════════════════════

describe("handleDownload — la sélection qu'il lit", () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
        LayerSelectorCore._deferredSave = null;
    });

    test("attend la sauvegarde que le remplissage du tableau retient", async () => {
        const { cacheProfile, loadLayerSelection } = installStorage();
        let land: (() => void) | undefined;
        LayerSelectorCore._deferredSave = new Promise<void>((r) => (land = r));
        const run = DownloadHandler.handleDownload();
        for (let i = 0; i < 8; i++) await Promise.resolve();
        expect(loadLayerSelection, "la sélection est lue trop tôt").not.toHaveBeenCalled();
        const label = () => el(elements.downloadBtn.querySelector(".gl-btn__text")).textContent;
        expect(label(), "l'attente n'est pas dite").toBe("storage.download.loadingList");

        if (!land) throw new Error("the held save never started");
        land();
        LayerSelectorCore._deferredSave = null;
        await vi.runAllTimersAsync();
        await run;
        expect(cacheProfile).toHaveBeenCalledTimes(1);
    });
});

// The window's layer table, as both modes build it (hidden in the simple one): one box per
// layer the profile declares, disabled when the layer cannot be prepared.
function setLayerTable({
    boxes = [],
    hidden = false,
    fill = null,
}: { boxes?: { disabled?: boolean }[]; hidden?: boolean; fill?: TableFill | null } = {}) {
    const content = document.createElement("div");
    content.hidden = hidden;
    boxes.forEach(({ disabled = false } = {}, i) => {
        const box = document.createElement("input");
        box.type = "checkbox";
        box.dataset.layerId = `layer-${i}`;
        box.disabled = disabled;
        content.appendChild(box);
    });
    LayerSelectorCore._layersContent = content;
    LayerSelectorCore._fill = fill;
}

describe("handleDownload — une sélection sans couche", () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        LayerSelectorCore._layersContent = null;
        LayerSelectorCore._fill = null;
    });

    async function download() {
        const run = DownloadHandler.handleDownload();
        await vi.runAllTimersAsync();
        await run;
    }

    test("le profil a des couches et aucune n'est retenue : le dit, et un refus ne télécharge rien", async () => {
        const { cacheProfile } = installStorage({ selection: { layers: [] } });
        setLayerTable({ boxes: [{}, {}] });
        vi.mocked(confirmDialog).mockResolvedValueOnce(false);
        await download();
        expect(confirmDialog).toHaveBeenCalled();
        expect(cacheProfile).not.toHaveBeenCalled();
        expect(el(DownloadHandler._downloadBtn).disabled).toBe(false);
    });

    test("le profil a des couches, aucune retenue, et c'est voulu : le téléchargement part", async () => {
        const { cacheProfile } = installStorage({ selection: { layers: [] } });
        setLayerTable({ boxes: [{}] });
        vi.mocked(confirmDialog).mockResolvedValueOnce(true);
        await download();
        expect(cacheProfile).toHaveBeenCalledTimes(1);
    });

    test("le profil ne déclare aucune couche : pas de question, le téléchargement part", async () => {
        const { cacheProfile } = installStorage({ selection: { layers: [] } });
        setLayerTable({ boxes: [] });
        await download();
        expect(confirmDialog, "rien n'était à choisir").not.toHaveBeenCalled();
        expect(cacheProfile).toHaveBeenCalledTimes(1);
        expect(notif.success).toHaveBeenCalled();
    });

    test("fenêtre de terrain (tableau caché), profil sans couche : même règle", async () => {
        const { cacheProfile } = installStorage({ selection: { layers: [] } });
        setLayerTable({ boxes: [], hidden: true });
        await download();
        expect(confirmDialog).not.toHaveBeenCalled();
        expect(cacheProfile).toHaveBeenCalledTimes(1);
    });

    test("fenêtre de terrain (tableau caché), profil avec couches : la question est posée", async () => {
        const { cacheProfile } = installStorage({ selection: { layers: [] } });
        setLayerTable({ boxes: [{}], hidden: true });
        vi.mocked(confirmDialog).mockResolvedValueOnce(false);
        await download();
        expect(confirmDialog).toHaveBeenCalled();
        expect(cacheProfile).not.toHaveBeenCalled();
    });

    test("aucune couche préparable (toutes désactivées) : pas de question", async () => {
        const { cacheProfile } = installStorage({ selection: { layers: [] } });
        setLayerTable({ boxes: [{ disabled: true }, { disabled: true }] });
        await download();
        expect(confirmDialog).not.toHaveBeenCalled();
        expect(cacheProfile).toHaveBeenCalledTimes(1);
    });

    test("le tableau n'a pas pu charger : la question reste posée", async () => {
        const { cacheProfile } = installStorage({ selection: { layers: [] } });
        setLayerTable({ boxes: [], fill: { done: Promise.resolve(false), end: () => {} } });
        vi.mocked(confirmDialog).mockResolvedValueOnce(false);
        await download();
        expect(
            confirmDialog,
            "un tableau vide faute de chargement ne dit rien du profil"
        ).toHaveBeenCalled();
        expect(cacheProfile).not.toHaveBeenCalled();
    });

    test("le tableau se remplit encore : la règle se lit une fois qu'il est complet", async () => {
        const { cacheProfile } = installStorage({ selection: { layers: [] } });
        let settle: ((filled: boolean) => void) | undefined;
        const fill = { done: new Promise<boolean>((r) => (settle = r)), end: () => {} };
        setLayerTable({ boxes: [], fill });
        const run = DownloadHandler.handleDownload();
        for (let i = 0; i < 8; i++) await Promise.resolve();
        expect(cacheProfile).not.toHaveBeenCalled();
        LayerSelectorCore._fill = null;
        if (!settle) throw new Error("the fill never started");
        settle(true);
        await vi.runAllTimersAsync();
        await run;
        expect(confirmDialog).not.toHaveBeenCalled();
        expect(cacheProfile).toHaveBeenCalledTimes(1);
    });

    test("sans tableau monté : la question reste posée", async () => {
        const { cacheProfile } = installStorage({ selection: { layers: [] } });
        vi.mocked(confirmDialog).mockResolvedValueOnce(true);
        await download();
        expect(confirmDialog).toHaveBeenCalled();
        expect(cacheProfile).toHaveBeenCalledTimes(1);
    });
});

describe("handleClear", () => {
    test("flux nominal : confirme, purge, notifie, rafraîchit", async () => {
        const store = installStorage();
        vi.mocked(confirmDialog).mockResolvedValueOnce(true);
        vi.useFakeTimers();

        const p = DownloadHandler.handleClear();
        await vi.runAllTimersAsync();
        await p;

        expect(store.clearCache).toHaveBeenCalledWith("prof-1");
        expect(notif.success).toHaveBeenCalled();
        expect(control._updateStatus).toHaveBeenCalled();
        expect(store.refreshCacheIcons).toHaveBeenCalled();
    });

    test("confirmation refusée → ne purge pas", async () => {
        const store = installStorage();
        vi.mocked(confirmDialog).mockResolvedValueOnce(false);

        await DownloadHandler.handleClear();

        expect(store.clearCache).not.toHaveBeenCalled();
    });

    test("moteur indisponible → sort sans confirmer", async () => {
        const store = installStorage({ available: false });
        setConfig({ "modules.pwa.enabled": false });

        await DownloadHandler.handleClear();

        expect(confirmDialog).not.toHaveBeenCalled();
        expect(store.clearCache).not.toHaveBeenCalled();
    });

    test("sans profil actif → sort", async () => {
        const store = installStorage();
        setConfig({ "data.activeProfile": "" });

        await DownloadHandler.handleClear();

        expect(store.clearCache).not.toHaveBeenCalled();
    });

    test("échec de la purge → notifie l'erreur", async () => {
        installStorage();
        StorageContract.CacheManager.clearCache = vi.fn(async () => {
            throw new Error("verrou DB");
        });
        vi.mocked(confirmDialog).mockResolvedValueOnce(true);
        vi.useFakeTimers();

        const p = DownloadHandler.handleClear();
        await vi.runAllTimersAsync();
        await p;

        expect(notif.error).toHaveBeenCalledWith(expect.stringContaining("verrou DB"), 5000);
    });
});

// ════════════════════════════════════════════════════════════════════════════════════
// Private helpers
// ════════════════════════════════════════════════════════════════════════════════════

describe("_checkQuota", () => {
    afterEach(() => delete nav.storage);

    test("pas d'API quota → true (on tente)", async () => {
        delete nav.storage;
        expect(await DownloadHandler._checkQuota(1_000_000)).toBe(true);
    });

    test("espace suffisant → true", async () => {
        nav.storage = {
            estimate: vi.fn(async () => ({ quota: 10_000_000, usage: 0 })),
        };
        expect(await DownloadHandler._checkQuota(1_000_000)).toBe(true);
    });

    test("espace insuffisant → false + notifie", async () => {
        nav.storage = {
            estimate: vi.fn(async () => ({ quota: 1_000, usage: 500 })),
        };
        expect(await DownloadHandler._checkQuota(1_000_000)).toBe(false);
        expect(notif.error).toHaveBeenCalled();
    });

    test("estimate qui jette → true (quota illisible n'est pas un refus)", async () => {
        nav.storage = {
            estimate: vi.fn(async () => {
                throw new Error("denied");
            }),
        };
        expect(await DownloadHandler._checkQuota(1_000_000)).toBe(true);
    });
});

describe("_updateProgressUI", () => {
    // The sizes used to end in a bare « MB », English in the six languages: they are
    // `formatSize`'s, in the active language — French here, so « Mo ».
    test("avec taille téléchargée → libellé détaillé, unité de la langue active", () => {
        const els = buildElements();
        DownloadHandler.init(control, els);
        DownloadHandler._updateProgressUI({
            percentage: 42,
            current: 2,
            total: 4,
            downloadedSize: 1_048_576,
            estimatedTotalSize: 4_194_304,
        });
        expect(els.progressFill.style.width).toBe("42%");
        expect(els.progressText.textContent).toMatch(/1\sMo \/ 4\sMo/);
        expect(els.progressText.textContent).not.toContain("MB");
        expect(els.progressText.textContent).toContain("42%");
    });

    test("sans taille téléchargée → libellé en ressources", () => {
        const els = buildElements();
        DownloadHandler.init(control, els);
        DownloadHandler._updateProgressUI({ percentage: 10, current: 1, total: 5 });
        expect(els.progressText.textContent).toContain("1/5");
    });

    test("références nulles → gardes false, aucune écriture, pas de crash", () => {
        DownloadHandler.init(control, buildElements());
        DownloadHandler._progressFill = null;
        DownloadHandler._progressText = null;
        expect(() => DownloadHandler._updateProgressUI({ percentage: 0 })).not.toThrow();
    });

    test("progress sans champ percentage → repli sur 0", () => {
        const els = buildElements();
        DownloadHandler.init(control, els);
        DownloadHandler._updateProgressUI({ current: 2, total: 3 });
        expect(els.progressFill.style.width).toBe("0%");
    });
});

describe("_formatDownloadError", () => {
    test("dépassement de pile → message 'trop volumineux'", () => {
        const msg = DownloadHandler._formatDownloadError(
            new Error("Maximum call stack size exceeded")
        );
        expect(msg).toBe("storage.download.err.tooLarge");
    });

    test("mémoire épuisée → message dédié", () => {
        const msg = DownloadHandler._formatDownloadError(new Error("Out of memory"));
        expect(msg).toBe("storage.download.err.outOfMemory");
    });

    test("erreur générique → son message", () => {
        expect(DownloadHandler._formatDownloadError(new Error("boom"))).toBe("boom");
    });

    test("valeur sans message → String(error)", () => {
        expect(DownloadHandler._formatDownloadError("oops")).toBe("oops");
    });
});

describe("_loadSelection", () => {
    test("Storage présent → rend la sélection", async () => {
        const store = installStorage({ selection: { totalEstimatedSize: 42 } });
        const sel = await DownloadHandler._loadSelection("prof-1");
        expect(sel).toEqual({ totalEstimatedSize: 42 });
        expect(store.loadLayerSelection).toHaveBeenCalledWith("prof-1");
    });

    test("Storage absent → null", async () => {
        _installGeoLeafStorage({ isAvailable: () => true, Cache: null, CacheManager: {} });
        expect(await DownloadHandler._loadSelection("prof-1")).toBeNull();
    });

    test("loadLayerSelection qui jette → null", async () => {
        _installGeoLeafStorage({
            isAvailable: () => true,
            Cache: {
                Storage: {
                    loadLayerSelection: vi.fn(async () => {
                        throw new Error("DB");
                    }),
                },
            },
            CacheManager: {},
        });
        expect(await DownloadHandler._loadSelection("prof-1")).toBeNull();
    });
});
