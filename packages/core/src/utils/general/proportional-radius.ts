/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The radius of the largest proportional circle at a zoom level — one rule for the map and the
 * legend, so the legend's circles are the ones the map draws.
 *
 * Without `radiusByZoom` it is `maxRadius` at every zoom. With it, the radius is interpolated
 * linearly between the two steps around the zoom, and held beyond the first and the last —
 * what MapLibre's `interpolate` on `zoom` draws.
 */

import type { ProportionalDeclaration } from "../../contracts/map-adapter.types.js";

/**
 * Radius, in pixels, of the circle of `maxValue` at `zoom`.
 *
 * @param p - The block's `maxRadius` and, if declared, `radiusByZoom` (validated beforehand).
 * @param zoom - The map's zoom; unknown (`undefined` or not finite), the first step's radius.
 * @returns The radius.
 * @example
 * maxRadiusAtZoom({ maxRadius: 30, radiusByZoom: [{ zoom: 6, maxRadius: 10 }, { zoom: 10, maxRadius: 30 }] }, 8);
 * // → 20
 */
export function maxRadiusAtZoom(
    p: Pick<ProportionalDeclaration, "maxRadius" | "radiusByZoom">,
    zoom: number | undefined
): number {
    const steps = p.radiusByZoom;
    const first = steps?.[0];
    const last = steps?.[steps.length - 1];
    if (!steps || !first || !last) return p.maxRadius;
    if (zoom === undefined || !Number.isFinite(zoom) || zoom <= first.zoom) return first.maxRadius;
    if (zoom >= last.zoom) return last.maxRadius;
    let lo = first;
    for (const hi of steps) {
        if (zoom <= hi.zoom) {
            const t = (zoom - lo.zoom) / (hi.zoom - lo.zoom);
            return lo.maxRadius + t * (hi.maxRadius - lo.maxRadius);
        }
        lo = hi;
    }
    return last.maxRadius;
}
