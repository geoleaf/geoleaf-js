/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Parsing of a join table — CSV or JSON text into rows that carry only the columns the join uses.
 *
 * Hostile input is the working assumption:
 *
 * - CSV is read by papaparse, an RFC 4180 reader, in ARRAY mode: the header is ours to map, so a
 *   column named `__proto__` never becomes a key assignment on a plain object. Type guessing is
 *   off — `01001` stays `01001`.
 * - Every kept row is an object with a NULL prototype, and holds only the columns the
 *   declaration names; the other cells never leave this module.
 * - The shape is checked: every column the declaration names must exist, or the table is refused
 *   as `missing-columns` — which is also what an HTML error page or a quota message served with a
 *   success status looks like.
 * - A row that does not have the header's shape is COUNTED and set aside; it never shifts its
 *   cells into a neighbour.
 */

import Papa from "papaparse";
import type {
    JoinDeclaration,
    JoinLimits,
    JoinTableSource,
} from "../../contracts/join.contract.js";
import { hasUnsafeSegment } from "../../utils/general/object-path-guard.js";
import { JoinTableError } from "./table-limits.js";

const BOM = String.fromCharCode(0xfeff);

function _withoutBom(text: string): string {
    return text.startsWith(BOM) ? text.slice(1) : text;
}

/** One row: the used columns only, on a null prototype. */
export type TableRow = Record<string, unknown>;

/** A parsed table. */
export interface ParsedTable {
    rows: TableRow[];
    /** Data rows read, malformed ones included. */
    rowsRead: number;
    /** Rows set aside for not having the header's shape. */
    malformedRows: number;
}

/**
 * The columns a declaration reads: the key column, the `where` columns and the field columns.
 *
 * @param decl - The layer's join declaration.
 * @returns The distinct column names.
 * @example
 * usedColumns({ on: { feature: "code", table: "GEO" }, fields: { v: { column: "VAL", type: "number" } }, table })
 * // → ["GEO", "VAL"]
 */
function usedColumns(decl: JoinDeclaration): string[] {
    const columns = new Set<string>([decl.on.table]);
    for (const column of Object.keys(decl.where ?? {})) columns.add(column);
    for (const field of Object.values(decl.fields)) columns.add(field.column);
    return [...columns];
}

function _checkCell(value: unknown, limits: JoinLimits): void {
    if (typeof value === "string" && value.length > limits.maxCellLength) {
        throw new JoinTableError("limit", `A cell is over ${limits.maxCellLength} characters`);
    }
}

function _csvHeader(data: string[][], used: readonly string[], limits: JoinLimits): string[] {
    const header = (data[0] ?? []).map((name) => name.trim());
    if (header.length > limits.maxColumns) {
        throw new JoinTableError("limit", `Table has over ${limits.maxColumns} columns`);
    }
    const missing = used.filter((column) => !header.includes(column));
    if (missing.length) {
        throw new JoinTableError("missing-columns", `Missing column(s): ${missing.join(", ")}`);
    }
    return header;
}

function _parseCsv(
    text: string,
    delimiter: string,
    used: readonly string[],
    limits: JoinLimits
): ParsedTable {
    const result = Papa.parse<string[]>(_withoutBom(text), {
        header: false,
        delimiter,
        dynamicTyping: false,
        skipEmptyLines: "greedy",
        // Header + the row limit + one more, to SEE an overflow rather than truncate in silence.
        preview: limits.maxRows + 2,
    });
    const data = result.data;
    if (data.length - 1 > limits.maxRows) {
        throw new JoinTableError("limit", `Table has over ${limits.maxRows} rows`);
    }
    const header = _csvHeader(data, used, limits);
    const indexes = used.map((column) => header.indexOf(column));
    // A row the reader flagged — an unclosed quote above all — may have the header's width and
    // still be wrong: the quote swallowed the next lines into one cell. Set aside, never joined.
    const flagged = new Set(result.errors.map((error) => error.row));
    const rows: TableRow[] = [];
    let malformedRows = 0;
    // Indexed loops, not `.entries()`: measured slower on a 35 000-row table. Row 0 is the header.
    for (let r = 1; r < data.length; r++) {
        const cells = data[r];
        if (cells === undefined) continue;
        for (const cell of cells) _checkCell(cell, limits);
        if (cells.length !== header.length || flagged.has(r)) {
            malformedRows++;
            continue;
        }
        const row = Object.create(null) as TableRow;
        for (let i = 0; i < used.length; i++) {
            const column = used[i];
            const at = indexes[i];
            if (column !== undefined && at !== undefined) row[column] = cells[at];
        }
        rows.push(row);
    }
    return { rows, rowsRead: data.length - 1, malformedRows };
}

