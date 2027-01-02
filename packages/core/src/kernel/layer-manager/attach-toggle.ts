/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * LayerManager — Toggle Handler
 * Handles clicks on a layer's toggle button (show/hide, lazy-load, label-btn sync).
 *
 * Extracted from layer-manager/renderer.ts.
 */

import { Log } from "../../utils/log/index.js";
import { GeoJSONCore } from "../geojson/core.js";
import { announceLayerFailures, layerFailureMessage } from "../geojson/loader/load-failures.js";
import { resolveLayerLabelConfig } from "../geojson/layer-labels.js";
import { ThemeApplierCore } from "../themes/theme-applier/core.js";
import { notifyPrimitive } from "../../utils/notify/notify.primitive.js";
import { getLabel } from "../../utils/i18n/i18n.js";
import { setBusy } from "../ui/button-hold.js";
import { announce } from "../shared/live-announcer.js";

type ToggleBtn = HTMLButtonElement & { _toggleHandlerAttached?: boolean; _isToggling?: boolean };

function _stopEventPropagation(ev: Event) {
    ev.stopPropagation();
    ev.preventDefault();
}

/** The row of a layer. */
function _rowOf(itemId: string): Element | null {
    return document.querySelector(`[data-layer-id="${CSS.escape(itemId)}"]`);
}

function _findLabelBtn(layerItem: Element | null, toggleBtn: ToggleBtn): Element | null {
    if (layerItem) {
        const btn = layerItem.querySelector(".gl-layer-manager__label-toggle");
        if (btn) return btn;
    }
    if (toggleBtn.parentElement) {
        return toggleBtn.parentElement.querySelector(".gl-layer-manager__label-toggle");
    }
    return null;
}

function _enableLabelBtnIfApplicable(labelBtn: Element, itemId: string) {
    const ld =
        GeoJSONCore && typeof GeoJSONCore.getLayerById === "function"
            ? GeoJSONCore.getLayerById(itemId)
            : null;
    if (!ld) return;
    // The style's `label` object, else the definition's `labels` block — one resolver for every
    // reader: `currentStyle` is `null` when the layer's style file is missing.
    const labelEnabled = resolveLayerLabelConfig(ld)?.enabled === true;
    if (!labelEnabled) return;
    (labelBtn as HTMLButtonElement).disabled = false;
    labelBtn.classList.remove("gl-layer-manager__label-toggle--disabled");
}

function _handleLayerHide(toggleBtn: ToggleBtn, layerItem: Element | null, itemId: string) {
    GeoJSONCore.hideLayer(itemId);
    toggleBtn.setAttribute("aria-pressed", "false");
    toggleBtn.classList.remove("gl-layer-manager__item-toggle--on");
    if (layerItem) layerItem.classList.add("gl-layer--hidden");
    const labelBtn = _findLabelBtn(layerItem, toggleBtn);
    if (labelBtn) {
        (labelBtn as HTMLButtonElement).disabled = true;
        labelBtn.classList.add("gl-layer-manager__label-toggle--disabled");
        labelBtn.classList.remove("gl-layer-manager__label-toggle--on");
        labelBtn.setAttribute("aria-pressed", "false");
    } else {
        Log.warn("[LayerManager] Label button NOT FOUND for deactivation:", itemId);
    }
}

function _handleLayerShow(toggleBtn: ToggleBtn, layerItem: Element | null, itemId: string) {
    GeoJSONCore.showLayer(itemId);
    toggleBtn.setAttribute("aria-pressed", "true");
    toggleBtn.classList.add("gl-layer-manager__item-toggle--on");
    if (layerItem) layerItem.classList.remove("gl-layer--hidden");
    const labelBtn = _findLabelBtn(layerItem, toggleBtn);
    if (labelBtn) {
        _enableLabelBtnIfApplicable(labelBtn, itemId);
    }
}

/**
 * Tells the user that a layer could not be loaded, by the label the manager shows for it.
 * The button stays off: without this, the click looked ignored.
 */
function _notifyLoadFailed(toggleBtn: ToggleBtn, itemId: string) {
    notifyPrimitive.notify(layerFailureMessage(itemId, _layerLabel(toggleBtn, itemId)), "error");
}

/** The label the manager shows for the layer, else its id. */
function _layerLabel(toggleBtn: ToggleBtn, itemId: string): string {
    const item = toggleBtn.closest("[data-layer-id]");
    return item?.querySelector(".gl-layer-manager__label")?.textContent?.trim() || itemId;
}

/**
 * Says a lazy load in the polite region, under one key per layer so the end replaces the
 * start instead of piling up. `aria-busy` alone is read by almost no screen reader: the load
 * used to start and end in silence.
 */
