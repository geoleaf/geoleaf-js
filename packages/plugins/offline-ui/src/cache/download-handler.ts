/*!
 * @geoleaf-plugins/offline-ui
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description Cache download and clear management
 */

import { formatSize } from "../utils/size-format.js";
import {
    Log,
    errorMessage,
    coreConfigGet,
    getUINotifications,
    confirmDialog,
    tLabel as t,
} from "@geoleaf/host-runtime";
import { StorageContract, requireCacheManager } from "../shared/storage-contract.js";
import { hideProgressBarLater, showProgressBar } from "./progress-bar.js";
import { LayerSelectorCore } from "./layer-selector/core.js";
// Mounts `refreshCacheIcons` on the selector this handler refreshes.
import "./layer-selector/selection-cache.js";
import { ensureEngineReady } from "../core/engine-ready.js";
import { toMB, toGB } from "../utils/core-utils.js";
import { setGlyphText } from "../ui/glyph-text.js";
import { counted } from "../utils/count-label.js";

/**
 * The core accessors return an EMPTY STRING when no core is on the page, which
 * `??` does not catch — only `||` does. Every call site goes through these two
 * helpers so the guard cannot be forgotten at one of them.
 */
const _mb = (bytes: number): string => toMB(bytes) || (bytes / 1024 / 1024).toFixed(1);
const _gb = (bytes: number): string => toGB(bytes) || (bytes / 1024 / 1024 / 1024).toFixed(2);

/**
 * @class DownloadHandler
 * @description Cache download and clear handler
 */
interface DownloadHandlerElements {
    progressEl: HTMLElement;
    progressFill: HTMLElement;
    progressText: HTMLElement;
    downloadBtn: HTMLButtonElement;
    /** `null` in the simple body, which builds no purge button. */
    clearBtn: HTMLButtonElement | null;
}

/**
 * The origins a download left out because the origin rule refused them, each once.
 *
 * @param result - What `CacheManager.cacheProfile` resolved with.
 * @returns the origins, in the order the core met them; empty on an older core, which only
 *   logged them.
 */
function _refusedOrigins(result: unknown): string[] {
    const list = (result as { preparation?: { refusedOrigins?: unknown } } | null)?.preparation
        ?.refusedOrigins;
    if (!Array.isArray(list)) return [];
    const origins = list
        .map((entry: unknown) => (entry as { origin?: unknown } | null)?.origin)
        .filter((origin): origin is string => typeof origin === "string" && origin !== "");
    return [...new Set(origins)];
}

/**
 * How many zoom levels the core's preparation skipped — too many tiles at that zoom. Kept by the
 * core in its result (`preparation.skippedZooms`), and said: a « profile downloaded » over levels
 * left out reads as a complete zone.
 */
function _skippedZoomCount(result: unknown): number {
    const list = (result as { preparation?: { skippedZooms?: unknown } } | null)?.preparation
        ?.skippedZooms;
    if (!Array.isArray(list)) return 0;
    const zooms = list
        .map((entry: unknown) => (entry as { zoom?: unknown } | null)?.zoom)
        .filter((z): z is number => typeof z === "number");
    return new Set(zooms).size;
}

/** One progress tick emitted by `CacheManager.cacheProfile`. */
interface DownloadProgress {
    percentage?: number;
    current?: number;
    total?: number;
    downloadedSize?: number;
    estimatedTotalSize?: number;
}

