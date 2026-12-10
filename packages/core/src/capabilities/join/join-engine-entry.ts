/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Root of the join capability's lazy chunk — everything a join needs beyond the boot: the table
 * reader (with its CSV parser), the key normalization, the join and the report.
 *
 * Reached only through the capability declaration's `loader` (`join-capability.ts`), the first
 * time a layer that declares a `join` is prepared. A profile without a join never loads it.
 *
 * The table is read ONCE per layer load: a re-read from the offline store, an OGC refresh and a
 * write through `GeoLeaf.Layers` reuse it and redo only the join, since they bring new features,
 * not a new table. Once read, it is also held parsed, so that the synchronous writes join without
 * waiting (`enrichWithJoinNow`).
 *
 * A layer read from the offline store (`offline.enabled`) reads the table the last pull kept
 * (`table-keep.ts`) before the network: its joined fields come from the same snapshot as its
 * features, on the network or off it.
 */

import type { JoinDeclaration } from "../../contracts/join.contract.js";
import type { EnrichableLayerData, LayerDataReason } from "../../kernel/shared/index.js";
import { Log } from "../../utils/log/index.js";
import { joinFeatures, type JoinableFeature } from "./join-engine.js";
import { buildJoinReport, buildUnavailableReport, publishJoinReport } from "./join-report.js";
import { fetchTableText } from "./table-fetch.js";
import { keepTable, readKeptTable } from "./table-keep.js";
import { JoinTableError, resolveLimits } from "./table-limits.js";
import { parseTable, type ParsedTable } from "./table-parse.js";

const _EMPTY_TABLE: ParsedTable = { rows: [], rowsRead: 0, malformedRows: 0 };

const _tables = new Map<string, { url: string; table: Promise<ParsedTable> }>();

/** The tables of `_tables` that have been read, parsed — what a synchronous write joins with. */
const _readTables = new Map<string, { url: string; table: ParsedTable }>();

function _isText(value: unknown): value is string {
    return typeof value === "string" && value.length > 0;
}

function _isDeclaration(value: unknown): value is JoinDeclaration {
    const decl = value as Partial<JoinDeclaration> | null;
    if (!decl || typeof decl !== "object") return false;
    const fields = decl.fields;
    return (
        _isText(decl.table?.url) &&
        (decl.table.format === "csv" || decl.table.format === "json") &&
        _isText(decl.on?.feature) &&
        _isText(decl.on?.table) &&
        !!fields &&
        typeof fields === "object" &&
        Object.values(fields).every(
            (f) => _isText(f?.column) && (f.type === "number" || f.type === "string")
        )
    );
}

/** Same predicate as the loader's: the layer DECLARES that it is read from the offline store. */
function _readsOffline(def: Record<string, unknown>): boolean {
    const off = def.offline as { enabled?: unknown } | null | undefined;
    return !!off && typeof off === "object" && off.enabled === true;
}

async function _readTable(decl: JoinDeclaration, offline: boolean): Promise<ParsedTable> {
    const limits = resolveLimits(decl.table.limits);
    const kept = offline ? await readKeptTable(decl.table.url, limits.maxBytes) : null;
    const text = kept ?? (await fetchTableText(decl.table.url, limits.maxBytes));
    return parseTable(text, decl, limits);
}

function _table(
    decl: JoinDeclaration,
    def: Record<string, unknown>,
    layerId: string,
    reason: LayerDataReason
): Promise<ParsedTable> {
    const cached = _tables.get(layerId);
    if (cached && reason !== "load" && cached.url === decl.table.url) return cached.table;
    const table = _readTable(decl, _readsOffline(def));
    const url = decl.table.url;
    _tables.set(layerId, { url, table });
    _readTables.delete(layerId);
    table.then(
        (parsed) => {
            if (_tables.get(layerId)?.table === table)
                _readTables.set(layerId, { url, table: parsed });
        },
        // A failed read is not kept: the next load or refresh tries again.
        () => {
            if (_tables.get(layerId)?.table === table) _tables.delete(layerId);
        }
    );
    return table;
}

/**
 * Joins a layer's declared table onto its prepared features, in place, and publishes the report.
 * Never rejects: a table that cannot be read gives a `table-unavailable` report, and the features
 * receive `null` for each declared field.
 *
 * @param data - The layer's prepared collection.
 * @param def - The layer's definition; its `join` block drives everything.
 * @param layerId - The layer's id.
 * @param reason - Which way the data came; only a load reads the table again, and a `merge`
 *   publishes no report.
 * @example
 * await enrichWithJoin(prepared, layerDef, "unemployment", "load");
 */
