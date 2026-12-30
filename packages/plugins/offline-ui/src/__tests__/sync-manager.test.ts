/**
 * Unit tests — `sync/sync-manager.ts`, real coverage.
 *
 * File measured at 37%: the POI SYNC SECTION (pending-operations status, backup
 * list, sync/restore buttons). No map required — the POI handler is read on the
 * `GeoLeaf.Sync.getHandler("poi")` seam, backups on
 * `StorageContract.DB.getBackups()`, notifications and `confirmDialog` are
 * mocked. We build the section (`buildSection` + `init`) to hold the real DOM
 * references, then exercise each method and its branches.
 */
import { vi, describe, test, expect, beforeEach, afterEach, type Mock } from "vitest";

import { SyncManager } from "../sync/sync-manager.js";
import { confirmDialog } from "@geoleaf/host-runtime";
import L_fr from "../lang/lang-fr.js";

// The plugin's global, viewed loosely: the tests plant doubles, not the core's facades.
const G = globalThis as { GeoLeaf?: { [K in keyof GeoLeafGlobal]?: unknown } };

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

// ── Seam gestionnaire POI (GeoLeaf.Sync.getHandler) ─────────────────────────────────
function installHandler(handler: unknown) {
    G.GeoLeaf = G.GeoLeaf || {};
    G.GeoLeaf.Sync = { getHandler: (id: string) => (id === "poi" ? handler : undefined) };
}
function removeHandler() {
    G.GeoLeaf = G.GeoLeaf || {};
    G.GeoLeaf.Sync = { getHandler: () => undefined };
}
function makeHandler({
    summary = { total: 0, add: 0, update: 0, delete: 0 },
    syncResult = { synced: 3, failed: 0, skipped: 0 },
} = {}) {
    return {
        getSyncSummary: vi.fn(async () => summary),
        processSyncQueue: vi.fn(async () => syncResult),
        restoreBackup: vi.fn(async () => {}),
    };
}

// ── Notifications ───────────────────────────────────────────────────────────────────
let notif: { error: Mock; success: Mock; warning: Mock; info: Mock };
function installNotifications() {
    notif = { error: vi.fn(), success: vi.fn(), warning: vi.fn(), info: vi.fn() };
    if (!G.GeoLeaf) throw new Error("the GeoLeaf global is not planted");
    G.GeoLeaf._UINotifications = notif;
}

// ── Sauvegardes via StorageContract.DB ──────────────────────────────────────────────
function installBackups({
    available = true,
    backups = [] as unknown[],
    hasGetBackups = true,
} = {}) {
    const getBackups = vi.fn(async () => backups);
    _installGeoLeafStorage({
        isAvailable: () => available,
        DB: hasGetBackups ? { getBackups } : {},
    });
    return { getBackups };
}

/** Builds the section and wires the internal references, without running updateStatus. */
function setup() {
    const parent = document.createElement("div");
    document.body.appendChild(parent);
    const els = SyncManager.buildSection(parent);
    SyncManager._onSynced = null;
    SyncManager.init({ _syncToggleBtn: els.syncToggleBtn }, els.syncContent);
    return { parent, els };
}

beforeEach(() => {
    G.GeoLeaf = G.GeoLeaf || {};
    installNotifications();
    vi.mocked(confirmDialog).mockReset();
    vi.mocked(confirmDialog).mockResolvedValue(true);
    installBackups({ available: false }); // défaut neutre
});

afterEach(() => {
    document.querySelectorAll(".gl-cache-sync").forEach((n) => n.parentElement?.remove());
    vi.restoreAllMocks();
});

// ════════════════════════════════════════════════════════════════════════════════════
// buildSection / mount / init / handleToggle
// ════════════════════════════════════════════════════════════════════════════════════

