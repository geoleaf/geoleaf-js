/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Root of the join capability's lazy chunk — everything a join needs beyond the boot: the table
 * reader (with its CSV parser), the key normalization, the correspondence table, the join and the
 * report.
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
 *
 * A declared correspondence table (`recode`) is read beside the table, cached, held and kept
 * offline with it. Its failure never fails the join: the join goes on without rewriting any key,
 * the report says why, and — unlike a table read — the failure is not cached, so the next refresh
 * tries it again.
 */

import type {
    JoinDeclaration,
    JoinFailureCause,
    JoinRecodeDeclaration,
} from "../../contracts/join.contract.js";
import type { EnrichableLayerData, LayerDataReason } from "../../kernel/shared/index.js";
import { Log } from "../../utils/log/index.js";
import { buildRecodeTable, type RecodeRead } from "./code-recode.js";
import { joinFeatures, type JoinableFeature } from "./join-engine.js";
import { buildJoinReport, buildUnavailableReport, publishJoinReport } from "./join-report.js";
import { fetchTableText } from "./table-fetch.js";
import { keepTable, readKeptTable } from "./table-keep.js";
import { JoinTableError, resolveLimits } from "./table-limits.js";
import { parseTable, parseTableSource, type ParsedTable } from "./table-parse.js";

const _EMPTY_TABLE: ParsedTable = { rows: [], rowsRead: 0, malformedRows: 0 };

/** A layer's table, and its correspondence table when one is declared. */
interface JoinTables {
    main: ParsedTable;
    recode: RecodeRead | null;
}

/** The URLs a cached read answers for — a change of either one reads again. */
interface TableUrls {
    url: string;
    recodeUrl: string | null;
}

const _tables = new Map<string, TableUrls & { tables: Promise<JoinTables> }>();

/** The tables of `_tables` that have been read, parsed — what a synchronous write joins with. */
const _readTables = new Map<string, TableUrls & { tables: JoinTables }>();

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

function _isRecodeDeclaration(value: unknown): value is JoinRecodeDeclaration {
    const recode = value as Partial<JoinRecodeDeclaration> | null;
    return (
        !!recode &&
        typeof recode === "object" &&
        _isText(recode.table?.url) &&
        (recode.table.format === "csv" || recode.table.format === "json") &&
        _isText(recode.from) &&
        _isText(recode.to)
    );
}

function _urls(decl: JoinDeclaration): TableUrls {
    const recodeUrl = (decl.recode as { table?: { url?: unknown } } | undefined)?.table?.url;
    return { url: decl.table.url, recodeUrl: _isText(recodeUrl) ? recodeUrl : null };
}

