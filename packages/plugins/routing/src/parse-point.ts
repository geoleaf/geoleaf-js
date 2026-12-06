/*!
 * @geoleaf-plugins/routing — Typed coordinates
 *
 * Turns what someone types into a point, or says it is not one.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { Waypoint } from "./model.js";
// The core's published subpath, bundled (the rollup `external` is anchored on the root package):
// the core's keyboard pointer and this field read typed coordinates with ONE parser. Why
// `latitude, longitude`, and why a bare pair, is written there.
import {
    parseCoordinates,
    type CoordinateRefusal,
} from "@geoleaf/core/capabilities/map-access/coordinate-parser.js";

/** What a typed string turned out to be. */
export type ParsedPoint =
    | { readonly ok: true; readonly waypoint: Waypoint }
    | { readonly ok: false; readonly reason: ParseRefusal };

/**
 * Why a string is not a point: `"not-coordinates"` (nothing usable — try geocoding instead) or
 * `"out-of-range"` (a pair outside the possible range for a latitude or a longitude).
 */
export type ParseRefusal = CoordinateRefusal;

/**
 * Reads `"latitude, longitude"` into a waypoint, in the model's `[longitude, latitude]` order.
 *
 * Accepts a comma, a semicolon or plain whitespace as the separator, and both decimal marks;
 * `-21,0964,55,4781` is refused, nothing saying which comma is which.
 *
 * @param text What was typed.
 * @param name Label for the waypoint, when one is wanted. Omitted, the list shows the coordinates,
 *             which is the honest thing for a point that has no name.
 * @returns The waypoint, or why not.
 */
export function parseTypedPoint(text: string, name?: string): ParsedPoint {
    const parsed = parseCoordinates(text);
    if (!parsed.ok) return parsed;
    const { lng, lat } = parsed.lngLat;
    // Back to the model's order at the edge, and only here.
    return { ok: true, waypoint: { coordinates: [lng, lat], ...(name ? { name } : {}) } };
}
