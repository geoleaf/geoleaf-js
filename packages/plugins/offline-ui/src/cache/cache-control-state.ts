/*!
 * GeoLeaf Storage - Cache Control State
 * State updates, progress tracking, and delegation to external modules.
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import {
    getActiveLang,
    errorMessage,
    Log,
    coreConfigGet,
    getUINotifications,
    confirmDialog,
    tLabel as t,
} from "@geoleaf/host-runtime";
import { formatSize } from "../utils/size-format.js";
import { StorageContract } from "../shared/storage-contract.js";
import { LayerSelectorCore } from "./layer-selector/core.js";

import { setGlyphText } from "../ui/glyph-text.js";
import { hideProgressBarLater } from "./progress-bar.js";
import type {
    CacheControlState,
    CacheProgressDetail,
    PullProgressDetail,
} from "./cache-control-types.js";

const ConfigGet = { get: coreConfigGet };

// ─── Status ──────────────────────────────────────────────────────────

/** Updates cache status from CacheManager. */
export async function updateStatus(self: CacheControlState): Promise<void> {
    if (!StorageContract.isPluginLoaded() || !StorageContract.CacheManager) {
        Log.warn("[CacheControl] CacheManager not available");
        return;
    }

    try {
        const profileId = String(ConfigGet.get("data.activeProfile", "") ?? "");
        const status = (await StorageContract.CacheManager.getCacheStatus(profileId)) as {
            resourcesCount: number;
            size: number;
        } | null;
        const quota = await StorageContract.CacheManager.getStorageQuota();
        const isRefused = await StorageContract.isStorageRefused();

        // DOM elements
        const profileEl = document.getElementById("gl-cache-profile");
        const stateEl = document.getElementById("gl-cache-state");
        const sizeEl = document.getElementById("gl-cache-size");
        const quotaEl = document.getElementById("gl-cache-quota");

        if (profileEl) profileEl.textContent = profileId || "-";

        if (status && status.resourcesCount > 0) {
            if (stateEl) {
                setGlyphText(stateEl, "\u2705", t("storage.layers.cached"));
                stateEl.prepend(" ");
                stateEl.classList.add("gl-cache-state--ok");
                stateEl.classList.remove("gl-cache-state--missing");
            }
            if (sizeEl) {
                sizeEl.textContent = formatSize(status.size || 0);
            }
            if (self._clearBtn) self._clearBtn.disabled = false;
        } else {
            if (stateEl) {
                setGlyphText(stateEl, "\u274C", t("storage.layers.notCached"));
                stateEl.prepend(" ");
                stateEl.classList.add("gl-cache-state--missing");
                stateEl.classList.remove("gl-cache-state--ok");
            }
            if (sizeEl) sizeEl.textContent = formatSize(0);
            if (self._clearBtn) self._clearBtn.disabled = true;
        }

        // A quota of zero bytes is not a reading: the core's reader returns zeros when the
        // browser cannot estimate its storage (WebKit without `navigator.storage.estimate`).
        // And a refused storage has no room, whatever the browser estimates.
        if (quotaEl && isRefused) {
            quotaEl.textContent = t("storage.quota.refused");
        } else if (quotaEl && !(quota.quota > 0)) {
            quotaEl.textContent = t("storage.quota.unknown");
        } else if (quotaEl) {
            const percentage = new Intl.NumberFormat(getActiveLang() || undefined, {
                maximumFractionDigits: 1,
            }).format(quota.percentage);
            quotaEl.textContent = `${formatSize(quota.usage)} / ${formatSize(quota.quota)} (${percentage} %)`;
        }
    } catch (error) {
        Log.error(`[CacheControl] Failed to update status: ${errorMessage(error)}`);
    }

    // The pre-departure check is re-read HERE, and not on `geoleaf:cache:completed`: until core
    // 3.23.0 that event left the downloader when the resources were in, before `cacheProfile`
    // pulled the entities and wrote their state — a layer just downloaded read as never
    // downloaded. The core now emits it at the end, but this plugin also runs on older cores.
    // This update runs once `cacheProfile` has resolved, and after every other change.
    await self._refreshPreflight?.();
}

// ─── Progress ────────────────────────────────────────────────────────

/** Updates the progress bar. */
export function updateProgress(self: CacheControlState, progress: CacheProgressDetail): void {
    if (!self._progressEl || !self._progressFill || !self._progressText || !progress) return;

    const cur = progress.current ?? 0;
    const tot = progress.total ?? 1;
    let percent: number;
    if (progress.downloadedSize != null && progress.totalSize != null && progress.totalSize > 0) {
        percent = Math.round((progress.downloadedSize / progress.totalSize) * 100);
    } else {
        percent = Math.round((cur / tot) * 100);
    }
    self._progressFill.style.width = percent + "%";
    self._progressFill.parentElement?.setAttribute("aria-valuenow", String(percent));

    let text = `${cur} / ${tot} ${t("storage.download.resources")}`;

    // Append downloaded / total size
    if (progress.downloadedSize && progress.totalSize) {
        // In the active language's unit (« Mo », « MB »): a bare « MB » was written in every one.
        text += ` \u2022 ${formatSize(progress.downloadedSize, 1)}/${formatSize(progress.totalSize, 1)}`;
    }

    // Instantaneous speed
    if (progress.speed) {
        text += ` \u2022 ${formatSize(progress.speed)}/s`;
    }

    // Remaining time (with validation)
    if (progress.eta && progress.eta > 0 && progress.eta < 86400) {
        // Max 24h
    }

    self._progressText.textContent = text;
}

