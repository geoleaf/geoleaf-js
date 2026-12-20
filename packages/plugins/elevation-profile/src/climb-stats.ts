/*!
 * @geoleaf-plugins/elevation-profile — Climb, descent and slopes
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Climb, descent and slopes: pure arithmetic over the points of a profile, whatever their origin.
 */
import { valueAt } from "./geometry-elevation.js";

/**
 * Smallest reversal that counts as a climb or a descent, in METRES.
 *
 * ⚠️ Elevation models are noisy: summed as they are, the metre-high teeth of a flat path add up to
 * hundreds of metres of climb. Under this height a reversal is taken for noise. Measured on one
 * mountain path with three elevation models: their climbs differ by 5 % with no threshold, and by
 * 2 % from ten metres on.
 */
const REVERSAL_M = 10;

/** Distance a slope is measured over, in METRES. Shorter, it is the noise that is measured. */
const SLOPE_SPAN_M = 60;

/** Climb and descent, both positive, in METRES. */
interface Climb {
    readonly ascent: number;
    readonly descent: number;
}

/**
 * Climb and descent of a run of altitudes, ignoring reversals lower than `reversal`.
 *
 * It sums between turning points, and not step by step: a climb is counted from its foot to its
 * top, so the threshold drops the noise without shaving every real climb by its own height.
 *
 * @param elevations Altitudes in order, in METRES, without a hole.
 * @param reversal Smallest reversal counted, in METRES.
 * @returns The two sums.
 * @example
 * climbOf([100, 102, 101, 150, 120]); // → { ascent: 50, descent: 30 }
 */
export function climbOf(elevations: Iterable<number>, reversal = REVERSAL_M): Climb {
    let ascent = 0;
    let descent = 0;
    const [start = 0] = elevations;
    let turn = start;
    let low = turn;
    let high = turn;
    let direction = 0;
    for (const h of elevations) {
        low = Math.min(low, h);
        high = Math.max(high, h);
        if (direction >= 0 && high - h >= reversal) {
            ascent += high - turn;
            turn = high;
            direction = -1;
            low = h;
        } else if (direction <= 0 && h - low >= reversal) {
            descent += turn - low;
            turn = low;
            direction = 1;
            high = h;
        }
    }
    if (direction > 0) ascent += high - turn;
    if (direction < 0) descent += turn - low;
    return { ascent, descent };
}

/**
 * Slope at each point, in PERCENT, signed: positive uphill.
 *
 * @param distances Distance from the start to each point, in METRES, evenly spaced.
 * @param elevations Altitude of each point, in METRES.
 * @returns One slope per point.
 */
export function slopesOf(distances: Float64Array, elevations: Float64Array): Float64Array {
    const last = distances.length - 1;
    const step = last > 0 ? valueAt(distances, last) / last : 0;
    const reach = Math.max(1, Math.round(SLOPE_SPAN_M / 2 / step));
    return Float64Array.from(distances, (_, i) => {
        const a = Math.max(0, i - reach);
        const b = Math.min(last, i + reach);
        const run = valueAt(distances, b) - valueAt(distances, a);
        const rise = valueAt(elevations, b) - valueAt(elevations, a);
        return run > 0 ? (rise / run) * 100 : 0;
    });
}

/**
 * Class of each slope: how many of the bounds its steepness reaches, up or down alike.
 *
 * @param slopes Slopes in PERCENT.
 * @param bounds Lower bound of each class but the first, ascending.
 * @returns One class per slope, from `0` to `bounds.length`.
 * @example
 * slopeClassesOf([3, -12, 25], [5, 10, 15, 20]); // → [0, 2, 4]
 */
export function slopeClassesOf(slopes: ArrayLike<number>, bounds: readonly number[]): Uint8Array {
    return Uint8Array.from(slopes, (slope) => bounds.filter((b) => Math.abs(slope) >= b).length);
}
