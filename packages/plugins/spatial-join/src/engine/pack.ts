/*!
 * @geoleaf-plugins/spatial-join — Packing features for the assignment
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * GeoJSON features turned into the flat arrays `assignPoints` reads — typed arrays, so that they
 * cross to the worker by transfer, not by copy.
 *
 * A contour is a `Polygon` or a `MultiPolygon`; any other geometry is an EMPTY contour (it holds
 * no point, and keeps its place, so that the indices stay those of the layer). A point is a
 * `Point`, or a `MultiPoint` placed by its first position: one feature counts once. A point
 * feature without a usable position is left out of the job and counted as such.
 */

import type { PackedContours, PackedPoints } from "./assign-points.js";

/** A GeoJSON feature, reduced to what is read here. */
export interface FeatureLike {
    geometry?: { type?: string; coordinates?: unknown } | null;
    properties?: Record<string, unknown> | null;
}

type Ring = readonly (readonly number[])[];

/** A position whose two first members are finite numbers. */
function isPosition(p: unknown): p is readonly [number, number] {
    return Array.isArray(p) && Number.isFinite(p[0] as number) && Number.isFinite(p[1] as number);
}

/** The polygons of a contour's geometry: rings of positions, outer ring first. */
function polygonsOf(geometry: FeatureLike["geometry"]): Ring[][] {
    const coords = geometry?.coordinates;
    if (!Array.isArray(coords)) return [];
    if (geometry?.type === "Polygon") return [coords as Ring[]];
    // A member that is not an array is a malformed polygon: skipped, not read.
    if (geometry?.type === "MultiPolygon") return coords.filter(Array.isArray) as Ring[][];
    return [];
}

/**
 * Packs contour features. Rings with fewer than three valid positions are dropped; a polygon whose
 * outer ring is dropped is dropped whole.
 *
 * @param features - The contour layer's features, in the layer's order.
 * @returns The packed contours — one per feature, an empty one for a feature that is not a polygon.
 * @example
 * const contours = packContours(GeoLeaf.Layers.getFeatures("departements"));
 */
export function packContours(features: readonly FeatureLike[]): PackedContours {
    const coords: number[] = [];
    const ringStart: number[] = [0];
    const polyStart: number[] = [0];
    const contourStart: number[] = [0];
    const bbox = new Float64Array(4 * features.length).fill(Number.NaN);
    features.forEach((feature, c) => {
        const box = [Infinity, Infinity, -Infinity, -Infinity];
        for (const polygon of polygonsOf(feature.geometry)) {
            const rings = polygon.map((ring) =>
                Array.isArray(ring) ? ring.filter(isPosition) : []
            );
            if ((rings[0]?.length ?? 0) < 3) continue;
            for (const ring of rings) {
                if (ring.length < 3) continue;
                for (const [x, y] of ring) {
                    coords.push(x as number, y as number);
                    box[0] = Math.min(box[0] as number, x as number);
                    box[1] = Math.min(box[1] as number, y as number);
                    box[2] = Math.max(box[2] as number, x as number);
                    box[3] = Math.max(box[3] as number, y as number);
                }
                ringStart.push(coords.length / 2);
            }
            polyStart.push(ringStart.length - 1);
        }
        contourStart.push(polyStart.length - 1);
        if (Number.isFinite(box[0])) bbox.set(box, 4 * c);
    });
    return {
        coords: Float64Array.from(coords),
        ringStart: Int32Array.from(ringStart),
        polyStart: Int32Array.from(polyStart),
        contourStart: Int32Array.from(contourStart),
        bbox,
    };
}

/** The packed points, and the feature each one stands for. */
interface PackedPointFeatures extends PackedPoints {
    /** Per packed point, the index of its feature in the layer. */
    featureIndex: Int32Array;
    /** Features left out: no `Point` or `MultiPoint` with a usable first position. */
    invalid: number;
}

/**
 * Packs point features.
 *
 * @param features - The point layer's features.
 * @returns The packed points, their features' indices, and the count of features left out.
 * @example
 * const { xs, ys, invalid } = packPoints(GeoLeaf.Layers.getFeatures("sites"));
 */
export function packPoints(features: readonly FeatureLike[]): PackedPointFeatures {
    const xs: number[] = [];
    const ys: number[] = [];
    const featureIndex: number[] = [];
    features.forEach((feature, index) => {
        const g = feature.geometry;
        const raw = g?.coordinates;
        const position =
            g?.type === "Point"
                ? raw
                : g?.type === "MultiPoint" && Array.isArray(raw)
                  ? raw[0]
                  : null;
        if (!isPosition(position)) return;
        xs.push(position[0]);
        ys.push(position[1]);
        featureIndex.push(index);
    });
    return {
        xs: Float64Array.from(xs),
        ys: Float64Array.from(ys),
        featureIndex: Int32Array.from(featureIndex),
        invalid: features.length - featureIndex.length,
    };
}
