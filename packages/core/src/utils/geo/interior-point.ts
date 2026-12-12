/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * One point that lies INSIDE a geometry — where a symbol drawn for a polygon can stand.
 *
 * Neither point the kernel already had will do: `representativePoint` (`geometry-bounds.ts`) is
 * the centre of the bounding box, which falls outside a concave shape (a U, a crescent, a coast
 * wrapped round a bay), and the filter's `featureCentroid` is the first vertex, on the outline.
 * A polygon here gets its pole of inaccessibility (`polylabel`): the inner point farthest from
 * every edge, so a circle centred on it sits as deep in the shape as it can.
 *
 * Reached only through a dynamic `import()`: `polylabel` is not part of the boot bundle.
 */

import polylabel from "polylabel";

/** A `[lng, lat]` position. */
export type LngLat = [number, number];

/** Minimal structural view of a GeoJSON geometry. */
interface GeometryLike {
    type?: unknown;
    coordinates?: unknown;
}

/** Share of the shape's larger side the search stops at: fine enough to look centred. */
const _PRECISION_RATIO = 0.001;

function _isPosition(value: unknown): value is LngLat {
    return (
        Array.isArray(value) &&
        typeof value[0] === "number" &&
        typeof value[1] === "number" &&
        Number.isFinite(value[0]) &&
        Number.isFinite(value[1])
    );
}

/** Rings of a polygon whose outer ring has at least three positions, or `null`. */
function _rings(value: unknown): LngLat[][] | null {
    if (!Array.isArray(value) || value.length === 0) return null;
    const rings = value.filter(
        (ring): ring is LngLat[] => Array.isArray(ring) && ring.every(_isPosition)
    );
    const outer = rings[0];
    return outer && outer.length >= 3 && rings.length === value.length ? rings : null;
}

/** Absolute area of a ring, in squared degrees — only compared with another ring's. */
function _ringArea(ring: readonly LngLat[]): number {
    let sum = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const a = ring[j] as LngLat;
        const b = ring[i] as LngLat;
        sum += (a[0] - b[0]) * (a[1] + b[1]);
    }
    return Math.abs(sum / 2);
}

/** Pole of inaccessibility of one polygon, searched to a precision scaled to its size. */
function _pole(rings: LngLat[][]): LngLat | null {
    const outer = rings[0] as LngLat[];
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of outer) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
    }
    const size = Math.max(maxX - minX, maxY - minY);
    if (size === 0) return [minX, minY];
    const p = polylabel(rings, size * _PRECISION_RATIO);
    return _isPosition(p) ? [p[0], p[1]] : null;
}

/** The polygon of a multipolygon whose outer ring is the largest. */
function _largestPolygon(polygons: unknown): LngLat[][] | null {
    if (!Array.isArray(polygons)) return null;
    let best: LngLat[][] | null = null;
    let bestArea = -1;
    for (const polygon of polygons) {
        const rings = _rings(polygon);
        if (!rings) continue;
        const area = _ringArea(rings[0] as LngLat[]);
        if (area > bestArea) {
            best = rings;
            bestArea = area;
        }
    }
    return best;
}

/**
 * A point inside a geometry, where a symbol drawn for it can stand.
 *
 * A `Point` is its own position. A `Polygon` gets its pole of inaccessibility — the inner point
 * farthest from its outline and its holes. A `MultiPolygon` gets the pole of its part with the
 * largest outer ring. Any other type (lines, collections, multipoints) and any malformed
 * geometry has no such point.
 *
 * @param geometry - A GeoJSON geometry.
 * @returns The `[lng, lat]` position, or `null` when the geometry has no inside.
 * @example
 * // A U-shaped polygon: the centre of its box (2, 2) is in the notch; this point is not.
 * interiorPoint({
 *     type: "Polygon",
 *     coordinates: [[[0, 0], [4, 0], [4, 4], [3, 4], [3, 1], [1, 1], [1, 4], [0, 4], [0, 0]]],
 * }); // → a position with 0 < lng < 4 and 0 < lat < 1, or inside one of the two arms
 */
export function interiorPoint(geometry: unknown): LngLat | null {
    const g = geometry as GeometryLike | null;
    if (!g || typeof g !== "object") return null;
    if (g.type === "Point") return _isPosition(g.coordinates) ? [...g.coordinates] : null;
    if (g.type === "Polygon") {
        const rings = _rings(g.coordinates);
        return rings ? _pole(rings) : null;
    }
    if (g.type === "MultiPolygon") {
        const rings = _largestPolygon(g.coordinates);
        return rings ? _pole(rings) : null;
    }
    return null;
}
