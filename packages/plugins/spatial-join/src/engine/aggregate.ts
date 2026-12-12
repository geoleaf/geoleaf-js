/*!
 * @geoleaf-plugins/spatial-join — Aggregates per contour
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * From "which contour holds each point" to the fields written on the contours: a count, or the sum
 * or the mean of a numeric field of the points.
 *
 * A value counts when it is a finite number, or a non-empty string that reads as one — the rule the
 * core applies to the values a proportional symbol scales on. Any other value — absent, `null`, a
 * word — is not counted: it adds nothing to a sum, and is not in a mean's denominator. A contour
 * without a point gets `0` for a count and a sum, and `null` for a mean.
 */

import type { FeatureLike } from "./pack.js";

/** What an aggregate computes. */
export type AggregateOp = "count" | "sum" | "mean";

/** One field written on the contours. */
export interface AggregateSpec {
    /** What is computed. */
    op: AggregateOp;
    /** The points' field read by `sum` and `mean`; absent for `count`. */
    field?: string;
    /** The contours' field written. */
    as: string;
}

/** A value as a number, under the rule above; `null` when the value does not count. */
function numericValue(value: unknown): number | null {
    const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
    return typeof n === "number" && Number.isFinite(n) ? n : null;
}

/** The value one aggregate takes on one contour. */
function valueOf(spec: AggregateSpec, points: readonly FeatureLike[]): number | null {
    if (spec.op === "count") return points.length;
    let sum = 0;
    let counted = 0;
    for (const point of points) {
        const v = numericValue(point.properties?.[spec.field as string]);
        if (v === null) continue;
        sum += v;
        counted++;
    }
    if (spec.op === "sum") return sum;
    return counted === 0 ? null : sum / counted;
}

/**
 * Computes every aggregate on every contour.
 *
 * @param owner - Per packed point, its contour's index or `-1`.
 * @param featureIndex - Per packed point, its feature's index in `pointFeatures`.
 * @param pointFeatures - The point layer's features.
 * @param contourCount - The number of contours.
 * @param specs - The aggregates.
 * @returns Per contour, the fields to write.
 * @example
 * aggregateByContour(owner, featureIndex, points, 2, [{ op: "count", as: "n" }]);
 * // → [{ n: 3 }, { n: 0 }]
 */
export function aggregateByContour(
    owner: Int32Array,
    featureIndex: Int32Array,
    pointFeatures: readonly FeatureLike[],
    contourCount: number,
    specs: readonly AggregateSpec[]
): Record<string, number | null>[] {
    const held: FeatureLike[][] = Array.from({ length: contourCount }, () => []);
    owner.forEach((c, i) => {
        const feature = pointFeatures[featureIndex[i] as number];
        if (c >= 0 && feature) held[c]?.push(feature);
    });
    return held.map((points) =>
        Object.fromEntries(specs.map((spec) => [spec.as, valueOf(spec, points)]))
    );
}

/**
 * The contour features with their computed fields — or `null` when every contour already carries
 * exactly these values, so that a write would change nothing.
 *
 * @param contours - The contour layer's features.
 * @param values - Per contour, the fields to write.
 * @returns New features (copies: the layer's own are not touched), or `null`.
 * @example
 * withAggregates(GeoLeaf.Layers.getFeatures("departements"), values); // → features | null
 */
export function withAggregates<F extends FeatureLike>(
    contours: readonly F[],
    values: readonly Record<string, number | null>[]
): F[] | null {
    const same = contours.every((feature, c) =>
        Object.entries(values[c] ?? {}).every(
            ([key, v]) => feature.properties != null && Object.is(feature.properties[key], v)
        )
    );
    if (same) return null;
    return contours.map((feature, c) => ({
        ...feature,
        properties: { ...(feature.properties ?? {}), ...values[c] },
    }));
}
