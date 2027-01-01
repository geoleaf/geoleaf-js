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

/** One climb of a line, from its foot to its top. */
export interface Climb {
    /** Distance from the start to its foot, in METRES. */
    readonly from: number;
    /** Distance from the start to its top, in METRES. */
    readonly to: number;
    /** Height between the two, in METRES. */
    readonly ascent: number;
}

/** What a run of altitudes climbs and descends. Every figure is positive, in METRES. */
interface ClimbStats {
    readonly ascent: number;
    readonly descent: number;
    /** What is climbed from the start to each point: never decreases, ends at `ascent`. */
    readonly climbed: Float64Array;
    /** The climbs, in order: their ascents add up to `ascent`. */
    readonly climbs: readonly Climb[];
}

/**
 * Climb and descent of a run of altitudes, ignoring reversals lower than `reversal`.
 *
 * It sums between turning points, and not step by step: a climb is counted from its foot to its
 * top, so the threshold drops the noise without shaving every real climb by its own height.
 *
 * @param distances Distance from the start to each point, in METRES.
 * @param elevations Altitude of each point, in METRES, without a hole.
 * @param reversal Smallest reversal counted, in METRES.
 * @returns The two sums, the climb up to each point, and the climbs one by one.
 * @example
 * climbsOf(Float64Array.of(0, 9, 18, 27, 36), Float64Array.of(100, 102, 101, 150, 120));
 * // → ascent 50, descent 30, climbs [{ from: 0, to: 27, ascent: 50 }]
 */
export function climbsOf(
    distances: Float64Array,
    elevations: Float64Array,
    reversal = REVERSAL_M
): ClimbStats {
    const climbed = new Float64Array(elevations.length);
    const climbs: Climb[] = [];
    const height = (i: number): number => valueAt(elevations, i);
    let ascent = 0;
    let descent = 0;
    // Indices: of the last turning point, and of the extremes met since.
    let turn = 0;
    let low = 0;
    let high = 0;
    let direction = 0;

    /** Closes the climb from the last turning point to the highest one since. */
    const climb = (): void => {
        const rise = height(high) - height(turn);
        if (rise <= 0) return;
        // The highest reached so far, and not the altitude: a dip on the way up takes nothing back.
        let top = 0;
        for (let i = turn; i <= high; i++) {
            top = Math.max(top, height(i) - height(turn));
            climbed[i] = ascent + top;
        }
        ascent += rise;
        climbs.push({
            from: valueAt(distances, turn),
            to: valueAt(distances, high),
            ascent: rise,
        });
    };

    elevations.forEach((h, i) => {
        if (h < height(low)) low = i;
        if (h > height(high)) high = i;
        if (direction >= 0 && height(high) - h >= reversal) {
            climb();
            turn = high;
            direction = -1;
            low = i;
        } else if (direction <= 0 && h - height(low) >= reversal) {
            descent += height(turn) - height(low);
            turn = low;
            direction = 1;
            high = i;
        }
    });
    if (direction > 0) climb();
    if (direction < 0) descent += height(turn) - height(low);

    // Between two climbs, nothing is climbed.
    let reached = 0;
    climbed.forEach((metres, i) => {
        reached = Math.max(reached, metres);
        climbed[i] = reached;
    });
    return { ascent, descent, climbed, climbs };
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
