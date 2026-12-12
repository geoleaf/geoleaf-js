/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The exact count and capped sample of keys a join report lists — shared by the join and by the
 * correspondence table, so that every list of keys in a report has the same shape and the same cap.
 */

import type { KeySample } from "../../contracts/join.contract.js";

/** How many keys a sample lists. The counts are always exact. */
const SAMPLE_SIZE = 20;

/**
 * Counts every occurrence, and keeps the first distinct keys up to the sample size.
 *
 * @example
 * const missing = new SampleCollector();
 * missing.add("01001");
 * missing.add(); // counted, nothing to show
 * missing.toSample(); // → { count: 2, sample: ["01001"] }
 */
export class SampleCollector {
    count = 0;
    private readonly _keys = new Set<string>();

    /** Counts one occurrence; a key, when there is one, joins the sample while it has room. */
    add(key?: string): void {
        this.count++;
        if (key !== undefined && this._keys.size < SAMPLE_SIZE) this._keys.add(key);
    }

    /** The count and the sampled keys, in the order they were first met. */
    toSample(): KeySample {
        return { count: this.count, sample: [...this._keys] };
    }
}
