/*!
 * @geoleaf-plugins/spatial-join — Public API facade
 * © 2026 Mattieu Pottier — MIT License
 *
 * Façade only: exposes the plugin's public surface (INV-FACADE). Methods are
 * thin wrappers that delegate to internal modules — no business logic here.
 * https://geoleaf.dev
 */

import { getReport, getReports, type SpatialJoinReport } from "./report.js";
import { refreshJoin } from "./spatial-join-api.js";

/**
 * Builds the object mounted on `GeoLeaf.SpatialJoin`.
 */
export function buildPublicApi() {
    return {
        /**
         * The last report of a join: its state, its counts, where it ran.
         *
         * @param id - The join's id, as the profile declares it.
         * @returns A copy of the report, or `null` before the join's first run.
         */
        getReport(id: string): SpatialJoinReport | null {
            return getReport(id);
        },
        /**
         * The last report of every join, refused ones included.
         *
         * @returns Copies of the reports.
         */
        getReports(): SpatialJoinReport[] {
            return getReports();
        },
        /**
         * Runs a join now, without waiting for a write of its layers.
         *
         * @param id - The join's id.
         * @returns Its report once the run ends; for a refused join, its refusal; `null` for an
         *   unknown id, or when the run gave up because a layer changed meanwhile.
         */
        refresh(id: string): Promise<SpatialJoinReport | null> {
            return refreshJoin(id);
        },
    };
}