export async function enrichWithJoin(
    data: EnrichableLayerData,
    def: Record<string, unknown>,
    layerId: string,
    reason: LayerDataReason
): Promise<void> {
    const features = (Array.isArray(data.features) ? data.features : []) as JoinableFeature[];
    const decl = def.join;
    if (!_isDeclaration(decl)) {
        Log.warn(`[GeoLeaf.Join] layer "${layerId}": the join declaration is incomplete — skipped`);
        publishJoinReport(buildUnavailableReport(layerId, "format", features.length));
        return;
    }
    let table: ParsedTable;
    try {
        table = await _table(decl, def, layerId, reason);
    } catch (err) {
        const cause = err instanceof JoinTableError ? err.failure : "format";
        Log.warn(`[GeoLeaf.Join] layer "${layerId}": ${(err as Error).message}`);
        joinFeatures(features, _EMPTY_TABLE, decl);
        if (reason !== "merge") {
            publishJoinReport(buildUnavailableReport(layerId, cause, features.length));
        }
        return;
    }
    _join(features, table, decl, layerId, reason);
}

/**
 * Joins and publishes the report — except for a `merge`, whose features are only those added:
 * their counts would replace the layer's report with a fraction of it.
 */
function _join(
    features: JoinableFeature[],
    table: ParsedTable,
    decl: JoinDeclaration,
    layerId: string,
    reason: LayerDataReason
): void {
    const counts = joinFeatures(features, table, decl);
    if (reason !== "merge") publishJoinReport(buildJoinReport(layerId, table, counts));
}

/**
 * Joins a layer's table onto features about to be written, synchronously, when the table is
 * already read and held parsed — the path of `GeoLeaf.Layers.setData`, `mergeFeatures` and
 * `addFeature`. Touches nothing and returns `false` otherwise (table not read yet, being read
 * again, read from another URL, or an incomplete declaration): the caller then joins through
 * {@link enrichWithJoin}.
 *
 * A `replace` publishes the report of the new collection; a `merge` publishes none.
 *
 * @param data - The collection about to be written; its features are joined in place.
 * @param def - The layer's definition; its `join` block drives everything.
 * @param layerId - The layer's id.
 * @param reason - `replace` for a whole collection, `merge` for added features.
 * @returns Whether the features were joined.
 * @example
 * if (!enrichWithJoinNow({ features }, layerDef, "unemployment", "replace")) {
 *     await enrichWithJoin({ features }, layerDef, "unemployment", "replace");
 * }
 */
export function enrichWithJoinNow(
    data: EnrichableLayerData,
    def: Record<string, unknown>,
    layerId: string,
    reason: LayerDataReason
): boolean {
    const decl = def.join;
    if (!_isDeclaration(decl)) return false;
    const read = _readTables.get(layerId);
    if (!read || read.url !== decl.table.url) return false;
    const features = (Array.isArray(data.features) ? data.features : []) as JoinableFeature[];
    _join(features, read.table, decl, layerId, reason);
    return true;
}

/**
 * Reads a layer's table from the network and keeps it on the device — the offline pull's share,
 * so that the layer's joined fields follow the same snapshot as its features. The table must pass
 * the layer's limits and carry its columns before it is kept: a table that would not join is
 * not kept over one that did. Never rejects.
 *
 * The layer's next join reads the kept table: the one held in memory for it is dropped.
 *
 * @param def - The layer's definition; nothing is kept when it declares no join.
 * @param layerId - The layer's id.
 * @returns Whether the table was kept.
 * @example
 * await keepJoinTableOffline(layerDef, "unemployment");
 */
export async function keepJoinTableOffline(
    def: Record<string, unknown>,
    layerId: string
): Promise<boolean> {
    const decl = def.join;
    if (!_isDeclaration(decl)) return false;
    try {
        const limits = resolveLimits(decl.table.limits);
        const text = await fetchTableText(decl.table.url, limits.maxBytes);
        parseTable(text, decl, limits);
        if (!(await keepTable(decl.table.url, text))) return false;
        _tables.delete(layerId);
        _readTables.delete(layerId);
        return true;
    } catch (err) {
        Log.warn(
            `[GeoLeaf.Join] layer "${layerId}": table not kept offline — ${(err as Error).message}`
        );
        return false;
    }
}