function _announceLoad(toggleBtn: ToggleBtn, itemId: string, phase: "loading" | "loaded") {
    // Literal keys, so the dictionary gate sees them.
    const key = phase === "loading" ? "aria.layer.loading" : "aria.layer.loaded";
    announce(getLabel(key, _layerLabel(toggleBtn, itemId)), {
        key: `layer-load:${itemId}`,
    });
}

function _afterLazyLoadSuccess(toggleBtn: ToggleBtn, itemId: string, loadedLayer: unknown) {
    toggleBtn.classList.remove("gl-layer-manager__item-toggle--loading");
    setBusy(toggleBtn, false);
    if (!loadedLayer) {
        Log.warn("[LayerManager] Layer loading failed:", itemId);
        _notifyLoadFailed(toggleBtn, itemId);
        return;
    }
    Log.info("[LayerManager] Layer loaded successfully:", itemId);
    _announceLoad(toggleBtn, itemId, "loaded");
    // Loaded, but perhaps without the values of its joined table.
    announceLayerFailures([itemId]);
    // A plugin-backed layer is drawn by its plugin, visible, and never enters the GeoJSON
    // registry: `showLayer` would only log « layer not found » for it.
    if (GeoJSONCore.getLayerById(itemId)) GeoJSONCore.showLayer(itemId);
    toggleBtn.setAttribute("aria-pressed", "true");
    toggleBtn.classList.add("gl-layer-manager__item-toggle--on");
    const layerItem = _rowOf(itemId);
    if (layerItem) layerItem.classList.remove("gl-layer--hidden");
    const labelBtn = _findLabelBtn(layerItem, toggleBtn);
    if (labelBtn) _enableLabelBtnIfApplicable(labelBtn, itemId);
}

function _handleLazyLoad(toggleBtn: ToggleBtn, itemId: string) {
    Log.info("[LayerManager] Layer not loaded, loading on demand:", itemId);
    toggleBtn.classList.add("gl-layer-manager__item-toggle--loading");
    // Busy, never `disabled`: the user has just pressed this button, and a focused button that
    // becomes disabled drops the focus to <body> — the list lost its place on every lazy load.
    setBusy(toggleBtn, true);
    _announceLoad(toggleBtn, itemId, "loading");
    const loader =
        ThemeApplierCore && typeof ThemeApplierCore._loadLayerFromProfile === "function"
            ? ThemeApplierCore._loadLayerFromProfile
            : null;
    if (!loader) {
        toggleBtn.classList.remove("gl-layer-manager__item-toggle--loading");
        setBusy(toggleBtn, false);
        Log.warn("[LayerManager] ThemeApplierCore not available for loading:", itemId);
        return;
    }
    loader
        .call(ThemeApplierCore, itemId)
        .then((loadedLayer: unknown) => {
            _afterLazyLoadSuccess(toggleBtn, itemId, loadedLayer);
        })
        .catch((err: unknown) => {
            toggleBtn.classList.remove("gl-layer-manager__item-toggle--loading");
            setBusy(toggleBtn, false);
            Log.error("[LayerManager] Error loading layer:", itemId, err);
            _notifyLoadFailed(toggleBtn, itemId);
        });
}

/**
 * Attaches the toggle handler to a layer.
 * @param toggleBtn - Le button HTML
 * @param itemId - The layer identifier
 * @param checkVisibility - Injected visibility-check callback (avoids a circular dependency)
 */
function attachToggleHandler(
    toggleBtn: ToggleBtn,
    itemId: string,
    checkVisibility: (id: string) => boolean
) {
    // GUARD: bail out when a handler is already attached
    if (toggleBtn._toggleHandlerAttached) {
        return;
    }

    // Mark as attached BEFORE creating the handler
    toggleBtn._toggleHandlerAttached = true;

    const onToggle = function (ev: Event) {
        if (toggleBtn._isToggling) {
            Log.warn("[LayerManager] Toggle already in progress, blocked:", itemId);
            _stopEventPropagation(ev);
            return;
        }
        toggleBtn._isToggling = true;
        _stopEventPropagation(ev);
        setTimeout(() => {
            toggleBtn._isToggling = false;
        }, 100);
        try {
            if (!itemId || !GeoJSONCore) return;
            const layerData = GeoJSONCore.getLayerById(itemId);
            if (!layerData) {
                _handleLazyLoad(toggleBtn, itemId);
                return;
            }
            const isCurrentlyVisible = checkVisibility(itemId);
            const layerItem = _rowOf(itemId);
            if (isCurrentlyVisible) {
                _handleLayerHide(toggleBtn, layerItem, itemId);
            } else {
                _handleLayerShow(toggleBtn, layerItem, itemId);
            }
        } catch (err) {
            Log.warn("[LayerManager] Toggle error:", err);
        }
    };

    toggleBtn.addEventListener("click", onToggle);
}

export { attachToggleHandler };