function _sameUrls(a: TableUrls, b: TableUrls): boolean {
    return a.url === b.url && a.recodeUrl === b.recodeUrl;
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

function _failure(err: unknown): JoinFailureCause {
    return err instanceof JoinTableError ? err.failure : "format";
}

/** Reads and checks a declared correspondence table. Never rejects: a failure is an outcome. */
async function _readRecode(
    decl: JoinDeclaration,
    layerId: string,
    offline: boolean
): Promise<RecodeRead | null> {
    if (decl.recode === undefined) return null;
    if (!_isRecodeDeclaration(decl.recode)) {
        Log.warn(`[GeoLeaf.Join] layer "${layerId}": the recode declaration is incomplete`);
        return { ok: false, cause: "format" };
    }
    const recode = decl.recode;
    try {
        const limits = resolveLimits(recode.table.limits);
        const kept = offline ? await readKeptTable(recode.table.url, limits.maxBytes) : null;
        const text = kept ?? (await fetchTableText(recode.table.url, limits.maxBytes));
        const parsed = parseTableSource(text, recode.table, [recode.from, recode.to], limits);
        return { ok: true, table: buildRecodeTable(parsed, recode, decl.keys) };
    } catch (err) {
        Log.warn(`[GeoLeaf.Join] layer "${layerId}": recode table — ${(err as Error).message}`);
        return { ok: false, cause: _failure(err) };
    }
}

async function _readBoth(
    decl: JoinDeclaration,
    layerId: string,
    offline: boolean
): Promise<JoinTables> {
    const [main, recode] = await Promise.all([
        _readTable(decl, offline),
        _readRecode(decl, layerId, offline),
    ]);
    return { main, recode };
}

function _tablesOf(
    decl: JoinDeclaration,
    def: Record<string, unknown>,
    layerId: string,
    reason: LayerDataReason
): Promise<JoinTables> {
    const urls = _urls(decl);
    const cached = _tables.get(layerId);
    if (cached && reason !== "load" && _sameUrls(cached, urls)) return cached.tables;
    const tables = _readBoth(decl, layerId, _readsOffline(def));
    _tables.set(layerId, { ...urls, tables });
    _readTables.delete(layerId);
    const current = (): boolean => _tables.get(layerId)?.tables === tables;
    tables.then(
        (read) => {
            if (!current()) return;
            // A failed correspondence read is used once, never held: the next refresh tries again.
            if (read.recode?.ok === false) _tables.delete(layerId);
            else _readTables.set(layerId, { ...urls, tables: read });
        },
        // A failed read is not kept: the next load or refresh tries again.
        () => {
            if (current()) _tables.delete(layerId);
        }
    );
    return tables;
}

/**
 * Joins a layer's declared table onto its prepared features, in place, and publishes the report.
 * Never rejects: a table that cannot be read gives a `table-unavailable` report, and the features
 * receive `null` for each declared field. A declared correspondence table that cannot be read
 * rewrites no key, and the report's `recode` says why.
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
    let tables: JoinTables;
    try {
        tables = await _tablesOf(decl, def, layerId, reason);
    } catch (err) {
        const cause = _failure(err);
        Log.warn(`[GeoLeaf.Join] layer "${layerId}": ${(err as Error).message}`);
        joinFeatures(features, _EMPTY_TABLE, decl);
        if (reason !== "merge") {
            publishJoinReport(buildUnavailableReport(layerId, cause, features.length));
        }
        return;
    }
    _join(features, tables, decl, layerId, reason);
}

/**
 * Joins and publishes the report — except for a `merge`, whose features are only those added:
 * their counts would replace the layer's report with a fraction of it.
 */
function _join(
    features: JoinableFeature[],
    tables: JoinTables,
    decl: JoinDeclaration,
    layerId: string,
    reason: LayerDataReason
): void {
    const recode = tables.recode?.ok ? tables.recode.table : null;
    const counts = joinFeatures(features, tables.main, decl, recode);
    if (reason !== "merge") {
        publishJoinReport(buildJoinReport(layerId, tables.main, counts, tables.recode));
    }
}

/**
 * Joins a layer's table onto features about to be written, synchronously, when the table is
 * already read and held parsed — the path of `GeoLeaf.Layers.setData`, `mergeFeatures` and
 * `addFeature`. Touches nothing and returns `false` otherwise (table not read yet, being read
 * again, read from another URL or with another correspondence table, or an incomplete
 * declaration): the caller then joins through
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
    if (!read || !_sameUrls(read, _urls(decl))) return false;
    const features = (Array.isArray(data.features) ? data.features : []) as JoinableFeature[];
    _join(features, read.tables, decl, layerId, reason);
    return true;
}

/**
 * Reads a layer's table from the network and keeps it on the device — the offline pull's share,
 * so that the layer's joined fields follow the same snapshot as its features. The table must pass
 * the layer's limits and carry its columns before it is kept: a table that would not join is
 * not kept over one that did. Never rejects.
 *
 * A declared correspondence table is kept the same way, checked against its own limits and
 * columns. Its failure does not undo the table's: the join works without it, and says so.
 *
 * The layer's next join reads the kept tables: the ones held in memory for it are dropped.
 *
 * @param def - The layer's definition; nothing is kept when it declares no join.
 * @param layerId - The layer's id.
 * @returns Whether the table was kept — the correspondence table's outcome is only logged.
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
        await _keepRecodeOffline(decl, layerId);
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

/** Keeps a declared correspondence table beside the table. Never rejects; a failure is logged. */
async function _keepRecodeOffline(decl: JoinDeclaration, layerId: string): Promise<void> {
    if (!_isRecodeDeclaration(decl.recode)) return;
    const recode = decl.recode;
    try {
        const limits = resolveLimits(recode.table.limits);
        const text = await fetchTableText(recode.table.url, limits.maxBytes);
        parseTableSource(text, recode.table, [recode.from, recode.to], limits);
        if (await keepTable(recode.table.url, text)) return;
        Log.warn(`[GeoLeaf.Join] layer "${layerId}": recode table not kept offline`);
    } catch (err) {
        Log.warn(
            `[GeoLeaf.Join] layer "${layerId}": recode table not kept offline — ` +
                (err as Error).message
        );
    }
}
