/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf UI Filter Panel - Proximity Deactivation
 * Proximity mode deactivation and cleanup — shared by the panel and a host page.
 */
import type { IMapAdapter } from "../../../../contracts/map-adapter.contract.js";
import { disarmToolCursor } from "../../../../kernel/shared/index.js";
import { ProximityState } from "./proximity-state.js";
import { removeCircleAndMarker } from "./proximity-circle.js";

/**
 * Clears the map-side elements: circle, marker, click handler and cursor.
 * Leaves the panel DOM untouched.
 *
 * Also releases exclusive mode, so the core's hover handlers resume owning the cursor —
 * see `kernel/shared/map-cursor.ts`.
 */
export function cleanupMapElements(map: IMapAdapter): void {
    disarmToolCursor(map);

    if (ProximityState.clickHandler) {
        map.off("click", ProximityState.clickHandler);
        ProximityState.clickHandler = null;
    }

    removeCircleAndMarker(map);
}

/** Id of the hidden wrapper the tool fills and the filter engine reads. */
export const TOOLBAR_WRAPPER_ID = "gl-proximity-toolbar-wrapper";

/**
 * Attribute the wrapper carries while the proximity is armed — from the button press, before any
 * point is placed.
 */
export const TOOLBAR_ARMED_ATTR = "data-proximity-armed";

/**
 * Drops the wrapper's centre and armed state, so the filter engine no longer reads a
 * proximity from it. The radius stays: it is the slider's setting, not a filter.
 */
export function clearToolbarWrapper(): void {
    const wrapper = document.getElementById(TOOLBAR_WRAPPER_ID);
    if (!wrapper) return;
    wrapper.removeAttribute("data-proximity-active");
    wrapper.removeAttribute("data-proximity-lat");
    wrapper.removeAttribute("data-proximity-lng");
    wrapper.removeAttribute(TOOLBAR_ARMED_ATTR);
}

/**
 * Resets proximity mode from the outside — the filter's `reset()` and « Clear all ».
 *
 * Clears the map-side elements (circle, marker, click handler, cursor) and the tool
 * wrapper the filter engine reads, and disarms the mode. It used to stop at the map: the
 * wrapper kept its centre, so the next filter pass still applied the proximity it had just
 * « reset ». Never touches the panel DOM: its control is redrawn on
 * the filter pass that follows.
 */
export function resetProximity(): void {
    if (ProximityState.map) cleanupMapElements(ProximityState.map);
    ProximityState.mode = false;
    ProximityState.pendingRadius = null;
    clearToolbarWrapper();
}
