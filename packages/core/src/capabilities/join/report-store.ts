/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The last join report of each layer.
 *
 * The report is emitted as `geoleaf:join:report`, but a reader may arrive after the emission —
 * a profile editor opened later, a test attached after boot. This store keeps the last report
 * per layer, so it can be read at any time through `GeoLeaf.Join.getReport`.
 *
 * Lives OUTSIDE the lazy join engine: the public facade reads it at boot, and must not load the
 * engine to answer « no join ran yet ».
 *
 * It also keeps the representation warning of each layer apart from its reports: the warning
 * comes from the graduated style, resolved once when the style is applied, while a report is
 * rewritten at every offline re-read and OGC refresh. Kept apart, it is carried into each of
 * them instead of being lost at the first refresh.
 */

import type { JoinReport, RepresentationWarning } from "../../contracts/join.contract.js";

const _reports = new Map<string, JoinReport>();
const _warnings = new Map<string, RepresentationWarning>();

function _withWarning(report: JoinReport): JoinReport {
    const warning = _warnings.get(report.layerId);
    const { representationWarning: _previous, ...rest } = report;
    return warning ? { ...rest, representationWarning: { ...warning } } : rest;
}

/**
 * Records a layer's report, replacing the previous one, with the layer's representation warning.
 *
 * @param report - The report about to be emitted.
 * @returns The report as recorded — the one to emit.
 * @example
 * dispatchGeoLeafEvent("geoleaf:join:report", recordJoinReport(report));
 */
export function recordJoinReport(report: JoinReport): JoinReport {
    const recorded = _withWarning(report);
    _reports.set(report.layerId, structuredClone(recorded));
    return recorded;
}

/**
 * Sets — or, with `null`, clears — the representation warning of a layer, and carries it into
 * the layer's last report.
 *
 * @param layerId - The layer's id.
 * @param warning - The warning of the style just applied, or `null` when it raises none.
 * @returns The amended report to emit again, or `null` when nothing changed or no join ran.
 * @example
 * const amended = recordRepresentationWarning("population", { code: "count-field", field: "pop" });
 * if (amended) dispatchGeoLeafEvent("geoleaf:join:report", amended);
 */
export function recordRepresentationWarning(
    layerId: string,
    warning: RepresentationWarning | null
): JoinReport | null {
    const previous = _warnings.get(layerId);
    if (previous?.code === warning?.code && previous?.field === warning?.field) return null;
    if (warning) _warnings.set(layerId, { ...warning });
    else _warnings.delete(layerId);
    const report = _reports.get(layerId);
    return report ? recordJoinReport(report) : null;
}

/**
 * The last report of a layer, as a copy.
 *
 * @param layerId - The layer's id.
 * @returns A copy of its last report, or `null` when no join ran for it.
 * @example
 * readJoinReport("unemployment")?.status; // → "complete"
 */
export function readJoinReport(layerId: string): JoinReport | null {
    const report = _reports.get(layerId);
    return report ? structuredClone(report) : null;
}
