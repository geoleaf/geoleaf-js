/*!
 * @geoleaf-plugins/realtime-layer
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * feed-limits — what a feed may bring into a layer: how much at once, and only positions that
 * exist. A feed is written by a server, sometimes by devices behind it: one of them out of order
 * must not take the map with it.
 */

import { log } from "./log.js";

/** What has been said of each layer since its feed started: a limit is said once, not per message. */
const _said = new Map<string, Set<string>>();

/**
 * Warns of a limit reached by a layer, once per start of its feed.
 *
 * @param layerId - The layer.
 * @param limit - A name for the limit.
 * @param text - What is said, after the name of the layer.
 */
export function warnOnce(layerId: string, limit: string, text: string): void {
    const said = _said.get(layerId) ?? new Set<string>();
    if (said.has(limit)) return;
    _said.set(layerId, said.add(limit));
    log.warn(`[realtime-layer] "${layerId}": ${text}`);
}

/** Forgets what was said of a layer: its feed stops. */
export function forgetWarnings(layerId: string): void {
    _said.delete(layerId);
}

/**
 * The entities a feed added to each layer, as opposed to those of the layer's own data. Kept when
 * the feed stops: what it added is still in the layer when it starts again.
 */
const _added = new Map<string, Set<string>>();

/** Notes that a feed added an entity its layer did not hold. */
export function noteAdded(layerId: string, featureId: string): void {
    const added = _added.get(layerId) ?? new Set<string>();
    _added.set(layerId, added.add(featureId));
}

/** The entities the feed of a layer added, those that left it since included or not. */
export function addedTo(layerId: string): Set<string> {
    return _added.get(layerId) ?? new Set();
}

/** Forgets what was added to the layers that are no longer loaded. */
export function forgetOrigins(isLoaded: (layerId: string) => boolean): void {
    for (const layerId of [..._added.keys()]) if (!isLoaded(layerId)) _added.delete(layerId);
}

/**
 * Whether a payload, as the transport delivered it, is over a size. An object already parsed has
 * no size any more: the transport that parsed it is the one that measures.
 */
export function isOverBytes(raw: unknown, maxBytes: number): boolean {
    if (raw instanceof ArrayBuffer) return raw.byteLength > maxBytes;
    if (typeof raw !== "string" || raw.length * 3 <= maxBytes) return false;
    return raw.length > maxBytes || new TextEncoder().encode(raw).length > maxBytes;
}

/** Deeper than any geometry: a multipolygon takes four levels, a collection of them one more. */
const MAX_DEPTH = 8;

/** A longitude may run past the antimeridian, by a turn at most. */
function _isPosition(value: readonly unknown[]): boolean {
    const [lng, lat] = value;
    return (
        typeof lng === "number" &&
        typeof lat === "number" &&
        Math.abs(lng) <= 360 &&
        Math.abs(lat) <= 90
    );
}

function _areOnEarth(coordinates: unknown, depth: number): boolean {
    if (!Array.isArray(coordinates) || depth > MAX_DEPTH) return false;
    const list: readonly unknown[] = coordinates;
    return Array.isArray(list[0]) || list.length === 0
        ? list.every((one) => _areOnEarth(one, depth + 1))
        : _isPosition(list);
}

/** Whether a geometry is a point without a position: its list does not start with a number. */
function _isEmptyPoint(geometry: { readonly coordinates: unknown }): boolean {
    return (
        "type" in geometry &&
        geometry.type === "Point" &&
        Array.isArray(geometry.coordinates) &&
        typeof geometry.coordinates[0] !== "number"
    );
}

/**
 * Whether every position of a geometry exists: two finite numbers, a latitude within 90 degrees, a
 * longitude within a turn.
 *
 * @param geometry - A geometry as it was received.
 * @param depth - How many collections it is in.
 */
export function isOnEarth(geometry: unknown, depth = 0): boolean {
    if (typeof geometry !== "object" || geometry === null || depth > MAX_DEPTH) return false;
    if ("geometries" in geometry && Array.isArray(geometry.geometries)) {
        return geometry.geometries.every((one) => isOnEarth(one, depth + 1));
    }
    if (!("coordinates" in geometry)) return false;
    return !_isEmptyPoint(geometry) && _areOnEarth(geometry.coordinates, 0);
}
