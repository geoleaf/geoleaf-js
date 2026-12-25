/*!
 * @geoleaf-plugins/offline-ui
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @fileoverview UI Cache Button - Export & Sync Logic Module
 * @description Handles POI export, sync with server, and cache management
 * @author GeoLeaf Team
 * @version 3.0.0
 */

import {
    Log,
    errorMessage,
    getUINotifications,
    confirmDialog,
    tLabel as t,
} from "@geoleaf/host-runtime";
import { StorageContract } from "../../shared/storage-contract.js";
import { ensureEngineReady } from "../../core/engine-ready.js";
import { DOMSecurity } from "../../utils/core-utils.js";
import { CacheControl } from "../../cache/cache-control.js";
import { SyncManager } from "../../sync/sync-manager.js";
import { ButtonControl } from "./button-control.js";
import { setGlyphText } from "../glyph-text.js";

/**
 * Releases the CacheControl currently mounted in the modal body, if any.
 *
 * 🛑 **THE MODAL NEVER CALLS `onRemove` ON ITS OWN, AND THAT WAS HARMLESS ONLY WHILE NOTHING
 * IN THIS PANEL SUBSCRIBED TO ANYTHING.** `ModalManager.destroy()` has no caller; closing is
 * `display: none`. Meanwhile a round trip Import → Export → Import drops `data-initialized`,
 * clears the body and builds a SECOND control — the first one being simply forgotten, along
 * with whatever it had registered. The sync-status block listens to the two outbox events and
 * to the native network pair, so without this release each round trip would add a listener
 * set, and a single capture would end up triggering N database reads.
 *
 * ⚠️ Called for its side effect on the OLD control, before the body is cleared — after the
 * clear, the node is gone and the reference with it.
 *
 * @param body - `#gl-cache-modal-body`.
 */
function _releaseCacheControl(body: HTMLElement): void {
    const holder = body as HTMLElement & { _cacheControl?: { onRemove?(map: unknown): void } };
    try {
        holder._cacheControl?.onRemove?.(null);
    } catch (e) {
        // A teardown that throws must not stop the rebuild: the panel would stay blank, and
        // the leak this function prevents is cheaper than a modal that will not open.
        Log.warn("[CacheButton.ExportLogic] releasing the cache control:", e);
    }
    delete holder._cacheControl;
}

/** Says that this application holds nothing offline, where the count would be. */
function _sayNoEngine(slot: HTMLElement): void {
    const said = document.createElement("p");
    said.className = "gl-cache-modal__placeholder";
    said.setAttribute("role", "status");
    said.textContent = t("storage.notif.offline.unavailable");
    slot.appendChild(said);
}

/**
 * Export & Sync Logic Module
 * Handles business logic for cache content, export, and synchronization
 */
