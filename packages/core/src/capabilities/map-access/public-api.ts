/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Map-access capability — public API surface, mounted on `GeoLeaf.MapAccess` via
 * `geoleaf.map-access.ts`.
 *
 * Façade only: every member delegates. The list and the pointer modules are loaded on
 * first use, so their members return promises.
 */

import { getMapAccessConfig, type MapAccessCapabilityConfig } from "./config.js";
import { openFeature, type OpenFeatureOptions } from "./open-feature.js";
import type { GeoLeafBounds, GeoLeafLatLng } from "../../contracts/map-adapter.types.js";
import type { PickOptions, PointSessionHandle, PointSessionOptions } from "./pointer/pick-point.js";

/** The object mounted on `GeoLeaf.MapAccess`. */
export interface MapAccessPublicApi {
    /** `true` unless the profile sets `modules.map-access.enabled: false`. */
    isEnabled(): boolean;
    /** The resolved `modules.map-access` config, merged over the built-in defaults. */
    getConfig(): MapAccessCapabilityConfig;
    /**
     * Opens an entity's info surface by its identifier, exactly as a click on the entity
     * would — same surface, same fields. An entity outside the view is first brought into
     * it: the map is centred on it at the same zoom, without animation. One the map's limits
     * (`maxBounds`) keep out of view opens in the side panel instead, the view left as it was.
     *
     * @param layerId - The GeoLeaf layer id.
     * @param featureId - The entity's id (`feature.id`, else `properties.id`).
     * @param options - `returnFocusTo`: the element the focus returns to when the surface
     *   closes, typically the list entry or table row the user activated. `feature`: the
     *   entity itself, used when the layer holds none under `featureId` (the layer knows an
     *   entity by `feature.id` or `properties.id` only).
     * @returns `true` when the entity was found (or given) and opened; `false` when it does
     *   not exist, has no position, its layer is not loaded (a layer shown on demand that was
     *   never shown), declares nothing to show for this entity, or the `feature-info`
     *   capability is not active.
     * @example
     * ```ts
     * // An application's own list of results, one button per entity.
     * resultButton.addEventListener("click", () =>
     *     GeoLeaf.MapAccess?.openFeature("parcels", 42, { returnFocusTo: resultButton })
     * );
     * ```
     */
    openFeature(layerId: string, featureId: string | number, options?: OpenFeatureOptions): boolean;
    /**
     * Opens the list of the entities drawn in the view — what the toolbar action does.
     *
     * @param returnFocusTo - The element the focus returns to when the list closes.
     */
    openList(returnFocusTo?: HTMLElement): Promise<void>;
    /** Closes the entity list if it is open. */
    closeList(): Promise<void>;
    /**
     * Asks the user for one point, with the keyboard or the pointer.
     *
     * A crosshair marks the centre of the map: arrows pan (Shift for large steps), `+` and `-`
     * zoom, Enter on the panel's main button takes the centre, Escape cancels. The panel also
     * takes typed coordinates (`latitude, longitude`) or, when the geocoding plugin is loaded,
     * an address. A click on the map takes the clicked point. Layer clicks and hover popups
     * stand aside while it runs; starting another pointer cancels this one.
     *
     * @param options - `prompt`: what is asked, the panel's title; `returnFocusTo`: where the
     *   focus goes once done (defaults to the element focused at the call).
     * @returns The point, or `null` when the user cancelled or there is no map.
     * @example
     * ```ts
     * const origin = await GeoLeaf.MapAccess?.pickPoint({ prompt: "Point de départ" });
     * if (origin) computeIsochrone(origin.lng, origin.lat);
     * ```
     */
    pickPoint(options?: PickOptions): Promise<GeoLeafLatLng | null>;
    /**
     * Asks the user for an extent: the current view (offered first), or two corners designated
     * with {@link MapAccessPublicApi.pickPoint}.
     *
     * @param options - As for `pickPoint`.
     * @returns The extent, or `null` when the user cancelled or there is no map.
     * @example
     * ```ts
     * const extent = await GeoLeaf.MapAccess?.pickExtent({ prompt: "Zone à imprimer" });
     * ```
     */
    pickExtent(options?: PickOptions): Promise<GeoLeafBounds | null>;
    /**
     * Asks the user for a run of points — the vertices of a line, the corners of a shape.
     * Same keys as `pickPoint`; the main button adds the centre, Backspace removes the last
     * point, "Finish" ends the run and Escape cancels it.
     *
     * @param options - The callbacks: `onPoint` for each point added, `onUndo` for each one
     *   removed, `onFinish` and `onCancel` with the points still in the run.
     * @returns The running session; `stop()` ends it without calling `onFinish` or `onCancel`.
     *   Without a map, a session that never starts.
     * @example
     * ```ts
     * const session = await GeoLeaf.MapAccess?.startPointSession({
     *     prompt: "Tracé de la mesure",
     *     onPoint: (p) => line.push([p.lng, p.lat]),
     *     onUndo: () => line.pop(),
     *     onFinish: (points) => measure(points),
     * });
     * ```
     */
    startPointSession(options: PointSessionOptions): Promise<PointSessionHandle>;
}

/** Loads the list module on demand. */
function _list(): Promise<typeof import("./panel/feature-list.js")> {
    return import("./panel/feature-list.js");
}

/** Loads the pointer module on demand. */
function _pointer(): Promise<typeof import("./pointer/pick-point.js")> {
    return import("./pointer/pick-point.js");
}

/** Builds the object mounted on `GeoLeaf.MapAccess`. */
export function buildPublicApi(): MapAccessPublicApi {
    return {
        isEnabled: () => getMapAccessConfig().enabled,
        getConfig: () => getMapAccessConfig(),
        openFeature: (layerId, featureId, options) => openFeature(layerId, featureId, options),
        openList: (returnFocusTo) => _list().then((m) => m.openFeatureList(returnFocusTo ?? null)),
        closeList: () => _list().then((m) => m.closeFeatureList()),
        pickPoint: (options) => _pointer().then((m) => m.pickPoint(options)),
        pickExtent: (options) => _pointer().then((m) => m.pickExtent(options)),
        startPointSession: (options) => _pointer().then((m) => m.startPointSession(options)),
    };
}
