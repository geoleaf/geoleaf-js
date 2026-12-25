/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf GeoJSON Loader — the opt-in clock of a layer load.
 * Inert unless the host set `window.__GEOLEAF_PERF__`: every reading is then `0` and nothing
 * is logged.
 */

import type { GeoJSONLoaderLog } from "./loader-types.js";

/** Reads the `window.__GEOLEAF_PERF__` opt-in flag (perf instrumentation toggle). */
export function isLoadPerfEnabled(): boolean {
    return Boolean(Reflect.get(window, "__GEOLEAF_PERF__"));
}

/** The opt-in perf clock of a load: inert — every reading is `0` — unless perf is enabled. */
interface LoadPerfClock {
    on: boolean;
    mark(): number;
    since(start: number): number;
}

/** Reads whether perf is enabled once, and hands back the clock of one load. */
export function loadPerfClock(): LoadPerfClock {
    const on = isLoadPerfEnabled();
    return {
        on,
        mark: () => (on ? performance.now() : 0),
        since: (start) => (on ? performance.now() - start : 0),
    };
}

/**
 * Logs how a load split between conversion, style wait and `addSource` — perf enabled only.
 *
 * ⚠️ `styleWait`, not `styleFetch`. The style is requested alongside the data instead of
 * after it, so this measures the RESIDUAL wait once the data has landed — near zero when the
 * overlap worked. Reading it as the fetch duration would suggest the style became free, when
 * what changed is that it stopped being serial.
 */
export function logLoadPerfDetail(
    Log: GeoJSONLoaderLog,
    head: string,
    add: { clock: LoadPerfClock; addStart: number; features: number }
): void {
    if (!add.clock.on) return;
    const addMs = add.clock.since(add.addStart);
    Log.info(`[Perf][detail] ${head} addSource=${addMs.toFixed(1)}ms feats=${add.features}`);
}
