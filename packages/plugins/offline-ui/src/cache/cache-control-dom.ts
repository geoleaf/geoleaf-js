/*!
 * GeoLeaf Storage - Cache Control DOM
 * DOM construction methods for CacheControl.
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import { formatSize } from "../utils/size-format.js";
import { Log, tLabel as t } from "@geoleaf/host-runtime";
import { createElement } from "../utils/dom-helpers.js";
import { buildZoneSelectionSection } from "./cache-control-zone.js";
import { buildSyncStatusBlock } from "./sync-status-block.js";
import { buildQuarantineBlock } from "./quarantine-block.js";
import { buildLogExportBlock } from "./log-export-block.js";
import { buildPreflightBlock } from "./preflight-block.js";
import { buildSimpleModeBlock } from "./simple-mode-block.js";

import type { CacheControlState } from "./cache-control-types.js";

// ─── DOM construction ────────────────────────────────────────────────

/** Builds the top-level DOM structure (header, body, toggle). */
export function buildStructure(self: CacheControlState): void {
    // Main wrapper
    const container = self._container!;
    const wrapper = createElement("div", "gl-cache-control__wrapper", container);

    // Header: title + collapse button
    const header = createElement("div", "gl-cache-control__header", wrapper);

    const titleEl = createElement("div", "gl-cache-control__title", header);
    const iconSpan = document.createElement("span");
    iconSpan.className = "gl-cache-control__icon";
    iconSpan.textContent = "\u{1F4BE}";
    iconSpan.setAttribute("aria-hidden", "true");
    const textNode = document.createTextNode(" " + t("storage.toolbar.button"));
    titleEl.appendChild(iconSpan);
    titleEl.appendChild(textNode);

    // Prevent header click events from propagating to the map
    header.addEventListener("click", (e) => e.stopPropagation());

    // Toggle button
    if (self.options.collapsible) {
        const toggleBtn = createElement("button", "gl-cache-control__toggle", header);
        self._toggleBtn = toggleBtn;
        toggleBtn.type = "button";
        toggleBtn.setAttribute("aria-label", t("storage.toolbar.button"));
        // A disclosure: it says whether the panel is open, and which element it opens.
        toggleBtn.setAttribute("aria-controls", "gl-cache-control-body");
        toggleBtn.setAttribute("aria-expanded", String(!self.options.collapsed));
        toggleBtn.textContent = "\u27F1";

        toggleBtn.addEventListener("click", (ev) => {
            ev.stopPropagation();
            self._toggleCollapsed();
        });
    }

    self._bodyEl = createElement("div", "gl-cache-control__body", wrapper);
    self._bodyEl.id = "gl-cache-control-body";

    if (self.options.collapsed && container) {
        container.classList.add("gl-cache-control--collapsed");
    }

    // Build the content
    buildContent(self);

    // Update initial status
    setTimeout(() => {
        self._updateStatus().catch((error: unknown) => {
            if (Log) Log.error("[CacheControl] Error updating initial status:", error);
        });
    }, 100);

    // Attach event listeners
    self._attachEventListeners();
}

/** Builds the cache content (status rows, layer section, sync section, actions, progress). */
function buildContent(self: CacheControlState): void {
    const bodyEl = self._bodyEl!;
    // The field window: what a technician needs to prepare a zone, and nothing that
    // administers the cache. The rest is not built — except the layer section, kept hidden,
    // because it is what writes the default selection the download and the quota check read.
    const simple = self.options.mode === "simple";
    if (simple) {
        buildSimpleModeBlock(self, bodyEl);
    } else {
        buildAdministrationBlocks(self, bodyEl);
    }

    buildLayerSelectionSection(self, bodyEl).hidden = simple;
    buildZoneSelectionSection(self, bodyEl);
    if (simple) {
        // The zoom ceiling and its note are tuning, not a choice of zone.
        for (const el of bodyEl.querySelectorAll<HTMLElement>(
            ".gl-cache-zone__row, .gl-cache-zone__note"
        )) {
            el.hidden = true;
        }
    }

    const warningSection = createElement("div", "gl-cache-warning", bodyEl);
    warningSection.id = "gl-cache-warning";
    warningSection.style.display = "none";

    const actionsSection = createElement("div", "gl-cache-actions", bodyEl);
    buildDownloadButton(self, actionsSection);
    if (!simple) buildClearButton(self, actionsSection);
    buildProgress(self, bodyEl);

    // Last: the journal of what happened, for whoever has to report it.
    if (!simple) buildLogExportBlock(bodyEl);
}

