/*!
 * @geoleaf-plugins/elevation-profile — Walking time
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The walking time printed on alpine signposts (DIN 33466).
 */

/** Pace on the flat, in METRES per hour. */
const FLAT_M_H = 4000;
/** Pace uphill, in METRES of climb per hour. */
const UP_M_H = 300;
/** Pace downhill, in METRES of descent per hour. */
const DOWN_M_H = 500;

/**
 * Time a walker takes, pauses excluded.
 *
 * The time of the distance and the time of the heights are worked out apart; the longer one
 * counts whole, the shorter one for half.
 *
 * @param length Length of the walk, in METRES.
 * @param ascent Total climb, in METRES.
 * @param descent Total descent, in METRES.
 * @returns The time, in SECONDS.
 * @example
 * walkingSeconds(8000, 600, 0); // 2 h on the flat, 2 h up → 3 h → 10800
 */
export function walkingSeconds(length: number, ascent: number, descent: number): number {
    const along = length / FLAT_M_H;
    const heights = ascent / UP_M_H + descent / DOWN_M_H;
    return (Math.max(along, heights) + Math.min(along, heights) / 2) * 3600;
}
