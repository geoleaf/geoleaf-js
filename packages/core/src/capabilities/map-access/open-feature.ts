/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Map-access capability — opening an entity by its identifier.
 *
 * Resolves the entity in its layer, builds the same `detail` a click on the map produces,
 * and hands it to the `feature-info` capability through `GeoLeaf.FeatureInfo.openPopup` —
 * the very path of a click, so the surface, its fields and its "see more" link are those
 * of a click.
 *
 * Read at call time from the global: a capability never imports another one, and
 * `feature-info` may be switched off by the profile.
 */

import type { GeoLeafFeatureClickDetail } from "../feature-info/types.js";
import type { GeoLeafLatLng, IMapAdapter } from "../../contracts/map-adapter.contract.js";
import { getGeoLeaf } from "../../utils/general/geoleaf-global.js";
import { getMapAdapter } from "./map-ref.js";

/** Options of {@link openFeature}. */
export interface OpenFeatureOptions {
    /** The element the focus returns to when the entity's surface closes. */
    readonly returnFocusTo?: HTMLElement;
    /**
     * The entity itself, used when the layer holds none under `featureId` — a caller whose
     * identity is not the layer's (`feature.id` or `properties.id`), such as a table row
     * identified by another property or by its rank.
     */
    readonly feature?: GeoJSON.Feature;
}

/** Internal options: the list knows where the entity is drawn. */
interface OpenFeatureInternalOptions extends OpenFeatureOptions {
    /** Where to anchor the surface; computed from the geometry when absent. */
    readonly lngLat?: GeoLeafLatLng;
    /** Properties to use when the layer holds no entity with that id. */
    readonly fallbackProperties?: Record<string, unknown>;
}

interface LayersLike {
    getFeatureById?: (layerId: string, id: string | number) => GeoJSON.Feature | null;
    hasLayer?: (layerId: string) => boolean;
}

/** Centre of a geometry's bounding box — the anchor of a line or a polygon's surface. */
function _anchorOf(geometry: GeoJSON.Geometry | null): GeoLeafLatLng | null {
    if (!geometry || !("coordinates" in geometry)) return null;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const walk = (c: unknown): void => {
        if (Array.isArray(c) && typeof c[0] === "number" && typeof c[1] === "number") {
            minX = Math.min(minX, c[0]);
            maxX = Math.max(maxX, c[0]);
            minY = Math.min(minY, c[1]);
            maxY = Math.max(maxY, c[1]);
        } else if (Array.isArray(c)) c.forEach(walk);
    };
    walk(geometry.coordinates);
    if (!Number.isFinite(minX)) return null;
    return { lng: (minX + maxX) / 2, lat: (minY + maxY) / 2 };
}

/** Whether `at` lies in the adapter's current view; a view across the antimeridian included. */
function _inView(adapter: IMapAdapter, at: GeoLeafLatLng): boolean {
    const b = adapter.getBounds();
    if (at.lat < b.south || at.lat > b.north) return false;
    const span = b.east - b.west;
    if (span >= 360) return true;
    // Longitude measured eastward from the west edge, so an unwrapped edge (east > 180) holds.
    const fromWest = (((at.lng - b.west) % 360) + 360) % 360;
    return fromWest <= span;
}

/** Room the popup needs on each side of its anchor: half its widest (320 px), and a band. */
const ROOM_X = 160;
const ROOM_Y = 120;

/**
 * Whether the surface opened at `at` fits in the map: the anchor far enough from the edges for a
 * popup centred on it. In view is not enough — measured at 320 px, an entity 49 px from the left
 * edge opened a popup starting at -59 px, its text cut by the map. On a narrow map the room asked
 * is capped at the map's half width and quarter height: the anchor must then sit near the centre.
 * An adapter that cannot say where `at` is drawn is taken at its word.
 */
function _roomAround(adapter: IMapAdapter, at: GeoLeafLatLng): boolean {
    if (!adapter.latLngToPoint || !adapter.getContainer) return true;
    const box = adapter.getContainer();
    const w = box?.clientWidth ?? 0;
    const h = box?.clientHeight ?? 0;
    if (!w || !h) return true;
    const p = adapter.latLngToPoint(at);
    const rx = Math.min(ROOM_X, w / 2) - 1;
    const ry = Math.min(ROOM_Y, h / 4);
    return p.x >= rx && p.x <= w - rx && p.y >= ry && p.y <= h - ry;
}