/** The sync, quarantine and pre-departure blocks, then the STATUT accordion — full mode only. */
function buildAdministrationBlocks(self: CacheControlState, bodyEl: HTMLElement): void {
    // 🛑 FIRST, so it lands ABOVE the STATUT accordion — and built here rather than inserted
    // into `#gl-cache-modal-body` from outside. Both tab initialisers call
    // `clearElementFast()` on that node, so anything posted there is wiped by the first tab
    // switch; and a round trip through Export rebuilds this body wholesale, which is exactly
    // the path a one-shot insertion would not survive.
    //
    // ⚠️ It answers a different question from the accordion below it. That one reports the
    // CACHE — profile, size, quota, what was downloaded. This one reports what has not yet
    // LEFT, which no part of this modal said without the editor plugin loaded.
    buildSyncStatusBlock(self, bodyEl);
    // What that block counts as set aside, with the two exits the core publishes.
    buildQuarantineBlock(self, bodyEl);
    // "Can I leave?" — the core's pre-departure check, next to where the device is prepared.
    buildPreflightBlock(self, bodyEl);

    const statusSection = createElement("div", "gl-cache-status", bodyEl);

    // Header with toggle button
    const statusHeader = createElement("div", "gl-cache-status__header", statusSection);

    const statusTitle = createElement("div", "gl-cache-status__title", statusHeader);
    const statusIcon = document.createElement("span");
    statusIcon.className = "gl-cache-status__icon";
    statusIcon.textContent = "\u{1F4CA}";
    statusIcon.setAttribute("aria-hidden", "true");
    const statusLabel = document.createElement("span");
    statusLabel.className = "gl-cache-status__label";
    statusLabel.textContent = t("storage.status.title");
    statusTitle.appendChild(statusIcon);
    statusTitle.appendChild(statusLabel);

    const statusToggleBtn = createElement("button", "gl-cache-status__toggle", statusHeader);
    self._statusToggleBtn = statusToggleBtn;
    statusToggleBtn.type = "button";
    statusToggleBtn.textContent = "\u25BC";
    statusToggleBtn.setAttribute("aria-label", t("storage.status.title"));
    statusToggleBtn.setAttribute("aria-controls", "gl-cache-status-info");
    statusToggleBtn.setAttribute("aria-expanded", "true");

    // Collapsible content container
    const statusInfo = createElement("div", "gl-cache-status__info", statusSection);
    statusInfo.id = "gl-cache-status-info";
    statusInfo.style.display = "block"; // Open by default

    // Status rows
    const rows = [
        { key: t("storage.status.profile"), id: "gl-cache-profile", value: "-" },
        {
            key: t("storage.status.state"),
            id: "gl-cache-state",
            value: t("storage.layers.notCached"),
        },
        { key: t("storage.layers.col.size"), id: "gl-cache-size", value: formatSize(0) },
        // "Quota" is the word in each of the six languages; the value is painted by the
        // first status update.
        { key: "Quota", id: "gl-cache-quota", value: "-" },
    ];

    interface StatusRow {
        key: string;
        id: string;
        value: string;
    }
    rows.forEach((row: StatusRow) => {
        const rowEl = createElement("div", "gl-cache-status__row", statusInfo);
        const keyEl = createElement("span", "gl-cache-status__key", rowEl);
        keyEl.textContent = `${row.key} :`;
        const valueEl = createElement("span", "gl-cache-status__value", rowEl);
        valueEl.id = row.id;
        valueEl.textContent = row.value;
    });
}

/** The download button. */
function buildDownloadButton(self: CacheControlState, actionsSection: HTMLElement): void {
    const downloadBtn = createElement(
        "button",
        "gl-btn gl-btn--primary gl-cache-btn",
        actionsSection
    );
    self._downloadBtn = downloadBtn;
    downloadBtn.id = "gl-cache-download";
    downloadBtn.title = t("storage.warn.btn.ready");
    const dlIcon = document.createElement("span");
    dlIcon.className = "gl-btn__icon";
    dlIcon.textContent = "\u2B07\uFE0F";
    dlIcon.setAttribute("aria-hidden", "true");
    const dlText = document.createElement("span");
    dlText.className = "gl-btn__text";
    dlText.textContent = t("storage.download.btn");
    downloadBtn.appendChild(dlIcon);
    downloadBtn.appendChild(dlText);
}