function _isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function _resolveItems(doc: unknown, itemsPath: string | undefined): unknown[] {
    let current = doc;
    const segments = itemsPath ? itemsPath.split(".") : [];
    if (hasUnsafeSegment(segments)) {
        throw new JoinTableError("format", `itemsPath "${itemsPath}" has a forbidden segment`);
    }
    for (const segment of segments) {
        if (Array.isArray(current) && /^\d+$/.test(segment)) current = current[Number(segment)];
        else if (_isRecord(current) && Object.hasOwn(current, segment)) current = current[segment];
        else throw new JoinTableError("format", `itemsPath "${itemsPath}" leads nowhere`);
    }
    if (!Array.isArray(current)) {
        throw new JoinTableError("format", "The JSON table is not an array of rows");
    }
    return current;
}

function _parseJson(
    text: string,
    itemsPath: string | undefined,
    used: readonly string[],
    limits: JoinLimits
): ParsedTable {
    let doc: unknown;
    try {
        doc = JSON.parse(_withoutBom(text));
    } catch {
        throw new JoinTableError("format", "The table is not valid JSON");
    }
    const items = _resolveItems(doc, itemsPath);
    if (items.length > limits.maxRows) {
        throw new JoinTableError("limit", `Table has over ${limits.maxRows} rows`);
    }
    const rows: TableRow[] = [];
    const seen = new Set<string>();
    let malformedRows = 0;
    for (const item of items) {
        if (!_isRecord(item)) {
            malformedRows++;
            continue;
        }
        if (Object.keys(item).length > limits.maxColumns) {
            throw new JoinTableError("limit", `A row has over ${limits.maxColumns} columns`);
        }
        const row = Object.create(null) as TableRow;
        for (const column of used) {
            if (!Object.hasOwn(item, column)) continue;
            _checkCell(item[column], limits);
            row[column] = item[column];
            seen.add(column);
        }
        rows.push(row);
    }
    const missing = rows.length ? used.filter((column) => !seen.has(column)) : [];
    if (missing.length) {
        throw new JoinTableError("missing-columns", `Missing column(s): ${missing.join(", ")}`);
    }
    return { rows, rowsRead: items.length, malformedRows };
}

/**
 * Parses a table's text into rows of the used columns.
 *
 * @param text - The table's text, as fetched.
 * @param decl - The layer's join declaration (format, delimiter, `itemsPath`, used columns).
 * @param limits - The layer's limits.
 * @returns The kept rows and the counts the report needs. A table that cannot be read raises a
 *   `JoinTableError` from the format's parser: `format`, `missing-columns` or `limit`.
 * @example
 * const table = parseTable("GEO,VAL\n01001,12\n", decl, resolveLimits());
 * table.rows[0].GEO; // → "01001"
 */
export function parseTable(text: string, decl: JoinDeclaration, limits: JoinLimits): ParsedTable {
    return parseTableSource(text, decl.table, usedColumns(decl), limits);
}

/**
 * Parses a table's text into rows of the given columns, read as its source declares — the reader
 * of the join table and of the correspondence table alike.
 *
 * @param text - The table's text, as fetched.
 * @param source - Format, delimiter and `itemsPath` of the table.
 * @param used - The columns kept; each must exist, or the table is refused as `missing-columns`.
 * @param limits - The limits of this table.
 * @returns The kept rows and their counts. A table that cannot be read raises a `JoinTableError`:
 *   `format`, `missing-columns` or `limit`.
 * @example
 * const recode = parseTableSource("OLD,NEW\nA1,B1\n", decl.recode.table, ["OLD", "NEW"], limits);
 * recode.rows[0].NEW; // → "B1"
 */
export function parseTableSource(
    text: string,
    source: JoinTableSource,
    used: readonly string[],
    limits: JoinLimits
): ParsedTable {
    if (source.format === "json") return _parseJson(text, source.itemsPath, used, limits);
    return _parseCsv(text, source.delimiter || ",", used, limits);
}