const DownloadHandler = {
    _control: null as { _updateStatus?: () => Promise<void> } | null,
    _progressEl: null as HTMLElement | null,
    _progressFill: null as HTMLElement | null,
    _progressText: null as HTMLElement | null,
    _downloadBtn: null as HTMLButtonElement | null,
    _clearBtn: null as HTMLButtonElement | null,

    init(control: { _updateStatus?: () => Promise<void> }, elements: DownloadHandlerElements) {
        this._control = control;
        this._progressEl = elements.progressEl;
        this._progressFill = elements.progressFill;
        this._progressText = elements.progressText;
        this._downloadBtn = elements.downloadBtn;
        this._clearBtn = elements.clearBtn;

        Log.debug("[DownloadHandler] Module initialized");
    },

    /**
     * Handles profile download
     */
    handleDownload: async function () {
        // Defer until the in-core offline engine is ready (loaded + IndexedDB open).
        // When offline is disabled the engine never loads → inform instead of hanging.
        if (!(await ensureEngineReady())) {
            getUINotifications()?.error(t("storage.notif.offline.unavailable"), 5000);
            return;
        }

        const profileId = coreConfigGet("data.activeProfile", "") as string;
        if (!profileId) {
            getUINotifications()?.error(t("storage.notif.noProfile"), 3000);
            return;
        }

        try {
            await this._awaitDeferredSave();

            // Load selection and total size
            const selection = await this._loadSelection(profileId);
            if (!(await this._confirmNoLayer(selection))) return;
            const totalSize = Number(
                (selection as { totalEstimatedSize?: number })?.totalEstimatedSize ?? 0
            );
            if (!(await this._checkQuota(totalSize))) return;

            this._announceStart(profileId, totalSize);
            await this._download(profileId, selection);
            await this._settleAfterDownload();
        } catch (error: unknown) {
            this._showDownloadFailure(error);
        } finally {
            this._restoreDownloadButton();
        }
    },

    /** Hands the download button back, with its resting label. */
    _restoreDownloadButton(): void {
        const wasDownloading = LayerSelectorCore._isDownloading;
        LayerSelectorCore._isDownloading = false;
        if (!this._downloadBtn) return;
        this._downloadBtn.disabled = false;
        const label = this._downloadBtn.querySelector(".gl-btn__text");
        if (label) label.textContent = t("storage.download.btn");
        // What the selection became meanwhile may no longer fit: the button says so again.
        if (wasDownloading) void LayerSelectorCore.updateWarning();
    },

    /**
     * Waits for a choice made while the table was filling to be saved: the download reads what
     * that save writes, not the selection of before.
     */
    async _awaitDeferredSave(): Promise<void> {
        if (!LayerSelectorCore._deferredSave) return;
        // Said on the button: on a slow profile this wait lasts, and a greyed button
        // alone does not say what it waits for.
        const label = this._downloadBtn?.querySelector(".gl-btn__text");
        if (this._downloadBtn) this._downloadBtn.disabled = true;
        if (label) label.textContent = t("storage.download.loadingList");
        await LayerSelectorCore._deferredSave;
        if (this._downloadBtn) this._downloadBtn.disabled = false;
        if (label) label.textContent = t("storage.download.btn");
    },

    /**
     * Puts the control in its « downloading » state: button disabled, bar shown, size said.
     *
     * @param profileId - The profile being downloaded, for the log line.
     * @param totalSize - Estimated size of the selection, in bytes.
     */
    _announceStart(profileId: string, totalSize: number): void {
        LayerSelectorCore._isDownloading = true;
        // Guarded, not asserted: every other reference of this handler is, and an element a
        // body did not build must not turn a download into « Cannot set properties of null ».
        if (this._downloadBtn) this._downloadBtn.disabled = true;
        const btnText = this._downloadBtn?.querySelector(".gl-btn__text");
        if (btnText) btnText.textContent = t("storage.download.inProgress");
        showProgressBar(this._progressEl, this._progressFill);
        if (this._progressText)
            this._progressText.textContent = `${t("storage.download.inProgress")} ${formatSize(totalSize, 1)}`;

        Log.info(
            `[DownloadHandler] Starting download for profile: ${profileId} (${_mb(totalSize)} MB)`
        );
    },

    /**
     * Runs the download and announces its success.
     *
     * @param profileId - The profile to cache.
     * @param selection - The saved selection of layers and basemaps.
     * @throws When the cache manager resolves with an `error` — which is not a download.
     */
    async _download(profileId: string, selection: unknown): Promise<void> {
        const result = await requireCacheManager().cacheProfile(profileId, {
            onProgress: (progress: DownloadProgress) => this._updateProgressUI(progress),
            selection: selection,
        });

        // A result carrying `error` is not a download: a second click while one is still
        // finishing, a cache switched off. It joins the failure branch of the caller instead
        // of being announced — "0 resources", then "profile downloaded: 0 B".
        const failure = (result as { error?: unknown }).error;
        if (typeof failure === "string" && failure) throw new Error(failure);

        // 🛑 A stopped download is not announced as a success. « Stop » already said so:
        // on `geoleaf:cache:cancelled` the control showed "stopped" and handed the button
        // back. A success announced here, once `cacheProfile` resolved, contradicted it.
        if ((result as { cancelled?: boolean }).cancelled !== true) {
            this._showDownloadSuccess(result);
        }
    },

    /** Lets IndexedDB settle, then refreshes the status line and the « Cache » column. */
    async _settleAfterDownload(): Promise<void> {
        await new Promise((resolve) => setTimeout(resolve, 500));

        // Update status via parent control
        if (this._control && this._control._updateStatus) {
            await this._control._updateStatus();
        }

        await this._refreshCacheIcons();
    },

    /**
     * Says a failed download: in the log, under the bar and in a notice.
     *
     * @param error - What the download threw.
     */
    _showDownloadFailure(error: unknown): void {
        const errorMsg = this._formatDownloadError(error);

        Log.error(`[DownloadHandler] Download failed: ${errorMsg}`);

        if (this._progressText)
            setGlyphText(this._progressText, "❌", `${t("storage.download.error")} : ${errorMsg}`);

        getUINotifications()?.error(`${t("storage.notif.download.error")} : ${errorMsg}`, 5000);

        hideProgressBarLater(this._progressEl, this._progressFill, 3000);
    },

    /**
     * Re-reads the manifest into the « Cache » column of the window's layer table.
     *
     * 🛑 The plugin's OWN selector, called directly: the core wires `Cache` with its `Storage`
     * alone, so a refresh routed through the cache namespace was skipped without a word — every
     * row kept its ✗ until the window reopened.
     */
    async _refreshCacheIcons(): Promise<void> {
        await LayerSelectorCore.refreshCacheIcons();
    },

    /**
     * Shows a completed download: the bar at 100 %, the resource count, a success notice.
     *
     * @param result - What `CacheManager.cacheProfile` resolved with.
     */
    _showDownloadSuccess(result: unknown): void {
        if (this._progressFill) this._progressFill.style.width = "100%";
        const resourceCount =
            (result as { resourcesCount?: number; total?: number; cached?: unknown[] })
                .resourcesCount ??
            (result as { total?: number }).total ??
            (result as { cached?: unknown[] }).cached?.length ??
            0;
        // Nothing left to fetch: the zone was already on the device. « 12 ressources
        // téléchargées » over a run that fetched nothing said the opposite of what happened.
        const upToDate = (result as { upToDate?: boolean }).upToDate === true;
        if (this._progressText)
            setGlyphText(
                this._progressText,
                "✅",
                upToDate
                    ? t("storage.notif.download.upToDate")
                    : `${t("storage.download.done")} : ${resourceCount}`
            );

        const sizeStr = formatSize((result as { totalSize?: number }).totalSize ?? 0);
        // 🛑 WHAT THE ORIGIN RULE LEFT OUT IS SAID, AND IT IS NOT A SUCCESS. The core keeps it
        // in its result (`preparation.refusedOrigins`, core ≥ 3.15.0); a plain "profile
        // downloaded" over a skipped basemap told the user it was prepared. Longer on screen
        // than a success: it names origins, and they have to be read.
        const refused = _refusedOrigins(result);
        if (refused.length > 0) {
            const said = counted("storage.notif.download.partial", refused.length);
            getUINotifications()?.warning(`${said} (${refused.join(", ")}) — ${sizeStr}`, 9000);
        } else if (_skippedZoomCount(result) > 0) {
            const said = counted("storage.notif.download.skippedZooms", _skippedZoomCount(result));
            getUINotifications()?.warning(`${said} — ${sizeStr}`, 9000);
        } else {
            const said = upToDate
                ? t("storage.notif.download.upToDate")
                : t("storage.notif.download.success");
            getUINotifications()?.success(`${said} : ${sizeStr}`, 4000);
        }

        hideProgressBarLater(this._progressEl, this._progressFill, 3000);
    },

    /**
     * Handles cache clear
     */
    handleClear: async function () {
        // Defer until the engine is ready; no-op when offline is disabled.
        if (!(await ensureEngineReady())) {
            return;
        }

        const profileId = coreConfigGet("data.activeProfile", "") as string;
        if (!profileId) {
            return;
        }

        // Confirmation
        const ok = await confirmDialog({
            message: t("storage.confirm.deleteCache.message"),
            confirmLabel: t("storage.btn.delete"),
            cancelLabel: t("storage.btn.cancel"),
            destructive: true,
        });
        if (!ok) return;

        try {
            if (this._clearBtn) this._clearBtn.disabled = true;
            if (this._downloadBtn) this._downloadBtn.disabled = true;
            const clearBtnText = this._clearBtn?.querySelector(".gl-btn__text");
            if (clearBtnText) clearBtnText.textContent = t("storage.download.clearing");

            showProgressBar(this._progressEl, this._progressFill);
            if (this._progressText) this._progressText.textContent = t("storage.download.deleting");

            Log.info(`[DownloadHandler] Clearing cache for profile: ${profileId}`);

            const deleted = await requireCacheManager().clearCache(profileId);

            getUINotifications()?.success(
                `${t("storage.notif.clear.success")} : ${deleted} ${t("storage.notif.resourcesDeleted")}`,
                3000
            );

            // Update status via parent control
            if (this._control && this._control._updateStatus) {
                await this._control._updateStatus();
            }

            await this._refreshCacheIcons();
        } catch (error: unknown) {
            Log.error(`[DownloadHandler] Clear failed: ${errorMessage(error)}`);

            getUINotifications()?.error(
                `${t("storage.notif.clear.error")} : ${errorMessage(error)}`,
                5000
            );
        } finally {
            const clearBtnText = this._clearBtn?.querySelector(".gl-btn__text");
            if (clearBtnText) clearBtnText.textContent = t("storage.download.clearBtn");
            if (this._downloadBtn) this._downloadBtn.disabled = false;

            hideProgressBarLater(this._progressEl, this._progressFill, 2000);
        }
    },

    /**
     * A selection with no layer prepares none: said before the download, never after — but only
     * when that empty list was a CHOICE. A profile with no layer to prepare saves `layers: []`
     * too, and asking there, at every download, named a choice nobody had.
     *
     * @returns `true` to proceed — the selection holds a layer, none was ever saved (every layer
     *   is then prepared), the profile has no layer that can be prepared, or the user confirmed.
     * @private
     */
    async _confirmNoLayer(selection: Record<string, unknown> | null): Promise<boolean> {
        const layers = selection?.layers;
        if (!Array.isArray(layers) || layers.length > 0) return true;
        if (!(await this._hasPreparableLayer())) return true;
        return confirmDialog({
            message: t("storage.confirm.noLayer.message"),
            confirmLabel: t("storage.btn.confirm"),
            cancelLabel: t("storage.btn.cancel"),
        });
    },

    /**
     * Whether the window's layer table offers at least one layer to prepare: an enabled box.
     *
     * Both modes build that table — hidden in the simple one — so one reading serves both. It
     * is read once whole: a table still filling is waited for. A table that could not load, or
     * none at all, says nothing about the profile, and the answer is then `true`: the question
     * stays asked, as before.
     *
     * @returns `false` only when the whole table holds no enabled layer box.
     * @private
     */
    async _hasPreparableLayer(): Promise<boolean> {
        const fill = LayerSelectorCore._fill;
        if (fill && !(await fill.done)) return true;
        const table = LayerSelectorCore._layersContent;
        if (!table) return true;
        return table.querySelector("input[data-layer-id]:not(:disabled)") !== null;
    },

    /**
     * Verifies the browser has room for the download.
     *
     * @returns `true` to proceed. `false` means the user was told why not and
     * the download must be abandoned — a quota that cannot be read is NOT a
     * refusal, the download proceeds and fails later if it really does not fit.
     * @private
     */
    async _checkQuota(totalSize: number): Promise<boolean> {
        // ⚠️ Read RAW rather than through `StorageContract.CacheManager.getStorageQuota()`,
        // which this package already uses elsewhere — and the reason is the `null` below, not
        // an oversight. That reader returns zeros when the browser cannot answer, which is
        // indistinguishable from "quota nought". Here the two must stay apart: an unreadable
        // quota proceeds, a quota of zero refuses. Routing this through it would turn every
        // unreadable quota into a refused download.
        //
        // 🛑 And the measurement is ORIGIN-WIDE in every one of these readers: `availableSpace`
        // below is what the whole origin has left, not what this cache may claim.
        let quotaInfo: StorageEstimate | null = null;
        try {
            if (navigator.storage && navigator.storage.estimate) {
                quotaInfo = await navigator.storage.estimate();
            }
        } catch (e) {
            console.warn("[DownloadHandler] Could not get storage quota:", e);
        }
        if (!quotaInfo) return true;

        const availableSpace = (quotaInfo.quota ?? 0) - (quotaInfo.usage ?? 0);
        if (totalSize <= availableSpace) return true;

        const totalSizeGB = _gb(totalSize);
        const availableGB = _gb(availableSpace);
        const shortageGB = _gb(totalSize - availableSpace);

        getUINotifications()?.error(
            `${t("storage.notif.disk.insufficient")} — ` +
                `${availableGB} GB / ${totalSizeGB} GB (−${shortageGB} GB)`,
            6000
        );
        Log.error(
            `[DownloadHandler] Insufficient storage: needs ${totalSizeGB} GB, available ${availableGB} GB`
        );
        return false;
    },

    /**
     * Reflects one progress tick on the bar and its label.
     * @private
     */
    _updateProgressUI(progress: DownloadProgress): void {
        const percentage = progress.percentage ?? 0;
        const current = progress.current ?? 0;
        const total = progress.total ?? 0;

        if (this._progressFill) this._progressFill.style.width = `${percentage}%`;
        if (!this._progressText) return;

        const pct = Number(percentage).toFixed(0);
        if (progress.downloadedSize != null && progress.estimatedTotalSize != null) {
            // `formatSize` writes the unit of the active language (Mo, MB…) — a bare « MB »
            // was English in the six of them.
            const downloaded = formatSize(progress.downloadedSize, 1);
            const estimated = formatSize(progress.estimatedTotalSize, 1);
            this._progressText.textContent = `${t("storage.download.inProgress")} ${current}/${total} • ${downloaded} / ${estimated} (${pct}%)`;
        } else {
            this._progressText.textContent = `${t("storage.download.inProgress")} ${current}/${total} ${t("storage.download.resources")} (${pct}%)`;
        }
    },

    /**
     * Turns a download failure into a message the user can act on. The two
     * special cases are memory exhaustion, which reads as a bug unless it names
     * the profile knobs that cause it.
     * @private
     */
    _formatDownloadError(error: unknown): string {
        const err = error as Error;
        const message = err?.message;

        if (message?.includes("Maximum call stack size exceeded")) {
            return t("storage.download.err.tooLarge");
        }
        if (message?.includes("Out of memory")) {
            return t("storage.download.err.outOfMemory");
        }
        return message ?? String(error);
    },

    /**
     * Loads the layer selection from storage
     * @private
     */
    async _loadSelection(profileId: string): Promise<Record<string, unknown> | null> {
        try {
            const Storage = StorageContract.Cache?.Storage;
            if (!Storage) {
                console.warn("[DownloadHandler] Storage not available");
                return null;
            }

            const selection = await Storage.loadLayerSelection(profileId);
            return selection;
        } catch (error) {
            Log.error("[DownloadHandler] Failed to load selection:", error);
            return null;
        }
    },
};

// Exposition du module
Log.debug("[DownloadHandler] Module loaded");

export { DownloadHandler };