const ExportLogic = {
    /**
     * Releases the control mounted in the modal body, with everything it listens to.
     *
     * Called by the modal when it is destroyed — the application it belonged to is going
     * away. Without it the control's listeners (the queue events, the network pair) stayed
     * on `document` after the modal had left the page.
     */
    releaseCacheContent() {
        const body = document.getElementById("gl-cache-modal-body");
        if (body) _releaseCacheControl(body);
    },

    /**
     * Initialize cache content in modal (Import tab)
     *
     * @param mode - `"simple"` builds the field window, `"full"` (default) the whole one. A body
     *   built for the other mode is released and rebuilt: the singleton modal keeps its body
     *   between openings, and an opening in another mode must not show the previous one.
     */
    initializeCacheContent(mode: "simple" | "full" = "full") {
        const body = document.getElementById("gl-cache-modal-body");
        if (!body) return;

        if (body.hasAttribute("data-initialized") && body.getAttribute("data-mode") !== mode) {
            // Released BEFORE the body is cleared: its listeners are on `document`.
            _releaseCacheControl(body);
            body.removeAttribute("data-initialized");
            DOMSecurity.clearElementFast(body);
        }

        // Check if already initialized
        if (body.hasAttribute("data-initialized")) {
            Log.info("[CacheButton.ExportLogic] Cache control already initialized");
            // Update status
            const CC = CacheControl as {
                create: (opts?: unknown) => unknown;
                _updateStatus?: () => Promise<void>;
            };
            if (CC._updateStatus) {
                // The try/catch only ever caught a SYNCHRONOUS throw — a rejected
                // promise walked straight past it. Both paths are covered now: the
                // signature is `() => Promise<void>`, which a non-async function can
                // satisfy while still throwing synchronously.
                try {
                    CC._updateStatus().catch((e: unknown) => {
                        Log.warn("Error updating status:", e);
                    });
                } catch (e) {
                    Log.warn("Error updating status:", e);
                }
            }
            return;
        }

        // Check if module is available
        if (!CacheControl) {
            const p = document.createElement("p");
            p.className = "gl-cache-modal__placeholder";
            p.textContent = t("storage.notif.offline.unavailable");
            body.appendChild(p);
            Log.warn("[CacheButton.ExportLogic] CacheControl unavailable");
            return;
        }

        try {
            // Defensive: `data-initialized` can be dropped without this module clearing the
            // body (the Export tab does exactly that). Releasing a control that is not there
            // costs nothing; keeping one that is costs a listener set per round trip.
            _releaseCacheControl(body);

            // Create cache control
            const cacheControl = CacheControl.create({
                position: "topright",
                collapsed: false,
                collapsible: false,
                mode,
            });

            if (!cacheControl) {
                const p = document.createElement("p");
                p.className = "gl-cache-modal__placeholder";
                p.textContent = t("storage.notif.offline.unavailable");
                body.appendChild(p);
                return;
            }

            // S2: run the sub-modules against the real map (captured at map-ready)
            // instead of the former `tempMap` hack. onAdd builds its own container,
            // so a null map (modal opened before map-ready) stays harmless.
            const onAdd = cacheControl.onAdd;
            if (!onAdd) return;
            const realMap = ButtonControl.getMap();
            const cacheElement = onAdd.call(cacheControl, realMap);

            cacheElement.className = "gl-cache-control gl-cache-control--modal";

            const header = cacheElement.querySelector(".gl-cache-control__header");
            if (header && header instanceof HTMLElement) {
                header.style.display = "none";
            }

            const bodyContent = cacheElement.querySelector(".gl-cache-control__body");
            if (bodyContent && bodyContent instanceof HTMLElement) {
                bodyContent.style.display = "block";
            }

            // Inject into modal: clear any previous content (e.g. Export tab),
            // then attach the freshly built cache control. Without this append the
            // Import tab stays blank — the control is built but never mounted.
            DOMSecurity.clearElementFast(body);
            body.appendChild(cacheElement);
            body.setAttribute("data-initialized", "true");
            body.setAttribute("data-mode", mode);

            // Store control reference for future updates
            (body as HTMLElement & { _cacheControl?: unknown })._cacheControl = cacheControl;

            Log.info("[CacheButton.ExportLogic] Cache control initialized in modal");
        } catch (err) {
            Log.error("[CacheButton.ExportLogic] Error during cache control initialization:", err);

            // Use textContent for error message (sanitized)
            DOMSecurity.clearElementFast(body);

            const errorP = document.createElement("p");
            errorP.className = "gl-cache-modal__placeholder gl-cache-modal__placeholder--error";
            errorP.textContent = `${t("storage.download.error")} : ${errorMessage(err)}`;
            body.appendChild(errorP);
        }
    },

    /**
     * Initialize export content (Export tab)
     */
    initializeExportContent() {
        const body = document.getElementById("gl-cache-modal-body");
        if (!body) return;

        // Reset content — the OLD control first, or its listeners outlive its DOM.
        _releaseCacheControl(body);
        body.removeAttribute("data-initialized");
        DOMSecurity.clearElementFast(body);

        // Create export interface
        const exportContainer = document.createElement("div");
        exportContainer.className = "gl-cache-export";

        // Header
        const header = document.createElement("div");
        header.className = "gl-cache-export__header";

        const h3 = document.createElement("h3");
        h3.className = "gl-cache-export__title";

        setGlyphText(h3, "📤", t("storage.export.title"));
        header.appendChild(h3);

        const p = document.createElement("p");
        p.className = "gl-cache-export__subtitle";

        p.textContent = t("storage.export.hint");
        header.appendChild(p);

        exportContainer.appendChild(header);

        // Stats
        const stats = document.createElement("div");
        stats.className = "gl-cache-export__stats";
        exportContainer.appendChild(stats);

        // POI synchronisation — the real section, owned by SyncManager: pending
        // operations broken down by kind, and the sync button.
        //
        // ⚠️ PLUGINS S7 — this replaces an ad-hoc sync block that used to live in
        // the callback below (a title, a button and a caution line): a second,
        // thinner implementation of the same feature. The real one was built by the
        // CacheControl and then DELETED from the Import tab, so its backups list had
        // never been reachable. Mounting it here is what makes CDC §1.7 ("Liste des
        // sauvegardes disponibles avec bouton de restauration") true.
        //
        // ⚠️ Mounted SYNCHRONOUSLY, outside `getPendingPOIs()`. That read goes
        // through `ensureEngineReady()`, which waits several seconds for an engine that
        // does not come — and nothing inside the callback renders meanwhile. The section owns its own state via
        // `updateStatus()` and has no business waiting on a POI count.
        SyncManager.mount(exportContainer, {
            // A sync empties the queue: the count and the actions are stale the
            // moment it succeeds.
            onSynced: () => this.initializeExportContent(),
        });

        body.appendChild(exportContainer);

        // Fetch stored POIs
        ensureEngineReady()
            .then((isReady) => (isReady ? this.getPendingPOIs() : null))
            .then((pois: unknown) => {
                if (pois === null) {
                    // No engine, no queue: neither « 0 » nor « up to date » would be a reading,
                    // and the section below would offer to send what nothing holds.
                    _sayNoEngine(stats);
                    exportContainer.querySelector(".gl-cache-sync")?.remove();
                    // An engine that was only late: the tab, if it is still open, reads the queue.
                    void StorageContract.whenReady().then(() => {
                        if (exportContainer.isConnected) this.initializeExportContent();
                    });
                    return;
                }
                const count = Array.isArray(pois) ? pois.length : 0;

                // Build stats with createElement
                const statsContainer = document.createElement("div");
                statsContainer.className = "gl-cache-export__stats-row";

                const emoji = document.createElement("span");
                emoji.className = "gl-cache-export__stats-icon";

                emoji.textContent = "📊";
                emoji.setAttribute("aria-hidden", "true");
                statsContainer.appendChild(emoji);

                const statsText = document.createElement("div");
                const countDiv = document.createElement("div");
                countDiv.className = "gl-cache-export__stats-count";

                countDiv.textContent = String(count);
                statsText.appendChild(countDiv);

                const labelDiv = document.createElement("div");
                labelDiv.className = "gl-cache-export__stats-label";

                labelDiv.textContent = t("storage.export.pending");
                statsText.appendChild(labelDiv);

                statsContainer.appendChild(statsText);
                stats.appendChild(statsContainer);

                // Action buttons
                if (count > 0) {
                    const actions = document.createElement("div");
                    actions.className = "gl-cache-export__actions";

                    // Export JSON button
                    const exportJsonBtn = document.createElement("button");
                    exportJsonBtn.className = "gl-cache-export__btn gl-cache-export__btn--primary";
                    exportJsonBtn.type = "button";
                    setGlyphText(exportJsonBtn, "📥", t("storage.export.json"));
                    exportJsonBtn.onclick = () => this.exportPOIsAsJSON(pois as unknown[]);
                    actions.appendChild(exportJsonBtn);

                    // Copy to clipboard button
                    const copyBtn = document.createElement("button");
                    copyBtn.className = "gl-cache-export__btn gl-cache-export__btn--secondary";
                    copyBtn.type = "button";
                    setGlyphText(copyBtn, "📋", t("storage.export.copy"));
                    copyBtn.onclick = () => this.copyPOIsToClipboard(pois as unknown[]);
                    actions.appendChild(copyBtn);

                    // Clear cache button
                    const clearBtn = document.createElement("button");
                    clearBtn.className = "gl-cache-export__btn gl-cache-export__btn--danger";
                    clearBtn.type = "button";
                    setGlyphText(clearBtn, "🗑️", t("storage.download.clearBtn"));
                    clearBtn.onclick = () => this.clearLocalPOIs();
                    actions.appendChild(clearBtn);

                    exportContainer.appendChild(actions);
                } else {
                    const emptyState = document.createElement("div");
                    emptyState.className = "gl-cache-export__empty";

                    const emptyIcon = document.createElement("div");
                    emptyIcon.className = "gl-cache-export__empty-icon";

                    emptyIcon.textContent = "📭";
                    emptyIcon.setAttribute("aria-hidden", "true");
                    emptyState.appendChild(emptyIcon);

                    const emptyText = document.createElement("p");
                    emptyText.textContent = t("storage.sync.upToDate");
                    emptyState.appendChild(emptyText);

                    exportContainer.appendChild(emptyState);
                }
            })
            .catch((e: unknown) => {
                // 🛑 A queue that could not be read is not an empty one: neither « 0 » nor
                // « up to date », but a failure, said. Captures may be waiting behind it.
                Log.error("[CacheButton.ExportLogic] Failed to read pending POIs:", e);
                const failure = document.createElement("p");
                failure.className =
                    "gl-cache-modal__placeholder gl-cache-modal__placeholder--error";
                failure.setAttribute("role", "status");
                setGlyphText(failure, "❌", t("storage.export.unread"));
                stats.appendChild(failure);
            });
    },

    /**
     * Get pending POIs from IndexedDB
     * @returns {Promise<Array>} List of POIs — empty without an offline engine: there is no
     *   queue to read then.
     * @throws When the queue cannot be read — never answered as an empty list.
     */
    async getPendingPOIs() {
        // 🛑 THIS FILTER READ A VOCABULARY NOBODY WRITES ANY MORE, SO THE EXPORT
        // RETURNED NOTHING. It kept `entry.type === "add_poi" || "update_poi"` on
        // `getPendingSyncQueue()`. Since the writers moved, `addpoi` and `editor`
        // both go through `Storage.applyEdit()` → outbox, and nothing writes those
        // types into `sync_queue` any more: the export produced an empty list,
        // silently, while the real captures slept in the outbox.
        //
        // ⚠️ The second filter (`status !== "synced"`) was there and it was RIGHT —
        // but it came AFTER a type filter that had already discarded everything. A
        // correct predicate placed behind a dead one never runs, and nothing flags
        // it.
        //
        // The export's question is no longer "which POIs" but "what WORK is still
        // owed to the server" — the outbox knows, and the core joins it to its
        // entity.
        if (!(await ensureEngineReady())) return [];
        const db = StorageContract.DB;
        if (!db) throw new Error("The offline database is not available");
        // 🛑 EVERY profile's work: an export exists to get everything out, and a capture
        // left by another profile has no other way out from this one.
        const pending = await db.listPendingEdits({ allProfiles: true });
        return pending.map((edit) => ({
            ...(edit.feature && typeof edit.feature === "object"
                ? ((edit.feature as { properties?: Record<string, unknown> }).properties ?? {})
                : {}),
            _syncOperation: edit.kind,
            _syncStatus: edit.state,
            _syncQueueId: edit.entryId,
            _syncTimestamp: edit.createdAt,
            _layerId: edit.layerId,
            _localId: edit.localId,
            // Whose capture it is: the export holds every profile's, and a layer id
            // alone does not say which one it was captured under.
            _profileId: edit.profileId ?? null,
            // The geometry goes along: an export of field captures rendering
            // them position-less would not be a backup — already fixed once for
            // the attribute payload.
            _geometry: (edit.feature as { geometry?: unknown } | null)?.geometry ?? null,
        }));
    },

    /**
     * Export POIs as JSON file
     * @param {Array} pois - List of POIs
     */
    exportPOIsAsJSON(pois: unknown[]) {
        try {
            const dataStr = JSON.stringify(pois, null, 2);
            const dataBlob = new Blob([dataStr], { type: "application/json" });
            const url = URL.createObjectURL(dataBlob);

            const link = document.createElement("a");
            link.href = url;
            link.download = `geoleaf-pois-export-${new Date().toISOString().split("T")[0]}.json`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);

            Log.info("[CacheButton.ExportLogic] JSON export successful:", pois.length, "POIs");
            getUINotifications()?.success(
                `${t("storage.notif.export.success")} (${pois.length})`,
                4000
            );
        } catch (error) {
            Log.error("Error during JSON export:", error);
            getUINotifications()?.error(
                `${t("storage.notif.export.error")}: ${errorMessage(error)}`,
                5000
            );
        }
    },

    /**
     * Copy POIs to clipboard
     * @param {Array} pois - List of POIs
     */
    async copyPOIsToClipboard(pois: unknown[]) {
        try {
            const dataStr = JSON.stringify(pois, null, 2);
            await navigator.clipboard.writeText(dataStr);

            Log.info("[CacheButton.ExportLogic] Clipboard copy successful:", pois.length, "POIs");
            getUINotifications()?.success(
                `${t("storage.notif.clipboard.success")} (${pois.length})`,
                3000
            );
        } catch (error) {
            Log.error("Error during copy:", error);
            getUINotifications()?.error(
                `${t("storage.notif.clipboard.error")}: ${errorMessage(error)}`,
                5000
            );
        }
    },

    /**
     * Clear local POI cache
     */
    async clearLocalPOIs() {
        // 🛑 THIS GESTURE CHANGED TARGET, AND THAT IS THE HEART OF THE FIX. It
        // deleted `sync_queue` entries filtered on `entry.type`, WITHOUT ever
        // reading `entry.status`: a never-pushed capture was destroyed on the same
        // footing as a synchronised entry. Then the writers moved to the outbox,
        // and the same filter started deleting nothing at all — the defect went
        // from "it destroys too much" to "it does nothing any more", with nothing
        // turning red.
        //
        // The split is now clean: the `features` store IS the cache (every
        // `synced` entity re-pulls via `pullLayer()`), and the outbox IS the work,
        // which has no other copy. A button announcing "clear the cache" thus
        // touches only the former — and it ANNOUNCES what it preserves, because a
        // displayed tally is a testable assertion where a silent filter
        // re-deletes itself at the next refactor.
        if (!(await ensureEngineReady())) return;

        // « ? » and not 0 when the count cannot be read: the question names the captures kept.
        let cached = "?";
        let pending = "?";
        try {
            const stats = await StorageContract.getStats();
            cached = String(stats?.features?.count ?? "?");
            pending = String(stats?.outbox?.count ?? "?");
        } catch (error) {
            Log.error("[CacheButton.ExportLogic] Failed to count before purge:", error);
        }

        const ok = await confirmDialog({
            // ⚠️ The original confirmation spoke of "clearing the local POI cache"
            // without saying what it destroyed — CACHE vocabulary, i.e.
            // re-downloadable data, applied to field work. The tally lifts exactly
            // that ambiguity, and the measured target finally makes it true.
            message: `${t("storage.confirm.clearPois.message")}\n\n${t(
                "storage.confirm.clearPois.detail"
            )
                .replace("{cached}", cached)
                .replace("{pending}", pending)}`,
            confirmLabel: t("storage.btn.delete"),
            cancelLabel: t("storage.btn.cancel"),
            destructive: true,
        });
        if (!ok) return;

        try {
            const db = StorageContract.DB;
            if (!db) throw new Error("The offline engine is not available");
            const { removed, preserved } = await db.purgeCachedFeatures();

            if (Log) {
                Log.info(
                    `[CacheButton.ExportLogic] Cache purged — ${removed} removed, ${preserved} preserved`
                );
            }
            getUINotifications()?.success(
                `${t("storage.notif.clearPois.success")} (${removed})`,
                3000
            );

            // Refresh display
            this.initializeExportContent();
        } catch (error) {
            Log.error("Error clearing cache:", error);
            getUINotifications()?.error(
                `${t("storage.notif.clearPois.error")}: ${errorMessage(error)}`,
                5000
            );
        }
    },
};

// ── ESM Export ──
export { ExportLogic };

Log.info("[CacheButton.ExportLogic] Module loaded");
