/*!
 * @geoleaf-plugins/elevation-profile — Regular points along a line
 *
 * Vertices are never evenly spaced, and a climb summed over them depends on who drew the line.
 * The line is cut into equal steps first; everything else reads those.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { metresBetween } from "@geoleaf/host-runtime";
import type { Position, Vertex } from "./elevation-outcome.js";
import { valueAt } from "./geometry-elevation.js";

/** How a line is cut. */
interface Sampling {
    /** Distance wanted between two points, in METRES. */
    readonly stepMetres: number;
    /** Most points a line may give: the step grows to stay under it. */
    readonly maxPoints: number;
}

/** A line cut into equal steps. The first and last points are the line's own. */
export interface SampledLine {
    readonly positions: readonly Position[];
    /** Distance from the start to each point, in METRES. */
    readonly distances: Float64Array;
    /** Altitude of each point, in METRES; `NaN` where the vertices around it have none. */
    readonly elevations: Float64Array;
    /** Length of the line, in METRES. */
    readonly length: number;
}

/** Longitude brought within half a turn of `from`, so a line across the antimeridian goes on. */
function near(from: number, lon: number): number {
    return lon - 360 * Math.round((lon - from) / 360);
}

/**
 * Cuts a line into equal steps, interpolating position and altitude along each segment.
 *
 * @param line The vertices, at least two.
 * @param vertexZ One altitude per vertex, `NaN` where there is none.
 * @param sampling The step wanted, and the most points allowed.
 * @returns The points, or `null` when the line has no length.
 * @example
 * resampleLine([[0, 0], [0, 0.001]], new Float64Array(2), { stepMetres: 10, maxPoints: 2000 });
 * // 111 m → 13 points, 9.3 m apart
 */
export function resampleLine(
    line: readonly Vertex[],
    vertexZ: Float64Array,
    sampling: Sampling
): SampledLine | null {
    const along = new Float64Array(line.length);
    const lon = Float64Array.from(line, (v) => valueAt(v, 0));
    const lat = Float64Array.from(line, (v) => valueAt(v, 1));
    let length = 0;
    for (let i = 1; i < line.length; i++) {
        length += metresBetween(
            [valueAt(lon, i - 1), valueAt(lat, i - 1)],
            [valueAt(lon, i), valueAt(lat, i)]
        );
        along[i] = length;
    }
    if (!(length > 0)) return null;

    const steps = Math.max(
        1,
        Math.min(Math.ceil(length / sampling.stepMetres), sampling.maxPoints - 1)
    );
    const positions: Position[] = [];
    const distances = new Float64Array(steps + 1);
    const elevations = new Float64Array(steps + 1);
    let seg = 1;
    for (let i = 0; i <= steps; i++) {
        // The last point is the line's end, not the sum of the steps: rounding would miss it.
        const d = i === steps ? length : (length * i) / steps;
        while (seg < line.length - 1 && valueAt(along, seg) < d) seg++;
        const from = valueAt(along, seg - 1);
        const span = valueAt(along, seg) - from;
        const t = span > 0 ? (d - from) / span : 1;
        const lonA = valueAt(lon, seg - 1);
        const latA = valueAt(lat, seg - 1);
        positions.push([
            lonA + (near(lonA, valueAt(lon, seg)) - lonA) * t,
            latA + (valueAt(lat, seg) - latA) * t,
        ]);
        distances[i] = d;
        elevations[i] = mix(valueAt(vertexZ, seg - 1), valueAt(vertexZ, seg), t);
    }
    return { positions, distances, elevations, length };
}

/**
 * Altitude between two vertices. On a vertex, that vertex alone is read: a neighbour without an
 * altitude must not erase the one it has (`NaN * 0` is `NaN`).
 */
function mix(a: number, b: number, t: number): number {
    if (t <= 0) return a;
    if (t >= 1) return b;
    return a + (b - a) * t;
}