/**
 * Brings `at` into view, at the current zoom and without animation, when it lies outside it or
 * too close to an edge for its popup to fit. A click is always on screen; an opening by
 * identifier is not — the table opens an entity anywhere in its layer, and a popup anchored off
 * screen took the keyboard's focus out of sight.
 *
 * The map's limits (`maxBounds`) can keep the view from `at`: the move is then undone, the view
 * put back where the user had it.
 *
 * @returns `false` when `at` stays out of view.
 */
function _bringIntoView(at: GeoLeafLatLng): boolean {
    const adapter = getMapAdapter();
    if (!adapter?.getBounds || !adapter.setView || !adapter.getZoom) return true;
    if (_inView(adapter, at) && _roomAround(adapter, at)) return true;
    const zoom = adapter.getZoom();
    const before = adapter.getCenter?.();
    adapter.setView({ lng: at.lng, lat: at.lat }, zoom);
    if (_inView(adapter, at)) return true;
    if (before) adapter.setView(before, zoom);
    return false;
}

/**
 * Whether a surface would show anything for the entity. Asked before the view moves: the map
 * would otherwise be carried to an entity nothing opens for, and the caller told it had been.
 */
function _hasSomethingToShow(layerId: string, properties: Record<string, unknown>): boolean {
    return getGeoLeaf()?.FeatureInfo?.canOpen?.(layerId, properties) !== false;
}

/**
 * Builds the click-shaped detail for an entity, or `null` when it cannot be found or no surface
 * would show anything for it, and says whether its anchor is in view once the map has been brought to it.
 */
function _buildDetail(
    layerId: string,
    featureId: string | number | null,
    options: OpenFeatureInternalOptions
): { detail: GeoLeafFeatureClickDetail; visible: boolean } | null {
    const layers = getGeoLeaf()?.Layers as LayersLike | undefined;
    const feature =
        (featureId === null ? null : (layers?.getFeatureById?.(layerId, featureId) ?? null)) ??
        options.feature ??
        null;
    const properties =
        (feature?.properties as Record<string, unknown> | null | undefined) ??
        options.fallbackProperties;
    if (!properties || !_hasSomethingToShow(layerId, properties)) return null;
    const geometry = feature?.geometry ?? null;
    const lngLat = options.lngLat ?? _anchorOf(geometry);
    if (!lngLat) return null;
    // Before the screen point is read: it is the point of the view the surface opens in.
    const visible = _bringIntoView(lngLat);
    const adapter = getMapAdapter();
    const point = adapter?.latLngToPoint ? adapter.latLngToPoint(lngLat) : { x: 0, y: 0 };
    return { detail: { layerId, featureId, properties, geometry, lngLat, point }, visible };
}

/**
 * Opens an entity's info surface by its identifier, exactly as a click on it would. An entity
 * outside the view, or too close to its edge for the popup to fit, is first brought into it —
 * the map is centred on it, at the same zoom. One
 * the map's limits keep out of view opens in the side panel, the view left as it was.
 *
 * @returns `true` when the entity was found and handed to the info surface; `false` when
 *   it does not exist, has no position, its layer is not loaded, `feature-info` is not
 *   loaded, or it has nothing to show for this entity — the view is then left as it was.
 */
export function openFeature(
    layerId: string,
    featureId: string | number | null,
    options: OpenFeatureInternalOptions = {}
): boolean {
    const fi = getGeoLeaf()?.FeatureInfo;
    if (typeof fi?.openPopup !== "function") return false;
    // A layer that is not loaded has no reading declaration for the surface to paint: given
    // the entity itself, the opening went through and showed nothing, and the caller was told
    // it had.
    const layers = getGeoLeaf()?.Layers as LayersLike | undefined;
    if (layers?.hasLayer && !layers.hasLayer(layerId)) return false;
    const built = _buildDetail(layerId, featureId, options);
    if (!built) return false;
    const surfaceOptions = options.returnFocusTo
        ? { returnFocusTo: options.returnFocusTo }
        : undefined;
    // Out of the map's reach, a popup would open off screen: the side panel needs no anchor.
    if (!built.visible && typeof fi.openSidePanel === "function") {
        fi.openSidePanel(built.detail, undefined, surfaceOptions);
    } else {
        fi.openPopup(built.detail, undefined, surfaceOptions);
    }
    return true;
}
