/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Join capability — public API surface, mounted on `GeoLeaf.Join` via `api/geoleaf.join.ts`.
 *
 * Reads the per-layer report store, which lives outside the lazy engine: asking for a report
 * never loads the engine. `classify` loads the graduated-styles chunk, never the join engine.
 */

import type { JoinReport } from "../../contracts/join.contract.js";
import type { ClassBreaks, ClassMethod } from "./class-breaks.js";
import { loadClassesEngine } from "./join-capability.js";
import { readJoinReport } from "./report-store.js";

/** The object mounted on `GeoLeaf.Join`. */
export interface JoinPublicApi {
    /**
     * The last join report of a layer — the same object `geoleaf:join:report` carried, for a
     * reader that arrives after the emission.
     *
     * @param layerId - The layer's id.
     * @returns A copy of the last report, or `null` when no join ran for this layer.
     * @example
     * const report = GeoLeaf.Join.getReport("unemployment");
     * if (report && report.status !== "complete") console.warn(report.featuresWithoutRow);
     */
    getReport(layerId: string): JoinReport | null;

    /**
     * Class bounds of a list of values — the computation a graduated style's `classes` block
     * runs on its layer, offered to whoever proposes bounds before a style is written.
     * Asynchronous: the computation is a lazy chunk, loaded on first call.
     *
     * @param values - The values; only finite numbers are classified, the rest is "no data".
     * @param options - `method` (`quantile`, `jenks` for natural breaks, `equal`) and `count`
     *   (2 to 9).
     * @returns Ascending bounds (`breaks`, one more than the classes), `merged` when the values
     *   allowed fewer classes than asked, and the counts; `null` when no value is a number.
     * @throws {RangeError} (as a rejection) When the method is unknown or the count out of range.
     * @example
     * const result = await GeoLeaf.Join.classify([1, 2, 3, 10, 11, 12], { method: "jenks", count: 2 });
     * result?.breaks; // → [1, 3, 12]
     */
    classify(
        values: readonly unknown[],
        options: { method: ClassMethod; count: number }
    ): Promise<ClassBreaks | null>;
}

/**
 * Builds the object mounted on `GeoLeaf.Join`.
 *
 * @returns The public API.
 */
export function buildPublicApi(): JoinPublicApi {
    return {
        getReport: (layerId: string) => readJoinReport(layerId),
        classify: async (values, options) => (await loadClassesEngine()).classify(values, options),
    };
}