describe("sans greffon éditeur, la file du core suffit", () => {
    const REPORT = { attempted: 2, pushed: 1, failed: 1, deferred: 0 };

    function installCore(over: Record<string, unknown> = {}) {
        removeHandler();
        const requested: string[] = [];
        const storage = {
            DB: {
                listPendingEdits: vi.fn(async () => [
                    { kind: "create" },
                    { kind: "create" },
                    { kind: "delete" },
                ]),
            },
            _requestOutboxDrain: async (cause: string) => {
                requested.push(cause);
                return REPORT;
            },
            pushOutbox: vi.fn(async () => REPORT),
            ...over,
        };
        _installGeoLeafStorage(storage);
        return { requested, storage };
    }

    test("🛑 la section compte la file et offre son bouton", async () => {
        installCore();
        const { els } = setup();
        await SyncManager.updateStatus();
        expect(els.syncStatusEl.textContent).toContain("2 storage.sync.pending.add");
        expect(els.syncStatusEl.textContent).toContain("1 storage.sync.pending.delete");
        expect(els.syncStatusEl.textContent).not.toContain("unavailable");
        expect(els.syncBtn.disabled).toBe(false);
    });

    test("🛑 l'appui envoie tout de suite, par le geste d'une personne", async () => {
        const { requested, storage } = installCore();
        setup();
        await SyncManager.handleSync();
        expect(requested).toEqual(["button"]);
        expect(storage.pushOutbox).not.toHaveBeenCalled();
        expect(notif.warning).toHaveBeenCalledTimes(1);
        expect(notif.warning.mock.calls[0]?.[0]).toContain("storage.notif.sync.failed : 1");
    });

    test("un core plus ancien, muet au geste, reçoit la passe ordinaire", async () => {
        const { storage } = installCore({ _requestOutboxDrain: () => undefined });
        setup();
        await SyncManager.handleSync();
        expect(storage.pushOutbox).toHaveBeenCalledTimes(1);
    });

    test("aucune passe n'a eu lieu : une erreur, jamais « terminée »", async () => {
        installCore({ _requestOutboxDrain: () => undefined, pushOutbox: undefined });
        setup();
        await SyncManager.handleSync();
        expect(notif.success).not.toHaveBeenCalled();
        expect(notif.error).toHaveBeenCalledTimes(1);
    });

    test("le gestionnaire d'un greffon garde la main", async () => {
        const { requested } = installCore();
        const handler = makeHandler({ summary: { total: 1, add: 1, update: 0, delete: 0 } });
        installHandler(handler);
        setup();
        await SyncManager.handleSync();
        expect(handler.processSyncQueue).toHaveBeenCalledTimes(1);
        expect(requested).toEqual([]);
    });
});

describe("buildSection", () => {
    test("bâtit la section complète et rend les 6 références", () => {
        // ⚠️ Seven previously: `syncBackupsEl` leaves with the backup chain,
        // whose store had no writer left — the panel displayed "no backup" by
        // construction.
        const parent = document.createElement("div");
        const els = SyncManager.buildSection(parent);
        expect(parent.querySelector(".gl-cache-sync")).toBeTruthy();
        expect(els.syncStatusEl.id).toBe("gl-cache-sync-status");
        expect(els.syncBtn.id).toBe("gl-cache-sync-btn");
        expect(els.syncBtn.disabled).toBe(true);
        expect((els as typeof els & { syncBackupsEl?: unknown }).syncBackupsEl).toBeUndefined();
    });
});

describe("mount", () => {
    test("appende la section, câble les boutons et lance le rendu initial", async () => {
        installHandler(makeHandler({ summary: { total: 0, add: 0, update: 0, delete: 0 } }));
        installBackups({ available: true, backups: [] });
        const parent = document.createElement("div");
        document.body.appendChild(parent);
        const onSynced = vi.fn();

        SyncManager.mount(parent, { onSynced });
        await new Promise((r) => setTimeout(r, 0));

        expect(parent.querySelector(".gl-cache-sync")).toBeTruthy();
        expect(SyncManager._onSynced).toBe(onSynced);
        // initial render: "up to date" status set
        expect(parent.querySelector(".gl-cache-sync__placeholder")).toBeTruthy();
        parent.remove();
    });
});

describe("handleToggle", () => {
    test("replie puis déploie le contenu et bascule le chevron", () => {
        const { els } = setup();
        expect(els.syncContent.style.display).toBe("block");

        SyncManager.handleToggle();
        expect(els.syncContent.style.display).toBe("none");
        expect(els.syncToggleBtn.textContent).toBe("▲");

        SyncManager.handleToggle();
        expect(els.syncContent.style.display).toBe("block");
        expect(els.syncToggleBtn.textContent).toBe("▼");
    });

    test("sans contenu monté, ne jette pas", () => {
        SyncManager._syncContent = null;
        expect(() => SyncManager.handleToggle()).not.toThrow();
    });
});

