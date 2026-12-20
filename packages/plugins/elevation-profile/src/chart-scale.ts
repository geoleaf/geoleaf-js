/*!
 * @geoleaf-plugins/elevation-profile — Scales of the chart
 *
 * What the chart needs to know before drawing: which altitudes it spans, where the graduations
 * stand, which stretches share a slope class, and what the line is at a given distance.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { Position } from "./elevation-outcome.js";
import { valueAt } from "./geometry-elevation.js";
import type { ElevationProfile } from "./line-profile.js";

/**
 * Least difference of altitude the chart spans, in METRES. A towpath drawn over its own 4 m would
 * look like a mountain, out of the noise of the elevation model.
 */
const LEAST_SPAN_M = 60;

/** A stretch of the line whose points share a slope class. */
interface SlopeRun {
    readonly slopeClass: number;
    /** Index of its first point. */
    readonly from: number;
    /** Index of its last point, which the next stretch starts on. */
    readonly to: number;
}

/** The line at one distance from its start. */
export interface LinePoint {
    readonly position: Position;
    /** METRES from the start. */
    readonly distance: number;
    /** METRES. */
    readonly elevation: number;
    /** PERCENT, positive uphill. */
    readonly slope: number;
}

/**
 * The altitudes the chart spans: those of the line with a little air, and never less than 60 m.
 *
 * @param min Lowest altitude of the line.
 * @param max Highest.
 * @returns The two bounds.
 */
export function elevationDomain(min: number, max: number): readonly [number, number] {
    const missing = Math.max(0, LEAST_SPAN_M - (max - min)) / 2;
    const air = Math.max(max - min, LEAST_SPAN_M) * 0.08;
    return [min - missing - air, max + missing + air];
}

/**
 * Round graduations inside a range: multiples of 1, 2 or 5 times a power of ten.
 *
 * @param min Lower bound.
 * @param max Upper bound.
 * @param most The most graduations wanted, one at least.
 * @returns The graduations, ascending.
 * @example
 * roundTicks(1873, 2352, 4); // [2000, 2200]
 */
export function roundTicks(min: number, max: number, most: number): number[] {
    const span = max - min;
    if (!(span > 0)) return [];
    const raw = span / Math.max(1, most);
    const power = 10 ** Math.floor(Math.log10(raw));
    const step = power * ([1, 2, 5].find((m) => m * power >= raw) ?? 10);
    const ticks: number[] = [];
    // `+ 0`: a range starting below zero would otherwise count « -0 » among its graduations.
    for (let k = Math.ceil(min / step); k * step <= max; k++) ticks.push(k * step + 0);
    return ticks;
}

/**
 * Groups the points by slope class. Two thousand points give a few dozen shapes to draw, not two
 * thousand.
 *
 * @param classes The class at each point.
 * @returns The stretches, end to end.
 */
export function slopeRuns(classes: Uint8Array): SlopeRun[] {
    const runs: SlopeRun[] = [];
    const last = classes.length - 1;
    let from = 0;
    for (let i = 1; i <= last; i++) {
        if (i < last && classes[i] === classes[from]) continue;
        runs.push({ slopeClass: valueAt(classes, from), from, to: i });
        from = i;
    }
    return runs;
}

/**
 * The line at a distance from its start, between the two points around it.
 *
 * @param profile The profile. Its points are evenly spaced.
 * @param distance METRES; brought within the line.
 * @returns The position, altitude and slope there.
 */
export function pointAt(profile: ElevationProfile, distance: number): LinePoint {
    const { positions, elevations, slopes, length } = profile;
    const at = Math.min(length, Math.max(0, distance));
    const last = positions.length - 1;
    const exact = (at / length) * last;
    const i = Math.min(last - 1, Math.floor(exact));
    const t = exact - i;
    const mix = (a: number, b: number): number => a + (b - a) * t;
    const [lonA, latA] = positions[i] as Position;
    const [lonB, latB] = positions[i + 1] as Position;
    return {
        position: [mix(lonA, lonB), mix(latA, latB)],
        distance: at,
        elevation: mix(valueAt(elevations, i), valueAt(elevations, i + 1)),
        slope: mix(valueAt(slopes, i), valueAt(slopes, i + 1)),
    };
}