/** The purge button — full mode only. */
function buildClearButton(self: CacheControlState, actionsSection: HTMLElement): void {
    const clearBtn = createElement(
        "button",
        "gl-btn gl-btn--secondary gl-cache-btn",
        actionsSection
    );
    self._clearBtn = clearBtn;
    clearBtn.id = "gl-cache-clear";
    clearBtn.title = t("storage.download.clearBtn");
    clearBtn.disabled = true;
    const clearIcon = document.createElement("span");
    clearIcon.className = "gl-btn__icon";
    clearIcon.textContent = "\u{1F5D1}\uFE0F";
    clearIcon.setAttribute("aria-hidden", "true");
    const clearText = document.createElement("span");
    clearText.className = "gl-btn__text";
    clearText.textContent = t("storage.download.clearBtn");
    clearBtn.appendChild(clearIcon);
    clearBtn.appendChild(clearText);
}

/** The progress bar, its text and the stop button. */
function buildProgress(self: CacheControlState, bodyEl: HTMLElement): void {
    const progressEl = createElement("div", "gl-cache-progress", bodyEl);
    self._progressEl = progressEl;
    progressEl.id = "gl-cache-progress";
    progressEl.style.display = "none";

    // A progress bar named by its text line, which also states the value in words.
    const progressBar = createElement("div", "gl-cache-progress__bar", progressEl);
    progressBar.setAttribute("role", "progressbar");
    progressBar.setAttribute("aria-valuemin", "0");
    progressBar.setAttribute("aria-valuemax", "100");
    progressBar.setAttribute("aria-labelledby", "gl-cache-progress-text");
    const progressFill = createElement("div", "gl-cache-progress__fill", progressBar);
    self._progressFill = progressFill;
    progressFill.id = "gl-cache-progress-fill";

    const progressText = createElement("div", "gl-cache-progress__text", progressEl);
    self._progressText = progressText;
    progressText.id = "gl-cache-progress-text";
    progressText.textContent = t("storage.download.inProgress");

    const stopBtn = createElement("button", "gl-btn gl-btn--danger gl-cache-btn-stop", progressEl);
    self._stopBtn = stopBtn;
    stopBtn.id = "gl-cache-stop";
    stopBtn.title = t("storage.download.stop");
    const stopIcon = document.createElement("span");
    stopIcon.className = "gl-btn__icon";
    stopIcon.textContent = "\u23F9\uFE0F";
    stopIcon.setAttribute("aria-hidden", "true");
    const stopText = document.createElement("span");
    stopText.className = "gl-btn__text";
    stopText.textContent = t("storage.download.stop");
    stopBtn.appendChild(stopIcon);
    stopBtn.appendChild(stopText);
}

/** Builds the layer selection section (CONFIG accordion). */
function buildLayerSelectionSection(self: CacheControlState, parentEl: HTMLElement): HTMLElement {
    const layersSection = createElement("div", "gl-cache-layers", parentEl);

    // Header with CONFIG title and toggle button
    const layersHeader = createElement("div", "gl-cache-layers__header", layersSection);

    const headerTitle = createElement("div", "gl-cache-layers__title", layersHeader);
    const layerIcon = document.createElement("span");
    layerIcon.className = "gl-cache-layers__icon";
    layerIcon.textContent = "\u2699\uFE0F";
    layerIcon.setAttribute("aria-hidden", "true");
    const layerLabel = document.createElement("span");
    layerLabel.className = "gl-cache-layers__label";
    layerLabel.textContent = t("storage.config.title");
    headerTitle.appendChild(layerIcon);
    headerTitle.appendChild(layerLabel);

    const layersToggleBtn = createElement("button", "gl-cache-layers__toggle", layersHeader);
    self._layersToggleBtn = layersToggleBtn;
    layersToggleBtn.type = "button";
    layersToggleBtn.textContent = "\u25BC";
    layersToggleBtn.setAttribute("aria-label", t("storage.config.title"));
    layersToggleBtn.setAttribute("aria-controls", "gl-cache-layers-content");
    layersToggleBtn.setAttribute("aria-expanded", "true");

    // Collapsible content container
    self._layersContent = createElement("div", "gl-cache-layers__content", layersSection);
    self._layersContent.id = "gl-cache-layers-content";
    self._layersContent.style.display = "block"; // Open by default

    // Placeholder - will be populated by _populateLayerSelection
    const loading = createElement("div", "gl-cache-layers__loading", self._layersContent);
    loading.textContent = t("storage.sync.loading");
    return layersSection;
}
