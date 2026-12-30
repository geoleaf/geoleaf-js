/*!
 * @geoleaf-plugins/isochrone — Coverage
 *
 * Tells an answer that reaches nowhere from a real one.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { metresBetween } from "@geoleaf/host-runtime";
import type { IsochroneContour } from "./model.js";

/**
 * Below this share of what a walker crosses in the time asked, the zone reaches nowhere.
 *
 * An engine asked about a point with no road near it — at sea, or outside the area its data
 * covers — refuses nothing: it answers a success, a zone the size of one cell of its grid. Measured
 * on Valhalla: 180 to 420 metres across, whatever the mode, when the smallest real zones exceed
 * half a walk. Drawn, that speck reads as a tool that does nothing.
 */
const REACHED_SHARE = 0.25;

/** The pace of a walker, in METRES per minute: 5 km/h. */
const WALK_METRES_PER_MINUTE = 5000 / 60;

/** `[lon, lat]`. */
type Corner = [lon: number, lat: number];

/** The corners of the box around a zone, or `null` when it carries no position. */
function cornersOf(contour: IsochroneContour): [Corner, Corner] | null {
    const lons: number[] = [];
    const lats: number[] = [];
    const visit = (node: unknown): void => {
        if (!Array.isArray(node)) return;
        const [lon, lat] = node as unknown[];
        if (typeof lon === "number" && typeof lat === "number") {
            lons.push(lon);
            lats.push(lat);
        } else for (const child of node as unknown[]) visit(child);
    };
    visit(contour.geometry.coordinates);
    if (lons.length === 0) return null;
    // Reduced, not spread: a zone may carry more positions than a call takes arguments.
    const least = (values: number[]): number => values.reduce((a, b) => Math.min(a, b));
    const most = (values: number[]): number => values.reduce((a, b) => Math.max(a, b));
    return [
        [least(lons), least(lats)],
        [most(lons), most(lats)],
    ];
}

/**
 * Whether the zones reach nowhere: no road near the point, or a place the engine does not cover.
 *
 * Judged on the longest duration alone: a short one may be small for good reasons.
 *
 * @param contours - The zones of one answer.
 * @returns `false` when the answer carries no position to judge.
 */
export function reachesNowhere(contours: readonly IsochroneContour[]): boolean {
    const longest = [...contours].sort((a, b) => b.minutes - a.minutes)[0];
    const corners = longest && cornersOf(longest);
    if (!longest || !corners) return false;
    const walked = 2 * longest.minutes * WALK_METRES_PER_MINUTE;
    const [low, high] = corners;
    const across = Math.max(
        metresBetween(low, [high[0], low[1]]),
        metresBetween(low, [low[0], high[1]])
    );
    return across < walked * REACHED_SHARE;
}