// ════════════════════════════════════════════════════════════════════════════════════
// _renderSyncStatus
// ════════════════════════════════════════════════════════════════════════════════════

describe("_renderSyncStatus", () => {
    test("sans gestionnaire POI → indisponible", async () => {
        removeHandler();
        const { els } = setup();
        await SyncManager._renderSyncStatus();
        expect(els.syncStatusEl.textContent).toContain("unavailable");
    });

    test("file vide (total 0) → « à jour », bouton désactivé", async () => {
        installHandler(makeHandler({ summary: { total: 0, add: 0, update: 0, delete: 0 } }));
        const { els } = setup();
        await SyncManager._renderSyncStatus();
        expect(els.syncStatusEl.textContent).toContain("upToDate");
        expect(els.syncBtn.disabled).toBe(true);
    });

    test("opérations en attente → récapitulatif, message d'alerte, bouton activé", async () => {
        installHandler(makeHandler({ summary: { total: 6, add: 2, update: 3, delete: 1 } }));
        const { els } = setup();
        await SyncManager._renderSyncStatus();

        const list = els.syncStatusEl.querySelector(".gl-cache-sync__summary-list");
        expect(list?.querySelectorAll("li").length).toBe(3); // add + update + delete
        expect(els.syncMessageEl.style.display).toBe("block");
        expect(els.syncBtn.disabled).toBe(false);
    });

    test("🛑 the warning reads as a sentence once the pieces are joined", async () => {
        const words: Record<string, string> = L_fr;
        G.GeoLeaf = { ...G.GeoLeaf, I18n: { getLabel: (key: string) => words[key] ?? key } };
        installHandler(makeHandler({ summary: { total: 1, add: 1, update: 0, delete: 0 } }));
        const { els } = setup();
        await SyncManager._renderSyncStatus();
        const said = els.syncMessageEl.textContent;
        delete G.GeoLeaf.I18n;
        expect(said).toContain(
            "Envoi au serveur : 1 POI à ajouter. Les données locales sont prioritaires"
        );
    });

    test("récapitulatif partiel (add seul) → une seule ligne", async () => {
        installHandler(makeHandler({ summary: { total: 2, add: 2, update: 0, delete: 0 } }));
        const { els } = setup();
        await SyncManager._renderSyncStatus();
        expect(els.syncStatusEl.querySelectorAll("li").length).toBe(1);
    });

    test("summary absent → sort sans rien peindre", async () => {
        installHandler({ getSyncSummary: vi.fn(async () => null) });
        const { els } = setup();
        await SyncManager._renderSyncStatus();
        // the initial loading placeholder stays
        expect(els.syncStatusEl.textContent).toContain("loading");
    });

    test("getSyncSummary qui jette → placeholder d'erreur", async () => {
        installHandler({
            getSyncSummary: vi.fn(async () => {
                throw new Error("boom");
            }),
        });
        const { els } = setup();
        await SyncManager._renderSyncStatus();
        expect(els.syncStatusEl.querySelector(".gl-cache-sync__placeholder--error")).toBeTruthy();
    });
});

// ════════════════════════════════════════════════════════════════════════════════════
// updateBackupsList
// ════════════════════════════════════════════════════════════════════════════════════

describe("updateStatus", () => {
    test("délègue au rendu du statut — il n'y a plus qu'un emplacement", async () => {
        // ⚠️ This block contained "chains status then backups (backups in the
        // finally)". The `finally` existed because four status-render exits left
        // the "Backups: loading…" label on screen for good. The list is removed,
        // so it has no second slot left to save — and keeping it would have been
        // an objectless guard.
        installHandler(makeHandler({ summary: { total: 0, add: 0, update: 0, delete: 0 } }));
        const parent = document.createElement("div");
        SyncManager.mount(parent);

        await SyncManager.updateStatus();

        expect(parent.querySelector("#gl-cache-sync-status")?.textContent).toBe(
            "storage.sync.upToDate"
        );
        expect(parent.querySelector("#gl-cache-sync-backups")).toBeNull();
    });
});

