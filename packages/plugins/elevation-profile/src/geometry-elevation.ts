/*!
 * @geoleaf-plugins/elevation-profile — Altitudes the line already carries
 *
 * A recorded track, or 3D data, holds its altitudes as the third member of each vertex.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { Vertex } from "./elevation-outcome.js";

/** Lowest altitude believed, in METRES: under the Dead Sea's shore, with room for a sounding. */
const MIN_ELEVATION_M = -500;
/** Highest altitude believed, in METRES: above Everest. */
const MAX_ELEVATION_M = 9000;

/**
 * Whether an altitude can be one, on Earth's surface.
 *
 * @param metres The altitude.
 * @returns `false` for anything not finite or out of range.
 */
export function isPlausible(metres: number): boolean {
    return Number.isFinite(metres) && metres >= MIN_ELEVATION_M && metres <= MAX_ELEVATION_M;
}

/**
 * Reads the altitude of each vertex.
 *
 * ⚠️ A line whose altitudes are ALL zero has none: several exporters write `0` for « unknown »,
 * and taking it at its word draws a circuit at sea level. A line that only touches zero is kept.
 *
 * @param line The vertices.
 * @returns One altitude per vertex, in METRES; `NaN` where there is none.
 * @example
 * vertexElevations([[6.88, 45.96, 1871], [6.89, 45.98]]); // → [1871, NaN]
 */
export function vertexElevations(line: readonly Vertex[]): Float64Array {
    const out = new Float64Array(line.length);
    let anyHeight = false;
    line.forEach((vertex, i) => {
        const z = vertex[2];
        out[i] = typeof z === "number" && isPlausible(z) ? z : NaN;
        if (out[i] !== 0 && !Number.isNaN(out[i])) anyHeight = true;
    });
    return anyHeight ? out : out.fill(NaN);
}

/**
 * Reads one value of a series, where having none is written `NaN`.
 *
 * @param values The series.
 * @param index Where to read.
 * @returns The value, `NaN` past the ends.
 */
export function valueAt(values: ArrayLike<number>, index: number): number {
    return values[index] ?? NaN;
}
