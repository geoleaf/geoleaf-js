/*!
 * @geoleaf-plugins/spatial-join — One run of one join
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * One run of a join, through the core's public API only: read both layers
 * (`GeoLeaf.Layers.getFeatures`), assign the points, aggregate, write the contours
 * (`GeoLeaf.Layers.setData`), compute their style again (`GeoLeaf.Layers.restyle`, core 3.27.0).
 *
 * Two rules keep a run from doing harm:
 * - **No write that changes nothing.** When every contour already carries these values, nothing
 *   is written — which is also what ends the echo of the plugin's own write.
 * - **No write of a stale copy.** The contours written are copies of those read at the start; if
 *   either layer changed while the run computed (`isStale`), writing them would undo that change.
 *   The run gives up, and the change that made it stale has already asked for the next one.
 */

import type { JoinDeclaration } from "./config.js";
import { aggregateByContour, withAggregates } from "./engine/aggregate.js";
import { packContours, packPoints, type FeatureLike } from "./engine/pack.js";
import { runAssignment } from "./engine/run-assignment.js";
import { emptyReport, type SpatialJoinReport } from "./report.js";

/** `GeoLeaf.Layers`, reduced to what a run reaches. Read at call time. */
export interface LayersSeam {
    hasLayer?(layerId: string): boolean;
    getFeatures?(layerId: string): FeatureLike[];
    setData?(layerId: string, features: FeatureLike[]): void;
    /** Core 3.27.0 and later. Without it, the values are written and the style keeps its bounds. */
    restyle?(layerId: string): Promise<boolean>;
}

/** What a run needs besides the join. */
export interface RunContext {
    layers: LayersSeam;
    useWorker: boolean;
    /** `true` once either layer changed since the run started. */
    isStale: () => boolean;
    /** Brackets the run's own write, so that its synchronous echo is not taken for a change. */
    writing: (layerId: string, on: boolean) => void;
}

/** Why the run must wait, or `null` when both layers are there. */
function missingLayer(join: JoinDeclaration, layers: LayersSeam): string | null {
    for (const layerId of [join.points, join.contours]) {
        if (!layers.hasLayer?.(layerId)) return `the layer "${layerId}" is not loaded`;
    }
    return null;
}

/**
 * Runs a join once.
 *
 * @param join - A join that passed validation.
 * @param ctx - The layers, the worker choice, and the stale and write hooks.
 * @returns Its report, or `null` when it gave up on a stale read (no report then: the next run
 *   writes it).
 * @example
 * const report = await runJoin(join, { layers: GeoLeaf.Layers, useWorker: true, isStale, writing });
 */
export async function runJoin(
    join: JoinDeclaration,
    ctx: RunContext
): Promise<SpatialJoinReport | null> {
    const t0 = performance.now();
    const missing = missingLayer(join, ctx.layers);
    if (missing) return emptyReport(join.id, "waiting", missing);

    const pointFeatures = ctx.layers.getFeatures?.(join.points) ?? [];
    const contourFeatures = ctx.layers.getFeatures?.(join.contours) ?? [];
    const contours = packContours(contourFeatures);
    const points = packPoints(pointFeatures);
    const { owner, mode } = await runAssignment(
        { ...contours, xs: points.xs, ys: points.ys, from: 0, to: contourFeatures.length },
        ctx.useWorker
    );
    if (ctx.isStale()) return null;

    const values = aggregateByContour(
        owner,
        points.featureIndex,
        pointFeatures,
        contourFeatures.length,
        join.aggregates
    );
    const next = withAggregates(contourFeatures, values);
    if (next) {
        ctx.writing(join.contours, true);
        try {
            ctx.layers.setData?.(join.contours, next);
        } finally {
            ctx.writing(join.contours, false);
        }
    }
    const restyled = next ? ((await ctx.layers.restyle?.(join.contours)) ?? false) : false;
    const held = new Set(owner);
    held.delete(-1);
    const assigned = owner.reduce((n, c) => n + (c >= 0 ? 1 : 0), 0);
    return {
        ...emptyReport(join.id, "ok"),
        points: pointFeatures.length,
        contours: contourFeatures.length,
        assigned,
        outside: owner.length - assigned,
        invalid: points.invalid,
        empty: contourFeatures.length - held.size,
        mode,
        ms: Math.round(performance.now() - t0),
        written: next !== null,
        restyled,
    };
}
