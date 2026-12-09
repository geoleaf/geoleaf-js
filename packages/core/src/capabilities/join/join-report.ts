/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The join report — what a join did, said in three places: the `geoleaf:join:report` event, the
 * console, and the per-layer store read by `GeoLeaf.Join.getReport`.
 *
 * It cannot be switched off. A join that loses territories without saying so — keys of another
 * vintage, leading zeros dropped by a spreadsheet — draws a map that is wrong AND credible.
 *
 * - `complete` is logged at info level; every other status at warn level, which is recorded
 *   whatever the log level.
 * - Rows without a feature are said, not shouted: most statistics tables mix aggregates
 *   (a country total, a region) with the territories the map draws.
 * - `empty` quotes a few keys of each side, so the difference of form shows at a glance.
 */

import type {
    JoinFailureCause,
    JoinReport,
    JoinStatus,
    KeySample,
} from "../../contracts/join.contract.js";
import { dispatchGeoLeafEvent } from "../../kernel/events/index.js";
import { Log } from "../../utils/log/index.js";
import type { JoinCounts } from "./join-engine.js";
import { recordJoinReport } from "./report-store.js";

/** What the table reader returned, for the report. */
interface TableMeta {
    rowsRead: number;
    malformedRows: number;
}

const NO_KEYS: KeySample = { count: 0, sample: [] };

function _status(counts: JoinCounts): JoinStatus {
    if (counts.joined === 0) return "empty";
    return counts.featuresWithoutRow.count === 0 ? "complete" : "partial";
}

/**
 * Builds the report of a join that ran.
 *
 * @param layerId - The layer's id.
 * @param table - The counts of the table read.
 * @param counts - The counts of the join.
 * @returns The report.
 * @example
 * const report = buildJoinReport("unemployment", table, joinFeatures(features, table, decl));
 */
export function buildJoinReport(layerId: string, table: TableMeta, counts: JoinCounts): JoinReport {
    return {
        layerId,
        status: _status(counts),
        rowsRead: table.rowsRead,
        malformedRows: table.malformedRows,
        rowsSelected: counts.rowsSelected,
        joined: counts.joined,
        featuresWithoutRow: counts.featuresWithoutRow,
        rowsWithoutFeature: counts.rowsWithoutFeature,
        duplicateKeys: counts.duplicateKeys,
        ignoredKeys: counts.ignoredKeys,
        invalidValues: counts.invalidValues,
        overwrittenFields: counts.overwrittenFields,
    };
}

/**
 * Builds the report of a table that could not be read: the layer is drawn, without the values.
 *
 * @param layerId - The layer's id.
 * @param cause - The category of the failure.
 * @param featureCount - The layer's features, all left without a row.
 * @returns The report, status `table-unavailable`.
 * @example
 * buildUnavailableReport("unemployment", "network", 101).featuresWithoutRow.count; // → 101
 */
export function buildUnavailableReport(
    layerId: string,
    cause: JoinFailureCause,
    featureCount: number
): JoinReport {
    return {
        layerId,
        status: "table-unavailable",
        cause,
        rowsRead: 0,
        malformedRows: 0,
        rowsSelected: 0,
        joined: 0,
        featuresWithoutRow: { count: featureCount, sample: [] },
        rowsWithoutFeature: NO_KEYS,
        duplicateKeys: NO_KEYS,
        ignoredKeys: 0,
        invalidValues: {},
        overwrittenFields: [],
    };
}

function _summary(report: JoinReport): string {
    const total = report.joined + report.featuresWithoutRow.count;
    const parts = [
        `[GeoLeaf.Join] layer "${report.layerId}": ${report.status}`,
        `${report.joined}/${total} features joined`,
        `${report.rowsSelected}/${report.rowsRead} rows kept`,
    ];
    if (report.rowsWithoutFeature.count)
        parts.push(`${report.rowsWithoutFeature.count} rows without a feature`);
    if (report.duplicateKeys.count)
        parts.push(`${report.duplicateKeys.count} duplicate keys refused`);
    if (report.malformedRows) parts.push(`${report.malformedRows} malformed rows`);
    if (report.overwrittenFields.length)
        parts.push(`replaced: ${report.overwrittenFields.join(", ")}`);
    return parts.join(" · ");
}

function _hint(report: JoinReport): string | null {
    if (report.status === "table-unavailable") {
        return `table unavailable (${report.cause}) — the layer is drawn without the joined values`;
    }
    if (report.status !== "empty") return null;
    const features = report.featuresWithoutRow.sample.slice(0, 3).join(", ");
    const rows = report.rowsWithoutFeature.sample.slice(0, 3).join(", ");
    return (
        `no feature joined: the keys differ in form or vintage — features [${features}], ` +
        `table [${rows}]; declare join.keys to bring them together`
    );
}

/**
 * Publishes a report: the store, the console, then the event.
 *
 * @param built - The report to publish; the layer's representation warning is carried into it.
 * @example
 * publishJoinReport(buildJoinReport("unemployment", table, counts));
 */
export function publishJoinReport(built: JoinReport): void {
    const report = recordJoinReport(built);
    const hint = _hint(report);
    if (report.status === "complete") Log.info(_summary(report));
    else Log.warn(hint ? `${_summary(report)} — ${hint}` : _summary(report), report);
    dispatchGeoLeafEvent("geoleaf:join:report", report);
}
