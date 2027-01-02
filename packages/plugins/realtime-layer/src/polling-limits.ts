/*!
 * @geoleaf-plugins/realtime-layer
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * polling-limits — how often a feed is asked, and how much it may answer. Read by the validation of
 * a layer and by the polling source, which is not in the same chunk.
 */

/** The largest answer a feed may bring, whatever the layer declares: 50 MiB. */
export const MAX_ANSWER_BYTES = 50 * 1024 * 1024;
const DEFAULT_INTERVAL_MS = 30_000;
/** Below, a round would start before most servers have answered the one before. */
const MIN_INTERVAL_MS = 1000;
/** The longest time a timer holds: past it, it fires at once, and again without a pause. */
const MAX_INTERVAL_MS = 2 ** 31 - 1;

/**
 * The polling interval of a layer, from what its configuration declares.
 *
 * @param value - The declared value, of any type.
 * @returns A length between one second and what a timer can hold; the default for anything that is
 *   not a positive, finite number.
 */
export function pollingInterval(value: unknown): number {
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
        return DEFAULT_INTERVAL_MS;
    }
    return Math.min(Math.max(value, MIN_INTERVAL_MS), MAX_INTERVAL_MS);
}
