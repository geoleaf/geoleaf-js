/*!
 * @geoleaf-plugins/navigation — What is left to climb
 *
 * Reads an elevation profile at a place of the circuit: the altitude there, the climb left to the
 * end, and the climb coming up. Pure arithmetic.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What this package reads of an elevation profile — `GeoLeaf.ElevationProfile.compute()` answers it.
 *
 * ⚠️ Written here and not imported: guidance works without that plugin, and must build without it.
 */
export interface ElevationReading {
    /** Distance from the start to each point, in METRES. */
    readonly distances: ArrayLike<number>;
    /** Altitude of each point, in METRES. */
    readonly elevations: ArrayLike<number>;
    /** Climb from the start to each point, in METRES: never decreases. */
    readonly climbed: ArrayLike<number>;
    /** The climbs, in order. */
    readonly climbs: readonly {
        readonly from: number;
        readonly to: number;
        readonly ascent: number;
    }[];
}

/** The climb coming up, or the one under way. */
export interface NextClimb {
    /** Which one: the same value for as long as it is the same climb. */
    readonly id: number;
    /** Distance to its foot, in METRES; `0` once on it. */
    readonly distance: number;
    /** What is left of it to climb, in METRES. */
    readonly ascent: number;
    /** Distance left to its top, from its foot or from the walker on it. METRES. */
    readonly length: number;
}

/** What the profile says at a place of the circuit. */
export interface ClimbAhead {
    /** Altitude of the place, in METRES, read on the profile. */
    readonly altitude: number;
    /** What is left to climb to the end, in METRES. */
    readonly left: number;
    /** The climb to announce, or `null` when none is near. */
    readonly next: NextClimb | null;
}

/** A climb is announced this far from its foot, in METRES. */
const ANNOUNCE_M = 200;

/** Under this height, in METRES, a climb counts in the total and is not announced. */
const WORTH_SAYING_M = 20;

/**
 * Up to this distance behind the farthest place reached, in METRES, the walker has not gone back:
 * it is the noise of the sensor, and the climb left must not rise. Past it they have, or the
 * farthest place was a false fix — kept, it would hide the real climb for the rest of the way.
 */
const STEP_BACK_M = 100;

/** The value of `values` at `distance`, between the two points around it. */
function valueAt(
    distances: ArrayLike<number>,
    values: ArrayLike<number>,
    distance: number
): number {
    let low = 0;
    let high = distances.length - 1;
    while (high - low > 1) {
        const middle = (low + high) >> 1;
        if ((distances[middle] ?? 0) <= distance) low = middle;
        else high = middle;
    }
    const from = distances[low] ?? 0;
    const to = distances[high] ?? from;
    const share = to > from ? Math.min(1, Math.max(0, (distance - from) / (to - from))) : 0;
    const a = values[low] ?? NaN;
    return a + ((values[high] ?? a) - a) * share;
}

/** Whether what a plugin handed over can be read: an older version has no climbs. */
export function isReadable(profile: Partial<ElevationReading>): profile is ElevationReading {
    const { distances, elevations, climbed, climbs } = profile;
    return (
        Array.isArray(climbs) &&
        !!distances &&
        distances.length > 1 &&
        elevations?.length === distances.length &&
        climbed?.length === distances.length
    );
}

/**
 * Follows a profile along a circuit.
 *
 * @param profile The profile of the circuit.
 * @returns A function giving what to show at a place of it.
 */
export function createClimbReader(
    profile: ElevationReading
): (travelled: number, remaining: number) => ClimbAhead {
    const { distances, elevations, climbed, climbs } = profile;
    const length = distances[distances.length - 1] ?? 0;
    const total = climbed[climbed.length - 1] ?? 0;
    let farthest = 0;

    return (travelled, remaining) => {
        // The two measure the same line, each in its own way: the profile's scale is the one kept.
        const whole = travelled + remaining;
        const here = whole > 0 ? (travelled / whole) * length : 0;
        farthest = here < farthest - STEP_BACK_M ? here : Math.max(farthest, here);
        const done = valueAt(distances, climbed, farthest);

        let next: NextClimb | null = null;
        for (const [id, climb] of climbs.entries()) {
            if (climb.to <= farthest || climb.ascent < WORTH_SAYING_M) continue;
            const distance = Math.max(0, climb.from - farthest);
            if (distance > ANNOUNCE_M) break;
            const ascent =
                distance > 0 ? climb.ascent : valueAt(distances, climbed, climb.to) - done;
            // Its last steps are flat as often as not: nothing is left to say of it.
            if (Math.round(ascent) < 1) continue;
            next = { id, distance, ascent, length: climb.to - Math.max(climb.from, farthest) };
            break;
        }
        return {
            altitude: valueAt(distances, elevations, here),
            left: Math.max(0, total - done),
            next,
        };
    };
}
