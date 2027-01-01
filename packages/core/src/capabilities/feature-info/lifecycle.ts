/*!
 * GeoLeaf Core (feature-info capability) — Lifecycle / event wiring
 * © 2026 Mattieu Pottier — MIT License
 *
 * Subscribes to the `geoleaf:feature:click` and `geoleaf:feature:hover` kernel
 * seam events and dispatches to the three attribute-rendering surfaces:
 * tooltip (hover), popup (click), and side-panel (selection via "Voir plus").
 * https://geoleaf.dev
 */
import { asObject } from "../../utils/general/type-guards.js";
import { getFeatureInfoConfig } from "./config.js";
import { handleClick, destroyPopup, refreshPopup } from "./surfaces/popup.js";
import { handleHover, destroyTooltip, clearTooltip } from "./surfaces/tooltip.js";
import { destroySidePanel, refreshSidePanel } from "./surfaces/sidepanel.js";
import { setReturnFocus } from "./surfaces/return-focus.js";
import type { GeoLeafFeatureClickDetail, GeoLeafFeatureHoverDetail } from "./types.js";

function onFeatureClick(e: Event): void {
    const config = getFeatureInfoConfig();
    if (!config.enabled) return;
    const detail = (e as CustomEvent<GeoLeafFeatureClickDetail>).detail;
    if (!detail || typeof detail.layerId !== "string") return;
    // A pointer opening has no trigger to give the focus back to.
    setReturnFocus(null);
    handleClick(detail);
}

function onFeatureHover(e: Event): void {
    const config = getFeatureInfoConfig();
    if (!config.enabled) {
        // Turned off mid-session: no tooltip is shown any more, including the one already on
        // screen — its `leave` would otherwise be ignored here, and it would stay stuck.
        clearTooltip();
        return;
    }
    const detail = (e as CustomEvent<GeoLeafFeatureHoverDetail>).detail;
    if (!detail || typeof detail.layerId !== "string") return;
    handleHover(detail);
}

/** A layer was written again: what is open on one of its entities says what it now is. */
function onLayerUpdated(e: Event): void {
    const layerId = e instanceof CustomEvent ? asObject(e.detail)?.["layerId"] : null;
    if (typeof layerId !== "string") return;
    refreshPopup(layerId);
    refreshSidePanel(layerId);
}

let _started = false;

/** Idempotent event wiring. Safe to call multiple times. */
export const FeatureInfoLifecycle = {
    init(): void {
        if (_started || typeof document === "undefined") return;
        _started = true;
        document.addEventListener("geoleaf:feature:click", onFeatureClick);
        document.addEventListener("geoleaf:feature:hover", onFeatureHover);
        document.addEventListener("geoleaf:layer:updated", onLayerUpdated);
    },

    /** Test seam: detaches listeners and tears down DOM elements. */
    _reset(): void {
        // `_started` resets whatever the teardown throws: left `true`, the next `init()` —
        // an application mounted again — would return at once, and this capability would
        // never come back.
        try {
            if (typeof document !== "undefined") {
                document.removeEventListener("geoleaf:feature:click", onFeatureClick);
                document.removeEventListener("geoleaf:feature:hover", onFeatureHover);
                document.removeEventListener("geoleaf:layer:updated", onLayerUpdated);
            }
            destroyPopup();
            destroyTooltip();
            destroySidePanel();
        } finally {
            _started = false;
        }
    },
};