// ════════════════════════════════════════════════════════════════════════════════════
// handleSync
// ════════════════════════════════════════════════════════════════════════════════════

describe("handleSync", () => {
    afterEach(() => {
        Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
    });

    test("sans gestionnaire → notifie l'indisponibilité", async () => {
        removeHandler();
        setup();
        await SyncManager.handleSync();
        expect(notif.error).toHaveBeenCalled();
    });

    test("hors ligne → avertit", async () => {
        installHandler(makeHandler({ summary: { total: 5, add: 5, update: 0, delete: 0 } }));
        Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
        setup();
        await SyncManager.handleSync();
        expect(notif.warning).toHaveBeenCalled();
    });

    test("file vide → informe", async () => {
        installHandler(makeHandler({ summary: { total: 0, add: 0, update: 0, delete: 0 } }));
        setup();
        await SyncManager.handleSync();
        expect(notif.info).toHaveBeenCalled();
    });

    test("🛑 une file illisible se dit : le clic ne reste pas sans réponse", async () => {
        const handler = makeHandler({ summary: { total: 3, add: 3, update: 0, delete: 0 } });
        installHandler(handler);
        const { els } = setup();
        handler.getSyncSummary = vi.fn(async () => {
            throw new Error("the store is locked");
        });
        await expect(SyncManager.handleSync()).resolves.toBeUndefined();
        expect(notif.error).toHaveBeenCalledWith(
            expect.stringContaining("the store is locked"),
            5000
        );
        expect(notif.info).not.toHaveBeenCalled();
        expect(handler.processSyncQueue).not.toHaveBeenCalled();
        expect(els.syncBtn.disabled).toBe(false);
    });

    test("confirmation refusée → ne synchronise pas", async () => {
        const handler = makeHandler({ summary: { total: 3, add: 3, update: 0, delete: 0 } });
        installHandler(handler);
        vi.mocked(confirmDialog).mockResolvedValueOnce(false);
        setup();
        await SyncManager.handleSync();
        expect(handler.processSyncQueue).not.toHaveBeenCalled();
    });

    test("succès sans échec → notifie succès, met à jour, émet l'événement, rappelle onSynced", async () => {
        const handler = makeHandler({
            summary: { total: 3, add: 3, update: 0, delete: 0 },
            syncResult: { synced: 3, failed: 0, skipped: 0 },
        });
        installHandler(handler);
        installBackups({ available: true, backups: [] });
        const onSynced = vi.fn();
        const evt = vi.fn();
        document.addEventListener("geoleaf:poi:synced", evt, { once: true });
        const { els } = setup();
        SyncManager._onSynced = onSynced;

        await SyncManager.handleSync();

        expect(handler.processSyncQueue).toHaveBeenCalled();
        expect(notif.success).toHaveBeenCalled();
        expect(evt).toHaveBeenCalled();
        expect(onSynced).toHaveBeenCalled();
        // button re-enabled in the finally
        expect(els.syncBtn.disabled).toBe(false);
    });

    test("synchro avec échecs → avertissement détaillé", async () => {
        installHandler(
            makeHandler({
                summary: { total: 4, add: 4, update: 0, delete: 0 },
                syncResult: { synced: 2, failed: 2, skipped: 0 },
            })
        );
        installBackups({ available: true, backups: [] });
        setup();
        await SyncManager.handleSync();
        expect(notif.warning).toHaveBeenCalled();
    });

    test("processSyncQueue qui jette → notifie l'erreur, réactive le bouton", async () => {
        const handler = makeHandler({ summary: { total: 3, add: 3, update: 0, delete: 0 } });
        handler.processSyncQueue = vi.fn(async () => {
            throw new Error("500");
        });
        installHandler(handler);
        const { els } = setup();
        await SyncManager.handleSync();
        expect(notif.error).toHaveBeenCalledWith(expect.stringContaining("500"), 5000);
        expect(els.syncBtn.disabled).toBe(false);
    });
});

// ════════════════════════════════════════════════════════════════════════════════════
// handleRestore
// ════════════════════════════════════════════════════════════════════════════════════