/**
 * Renders the SECOND phase of a download: the entities of a pulled layer.
 *
 * 🛑 **WHY A SECOND RENDERER AND NOT A REUSE OF {@link updateProgress}.** That one reads
 * `downloadedSize` / `totalSize` and falls back to `current / total` — quantities in
 * BYTES, over a set of resources whose size was estimated before the download. A feature
 * pull knows neither: it counts entities, and its denominator may not exist at all. Feeding
 * it into the byte renderer would print "3000 / 1 files".
 *
 * ⚠️ **The bar is only moved when the source served a total.** Without `numberMatched`,
 * `total` equals `current` — a ratio of 1 that would slam the bar to 100 % at the first
 * page and hold it there. The text still counts, because counting is true; the bar stays
 * where the resource phase left it.
 *
 * @param self - Shared control state.
 * @param progress - What the core reported for one page.
 */
export function updatePullProgress(self: CacheControlState, progress: PullProgressDetail): void {
    if (!self._progressEl || !self._progressFill || !self._progressText || !progress) return;

    const current = progress.current ?? 0;
    const total = progress.total ?? 0;

    if (progress.totalIsKnown && typeof progress.percentage === "number") {
        // Already scaled to 0-100 by the emitter — displayed, never recomputed.
        self._progressFill.style.width = `${progress.percentage}%`;
        self._progressFill.parentElement?.setAttribute(
            "aria-valuenow",
            String(Math.round(progress.percentage))
        );
    } else {
        // An unknown total: an indeterminate bar, which has no value to state.
        self._progressFill.parentElement?.removeAttribute("aria-valuenow");
    }

    const isOne = progress.totalIsKnown === true && total === 1;
    self._progressText.textContent = t(
        isOne ? "storage.download.pullProgress_one" : "storage.download.pullProgress"
    )
        .replace("{0}", String(progress.layerId ?? ""))
        .replace("{1}", String(current))
        .replace("{2}", progress.totalIsKnown ? String(total) : "\u2026");
}

/** Updates clear progress. */
export function updateClearProgress(self: CacheControlState, progress: CacheProgressDetail): void {
    if (!self._progressEl || !self._progressFill || !self._progressText) return;
    const cur = progress.current ?? 0;
    const tot = progress.total ?? 1;
    const percentage = (cur / tot) * 100;
    self._progressFill.style.width = percentage.toFixed(1) + "%";

    let text = `${t("storage.download.deleting")} ${cur} / ${tot} ${t("storage.download.resources")}`;
    if (percentage < 100) {
        text += ` (${percentage.toFixed(0)}%)`;
    } else {
        text = `\u2705 ${t("storage.notif.clear.success")}`;
    }

    self._progressText.textContent = text;
}

// ─── Action handlers (delegation) ───────────────────────────────────

// Download / clear / sync commands are wired directly to DownloadHandler /
// SyncManager by the assembler (cache-control.ts) — kept out of here
// so this module stays a pure status/progress view. Restore is owned by SyncManager.

/** Handles download stop. */
export function handleStop(self: CacheControlState): void {
    if (!StorageContract.isPluginLoaded() || !StorageContract.CacheManager) return;
    void confirmDialog({
        message: t("storage.confirm.stopDownload.message"),
        confirmLabel: t("storage.btn.confirm"),
        cancelLabel: t("storage.btn.cancel"),
        destructive: true,
    }).then((ok) => {
        if (!ok) return;
        try {
            // Read again, not captured above: the dialog was open in between.
            StorageContract.CacheManager?.cancelDownload();
            if (self._progressText)
                self._progressText.textContent = `\u23F9\uFE0F ${t("storage.download.stopping")}`;
        } catch (error) {
            Log.error(`[CacheControl] Failed to stop download: ${errorMessage(error)}`);
        }
    });
}

/** Handles the download cancelled event. */
export function handleCancelled(self: CacheControlState): void {
    if (self._progressText)
        self._progressText.textContent = `\u23F9\uFE0F ${t("storage.download.stopped")}`;
    // The theme's danger colour, not a literal one: `#ef4444` read 3.76:1 on a light surface.
    if (self._progressFill)
        self._progressFill.style.backgroundColor = "var(--gl-color-danger, #b91c1c)";

    if (self._downloadBtn) {
        self._downloadBtn.disabled = false;
        const textEl = self._downloadBtn.querySelector(".gl-btn__text");
        if (textEl) textEl.textContent = t("storage.download.btn");
    }

    hideProgressBarLater(self._progressEl, self._progressFill, 3000);

    self._updateStatus().catch((e: unknown) =>
        Log.error("[CacheControl] Error updating status after stop:", e)
    );
    getUINotifications()?.warning?.(t("storage.download.stopped"), 3000);
}

// Select-all handling lives in the layer-selector itself (row-rendering →
// selection-cache); the control no longer proxies it (dead path removed).

/** Populates the layer selection section. Delegates to LayerSelectorCore. */
export async function populateLayerSelection(): Promise<void> {
    if (LayerSelectorCore) {
        await LayerSelectorCore.populate();
    }
}
