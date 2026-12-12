/*!
 * @geoleaf-plugins/spatial-join — Reports
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What the last run of each join did, kept for `GeoLeaf.SpatialJoin.getReport(id)` and published
 * as `geoleaf:spatial-join:report` on `document`.
 *
 * The counts are the integrator's check that the join reads what they think: a point outside every
 * contour is NOT an error — a layer of points wider than its contours is normal — but a join that
 * places none of its points almost always names the wrong layer.
 */

import type { AssignmentMode } from "./engine/run-assignment.js";

/** The state of a join after its last run. */
export type JoinStatus = "ok" | "waiting" | "refused" | "error";

/** What the last run of a join did. */
export interface SpatialJoinReport {
    /** The join's id. */
    id: string;
    /**
     * `ok` (computed), `waiting` (a layer is not loaded yet), `refused` (the declaration cannot
     * run) or `error` (the run failed).
     */
    status: JoinStatus;
    /** Why, when `status` is not `ok`. */
    reason?: string;
    /** Point features read. */
    points: number;
    /** Contour features read. */
    contours: number;
    /** Points inside a contour. */
    assigned: number;
    /** Points inside no contour. */
    outside: number;
    /** Point features without a usable position, left out. */
    invalid: number;
    /** Contours that hold no point. */
    empty: number;
    /** Where the computation ran, `null` when it did not. */
    mode: AssignmentMode | null;
    /** Duration of the run in milliseconds, reading and writing included. */
    ms: number;
    /** `true` when the contours were written; `false` when their values were already these. */
    written: boolean;
    /** `true` when the contours' style was computed again on the new values. */
    restyled: boolean;
    /** Epoch milliseconds of the run. */
    at: number;
}

const _reports = new Map<string, SpatialJoinReport>();

/** Event dispatched on `document` after each run of a join. */
const REPORT_EVENT = "geoleaf:spatial-join:report";

/**
 * A report with nothing counted — the starting point of every run.
 *
 * @param id - The join's id.
 * @param status - Its state.
 * @param reason - Why, when not `ok`.
 * @returns The report.
 * @example
 * emptyReport("sites-par-zone", "waiting", "the layer \"zones\" is not loaded");
 */
export function emptyReport(id: string, status: JoinStatus, reason?: string): SpatialJoinReport {
    return {
        id,
        status,
        ...(reason === undefined ? {} : { reason }),
        points: 0,
        contours: 0,
        assigned: 0,
        outside: 0,
        invalid: 0,
        empty: 0,
        mode: null,
        ms: 0,
        written: false,
        restyled: false,
        at: Date.now(),
    };
}

/**
 * Keeps a report and publishes it.
 *
 * @param report - The report of the run that just ended.
 * @example
 * publishReport(emptyReport("sites-par-zone", "refused", "no aggregate is declared"));
 */
export function publishReport(report: SpatialJoinReport): void {
    _reports.set(report.id, report);
    document.dispatchEvent(new CustomEvent(REPORT_EVENT, { detail: { ...report } }));
}

/**
 * The last report of a join.
 *
 * @param id - The join's id.
 * @returns A copy of its report, or `null` before its first run.
 * @example
 * getReport("sites-par-zone")?.assigned; // → 6 102
 */
export function getReport(id: string): SpatialJoinReport | null {
    const report = _reports.get(id);
    return report ? { ...report } : null;
}

/**
 * The last report of every join.
 *
 * @returns Copies, in the order the joins first reported.
 * @example
 * getReports().filter((r) => r.status !== "ok");
 */
export function getReports(): SpatialJoinReport[] {
    return [..._reports.values()].map((report) => ({ ...report }));
}

/**
 * Forgets every report — when the application is taken down.
 *
 * @example
 * clearReports();
 */
export function clearReports(): void {
    _reports.clear();
}
