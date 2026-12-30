/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The proximity search: a centre on the map, a radius, and what falls inside.
 *
 * The centre and the radius are carried by the attributes of a hidden element
 * ({@link TOOLBAR_WRAPPER_ID}), which the filter reads (`panel/state.ts`). The filter panel
 * (`proximity-control.ts`) and `GeoLeaf.Filter.proximity` both drive it from here.
 */

import { getLog } from "../../../../utils/general/di-accessors.js";
import type { IMapAdapter } from "../../../../contracts/map-adapter.contract.js";
import { ProximityState } from "./proximity-state.js";
import {
    createManualMarker,
    createProximityCircle,
    removeCircleAndMarker,
} from "./proximity-circle.js";
import { activateGPSMode, hasRecentGPS } from "./proximity-gps-mode.js";
import { activateManualMode } from "./proximity-manual-mode.js";
import {
    cleanupMapElements,
    clearToolbarWrapper,
    resetProximity,
    TOOLBAR_ARMED_ATTR,
    TOOLBAR_WRAPPER_ID,
} from "./proximity-deactivation.js";
import { kmToMetres } from "../../units.js";

/** Starts from a clean state, on this map. */
function initProximityFilter(map: IMapAdapter): void {
    ProximityState.mode = false;
    ProximityState.circle = null;
    ProximityState.marker = null;
    ProximityState.clickHandler = null;
    ProximityState.onMoved = null;
    ProximityState.map = map;
}

/** Takes the circle and its marker off the map, and lets the map go. */
function destroy(): void {
    if (ProximityState.map) removeCircleAndMarker(ProximityState.map);
    ProximityState.map = null;
    ProximityState.onMoved = null;
    ProximityState.mode = false;
}

/** The hidden element that carries the area, created at first need. */
function ensureWrapper(): HTMLElement {
    const known = document.getElementById(TOOLBAR_WRAPPER_ID);
    if (known) return known;
    const wrapper = document.createElement("div");
    wrapper.id = TOOLBAR_WRAPPER_ID;
    wrapper.setAttribute("data-gl-filter-id", "proximity");
    wrapper.style.display = "none";
    document.body.appendChild(wrapper);
    return wrapper;
}

/**
 * Places an area already known, as a click on the map would: a state being restored.
 *
 * @param center - The centre.
 * @param radiusKm - The radius, in km.
 */
function placeProximity(center: { lat: number; lng: number }, radiusKm: number): void {
    if (ProximityState.map) cleanupMapElements(ProximityState.map);
    const wrapper = ensureWrapper();
    ProximityState.mode = true;
    ProximityState.pendingRadius = radiusKm;
    wrapper.setAttribute("data-proximity-lat", String(center.lat));
    wrapper.setAttribute("data-proximity-lng", String(center.lng));
    wrapper.setAttribute("data-proximity-radius", String(radiusKm));
    wrapper.setAttribute("data-proximity-active", "true");
    wrapper.toggleAttribute(TOOLBAR_ARMED_ATTR, true);
    if (!ProximityState.map) return;
    createProximityCircle(center, kmToMetres(radiusKm), ProximityState.map);
    createManualMarker(center, ProximityState.map, wrapper);
}

/**
 * Enables/disables the proximity search, from the filter panel or a host page. The area is
 * carried by a hidden element, whose attributes the filter engine reads.
 *
 * @param {unknown} map - Map instance
 * @param {number} [defaultRadius=10] - Default radius, in km. Fractional values are carried
 *   through unchanged; anything non-finite or not greater than zero falls back to 10 km.
 * @param options - `onPointPlaced` fires once the user has dropped the proximity centre,
 *   which is what lets the caller bring the sheet of a phone back at the right moment. `from: "map"`
 *   waits for a click on the map even when the position of the device is known.
 * @returns {boolean} The new active state
 */
function toggleProximityToolbar(
    map: IMapAdapter,
    defaultRadius?: number,
    options?: { onPointPlaced?: () => void; from?: "map" }
): boolean {
    const Log = getLog();
    // `??` would only catch null/undefined — a 0 handed in by a caller travelled intact to
    // createProximityCircle and painted a circle nobody could see.
    const effectiveDefaultRadius =
        defaultRadius !== undefined && Number.isFinite(defaultRadius) && defaultRadius > 0
            ? defaultRadius
            : 10;
    ProximityState.mode = !ProximityState.mode;

    const effectiveRadius = ProximityState.pendingRadius ?? effectiveDefaultRadius;

    const wrapper = ensureWrapper();
    wrapper.setAttribute("data-proximity-radius", String(effectiveRadius));
    wrapper.toggleAttribute(TOOLBAR_ARMED_ATTR, ProximityState.mode);

    if (ProximityState.mode) {
        if (options?.from !== "map" && hasRecentGPS()) {
            activateGPSMode(map, wrapper, effectiveRadius, options);
        } else {
            activateManualMode(
                map,
                wrapper,
                () => ProximityState.pendingRadius ?? effectiveDefaultRadius,
                options
            );
        }
    } else {
        // Switched off
        ProximityState.pendingRadius = null;
        cleanupMapElements(map);
        clearToolbarWrapper();
        Log.info("[GeoLeaf.Filter] Proximity disabled");
    }

    return ProximityState.mode;
}

/**
 * Updates the radius of the active proximity circle without recreating it.
 * Used by the slider of the filter panel.
 * @param {number} radiusKm - New radius in kilometers
 */
function setProximityRadius(radiusKm: number): void {
    /* Memorize the radius even if the circle doesn't exist yet (marker not placed) */
    ProximityState.pendingRadius = radiusKm;
    const wrapper = document.getElementById(TOOLBAR_WRAPPER_ID);
    if (wrapper) wrapper.setAttribute("data-proximity-radius", String(radiusKm));
    if (!ProximityState.mode || !ProximityState.circle) return;
    ProximityState.circle.setRadius(kmToMetres(radiusKm));
}

/** The proximity search, as the filter capability drives it. */
export const FilterPanelProximity = {
    initProximityFilter,
    destroy,
    resetProximity,
    placeProximity,
    toggleProximityToolbar,
    setProximityRadius,
};
