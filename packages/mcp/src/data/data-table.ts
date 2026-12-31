/*!
 * @geoleaf/mcp — a table of rows, read from CSV or JSON and written back
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The one shape `prepare_data` works on: rows of named cells, each row with the geometry of its
 * feature when the table came from GeoJSON. A CSV cell stays a string until a step reads it as a
 * number; a GeoJSON property keeps its JSON type.
 *
 * Every name and value comes from a file nobody vetted: a column named `__proto__` is dropped, the
 * cells of a row are a `Map`, and the bounds hold before anything is kept. A small file can ask for
 * a large table — a header of a hundred thousand columns, then rows of one cell; features whose
 * properties all have different names — because a table written back gives every row every
 * column. So the columns, and the cells a table spans (rows times columns), are bounded on reading
 * AND on writing, and so is how deep a GeoJSON nests. A JSON document is measured before it is
 * parsed — its depth, its arrays and objects, its commas — since the parser builds it whole: a
 * compressed file of a few kilobytes can open into tens of millions of empty arrays. Each refusal
 * is a {@link PrepareError}.
 */

import Papa from "papaparse";

import { isUnsafeKey } from "@geoleaf/profile-kit";

import { safeText } from "../net/sniff.js";
import type { ToolJson } from "../tool.js";

/** One photo of a gallery: the entry the core's `gallery` widget reads, with its credit. */
interface TablePhoto {
    readonly src: string;
    readonly credit?: string;
    readonly page?: string;
}

/**
 * The photos of one feature, held in one cell. A step that reads a cell as text gets its JSON,
 * never `[object Object]`, and a GeoJSON file receives the list itself, which is what a gallery
 * reads.
 */
export class PhotoList {
    constructor(private readonly photos: readonly TablePhoto[]) {}

    /** The list, as `JSON.stringify` writes it in a feature. */
    toJSON(): readonly TablePhoto[] {
        return this.photos;
    }

    /** The JSON of the list, for whatever reads a cell as text. */
    toString(): string {
        return JSON.stringify(this.photos);
    }
}

/** A cell: what a CSV or a GeoJSON property may hold, once read, or photos the call gave. */
export type Cell = string | number | boolean | null | PhotoList;

/** A row; `geometry` is the feature's, kept as read, when the table came from GeoJSON. */
export interface Row {
    readonly cells: ReadonlyMap<string, Cell>;
    readonly geometry?: unknown;
}

/** A table: its columns in order, and its rows. */
export interface Table {
    readonly columns: readonly string[];
    readonly rows: readonly Row[];
}

/** More rows than this is refused: a prepared file is embedded, and a map draws it whole. */
export const MAX_ROWS = 200_000;

/** More columns than this is refused. */
export const MAX_COLUMNS = 1_000;

/** A table that spans more cells than this, rows times columns, is refused. */
export const MAX_CELLS = 5_000_000;

/** A GeoJSON whose arrays and objects nest deeper than this is refused. */
export const MAX_DEPTH = 64;

/**
 * A prepare error a client can correct. Its sentence is the server's own; any name a third party
 * wrote (a column, a key) travels in `details`, cleaned and bounded, never in the sentence.
 */
export class PrepareError extends Error {
    override readonly name = "PrepareError";

    /**
     * @param code - A stable code, e.g. `unknown-column`.
     * @param message - One sentence, naming no third-party text.
     * @param details - The names concerned, already cleaned and bounded.
     */
    constructor(
        readonly code: string,
        message: string,
        readonly details?: ToolJson
    ) {
        super(message);
    }
}

/**
 * Refuses a table past {@link MAX_ROWS} rows.
 *
 * @param count - The rows counted so far.
 * @throws {PrepareError} `too-many-rows`.
 */
export function bounded(count: number): void {
    if (count > MAX_ROWS) throw new PrepareError("too-many-rows", `more than ${MAX_ROWS} rows`);
}

/**
 * Refuses a table past the column or the cell ceiling; the message carries only the ceilings.
 *
 * @param rows - The rows of the table.
 * @param columns - The columns counted so far.
 * @throws {PrepareError} `too-many-columns` or `too-many-cells`.
 */
export function boundedShape(rows: number, columns: number): void {
    if (columns > MAX_COLUMNS) {
        throw new PrepareError("too-many-columns", `more than ${MAX_COLUMNS} columns`);
    }
    if (rows * columns > MAX_CELLS) {
        throw new PrepareError(
            "too-many-cells",
            `more than ${MAX_CELLS} cells (rows times columns): keep fewer columns or rows`
        );
    }
}

/** The text read to detect a CSV's separator, as the parser reads its first ten rows. */
const GUESS_SPAN = 1 << 20;

/**
 * A CSV holding more separators than this is refused before it is parsed: the parser builds each
 * row whole, so one row of fifty million separators would cost gigabytes before any count could
 * stop it. Twice {@link MAX_CELLS} leaves room for separators quoted inside the cells of a table
 * the cell ceiling accepts. A JSON document is held to the same count of commas, outside its
 * strings: one per array item or object member.
 */
const MAX_SEPARATORS = 2 * MAX_CELLS;

/**
 * A JSON document opening more arrays and objects than this, outside its strings, is refused
 * before it is parsed. The parser builds the whole document before any row can be counted, and
 * each array or object costs it tens of bytes against the one or two characters that open it:
 * fifty megabytes of `{},` would cost gigabytes. {@link MAX_CELLS} of them keeps the parse within a
 * few hundred megabytes, while a GeoJSON of that size made of coordinates stays well under it.
 */
const MAX_CONTAINERS = MAX_CELLS;

/** The separator a CSV is parsed with: the one named, or the one its first rows show. */
function separatorOf(text: string, delimiter: string | undefined): string {
    if (delimiter !== undefined) return delimiter;
    const head = Papa.parse<string[]>(text.slice(0, GUESS_SPAN), {
        preview: 10,
        skipEmptyLines: true,
    });
    return head.meta.delimiter;
}

/** Refuses a CSV past {@link MAX_SEPARATORS}, counting without allocating. */
function boundedSeparators(text: string, separator: string): void {
    let count = 0;
    for (let at = text.indexOf(separator); at !== -1; at = text.indexOf(separator, at + 1)) {
        if (++count > MAX_SEPARATORS) {
            throw new PrepareError(
                "too-many-cells",
                `more than ${MAX_SEPARATORS} separators: more cells than a table may hold`
            );
        }
    }
}

/**
 * What a reader drops as it reads, before a row counts against {@link MAX_ROWS}: the first rows
 * under the header, then the rows a test rejects. `dropped` is filled by the reader, one count
 * per test — a row a test drops is not shown to the next.
 */
export interface RowGate {
    readonly skip: number;
    readonly tests: ReadonlyArray<{
        readonly column: string;
        readonly keeps: (cell: Cell | undefined) => boolean;
    }>;
    readonly dropped: number[];
}

/** Whether a row passes every test of a gate, counting the test that drops it. */
function passes(gate: RowGate, cells: ReadonlyMap<string, Cell>): boolean {
    for (const [i, test] of gate.tests.entries()) {
        if (!test.keeps(cells.get(test.column))) {
            gate.dropped[i] = (gate.dropped[i] ?? 0) + 1;
            return false;
        }
    }
    return true;
}

/**
 * Reads a CSV. The separators are counted first and the rows as they are parsed, so that a refusal
 * comes before the table is built; a row keeps only the cells it has, a missing one reads as empty
 * when written back.
 *
 * @param text - The file's text.
 * @param delimiter - The separator; detected when absent.
 * @param gate - Rows dropped as they are read, so that a table past the row ceiling can be read
 *   when its first filters bring it under; each test's column must be in the header
 *   (`unknown-column`).
 * @returns The table, every cell a string.
 * @throws {PrepareError} `too-many-rows` past {@link MAX_ROWS}, `too-many-columns` past
 *   {@link MAX_COLUMNS}, `too-many-cells` past {@link MAX_CELLS} or past twice as many separators,
 *   or `empty` without a header or when the header names no usable column (all empty or
 *   reserved).
 */
export function readCsv(text: string, delimiter?: string, gate?: RowGate): Table {
    let toSkip = gate?.skip ?? 0;
    let header: string[] | undefined;
    let columns: string[] = [];
    let kept: [name: string, at: number][] = [];
    const rows: Row[] = [];
    let refusal: PrepareError | undefined;
    const source = text.replace(/^\uFEFF/, "");
    const separator = separatorOf(source, delimiter);
    boundedSeparators(source, separator);
    Papa.parse<string[]>(source, {
        skipEmptyLines: true,
        delimiter: separator,
        // The fast path splits the whole text into lines before the first row is seen.
        fastMode: false,
        step: (result, parser) => {
            try {
                const values = result.data;
                if (header === undefined) {
                    header = values;
                    // A name given twice is one column, reading its last cell, as a lookup by
                    // name would: a table never lists a column twice.
                    columns = [
                        ...new Set(
                            header.map((h) => h.trim()).filter((h) => h !== "" && !isUnsafeKey(h))
                        ),
                    ];
                    boundedShape(0, columns.length);
                    const index = new Map(header.map((h, i) => [h.trim(), i]));
                    kept = columns.map((c): [string, number] => [c, index.get(c) ?? -1]);
                    for (const test of gate?.tests ?? []) column({ columns, rows }, test.column);
                    return;
                }
                if (toSkip > 0) {
                    toSkip--;
                    return;
                }
                const cells = new Map<string, Cell>();
                for (const [name, at] of kept) {
                    const value = values[at];
                    if (value !== undefined) cells.set(name, value);
                }
                if (gate !== undefined && !passes(gate, cells)) return;
                bounded(rows.length + 1);
                boundedShape(rows.length + 1, columns.length);
                rows.push({ cells });
            } catch (err) {
                refusal = err as PrepareError;
                parser.abort();
            }
        },
    });
    if (refusal !== undefined) throw refusal;
    if (header === undefined) throw new PrepareError("empty", "the CSV has no header");
    // Written back, a table without a column is an empty file no reader takes.
    if (columns.length === 0)
        throw new PrepareError("empty", "the CSV header names no usable column");
    return { columns, rows };
}

/** The end of the JSON string opened at `at`: its closing quote, or the end of the text. */
function stringEnd(text: string, at: number): number {
    for (let end = text.indexOf('"', at + 1); end !== -1; end = text.indexOf('"', end + 1)) {
        let slashes = 0;
        while (text.charCodeAt(end - 1 - slashes) === 0x5c) slashes++;
        if (slashes % 2 === 0) return end;
    }
    return text.length;
}

/**
 * Whether a JSON text nests arrays and objects deeper than {@link MAX_DEPTH}: one pass that
 * allocates nothing, strings skipped. The bound of a table, held for a map's embedded data too.
 *
 * @param text - The document's text.
 * @returns `true` past the bound.
 */
export function nestedTooDeep(text: string): boolean {
    let depth = 0;
    for (let at = 0; at < text.length; at++) {
        const c = text.charCodeAt(at);
        if (c === 0x22) at = stringEnd(text, at);
        else if ((c === 0x5b || c === 0x7b) && ++depth > MAX_DEPTH) return true;
        else if (c === 0x5d || c === 0x7d) depth--;
    }
    return false;
}

/**
 * Refuses a JSON document before it is parsed, in one pass that allocates nothing: past
 * {@link MAX_DEPTH} levels of arrays and objects, past {@link MAX_CONTAINERS} of them, past
 * {@link MAX_SEPARATORS} commas. Strings are skipped: what a value says is not structure.
 *
 * @param text - The document's text.
 * @throws {PrepareError} `too-deep` or `too-many-cells`.
 */
function boundedStructure(text: string): void {
    let depth = 0;
    let containers = 0;
    let separators = 0;
    for (let at = 0; at < text.length; at++) {
        const c = text.charCodeAt(at);
        if (c === 0x22) {
            at = stringEnd(text, at);
        } else if (c === 0x5b || c === 0x7b) {
            if (++depth > MAX_DEPTH) {
                throw new PrepareError("too-deep", `nested deeper than ${MAX_DEPTH} levels`);
            }
            if (++containers > MAX_CONTAINERS) {
                throw new PrepareError(
                    "too-many-cells",
                    `more than ${MAX_CONTAINERS} arrays and objects: more than a table may hold`
                );
            }
        } else if (c === 0x5d || c === 0x7d) {
            depth--;
        } else if (c === 0x2c && ++separators > MAX_SEPARATORS) {
            throw new PrepareError(
                "too-many-cells",
                `more than ${MAX_SEPARATORS} commas: more values than a table may hold`
            );
        }
    }
}

/**
 * A JSON value as a cell: scalars kept, a non-finite number empty, an array or object as JSON.
 *
 * @param value - The value.
 * @returns The cell.
 */
export function cellOf(value: unknown): Cell {
    if (value === null || typeof value === "string" || typeof value === "boolean") return value;
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    return value === undefined ? null : JSON.stringify(value);
}

/**
 * Reads a GeoJSON feature collection. Its structure is measured before it is parsed, so that a
 * small compressed file that opens into millions of arrays or objects is refused before the parser
 * builds them.
 *
 * @param text - The file's text.
 * @returns The table: the union of the properties as columns, each row with its geometry.
 * @throws {PrepareError} `not-geojson`; `too-deep` when arrays and objects nest deeper than
 *   {@link MAX_DEPTH}; `too-many-rows` past {@link MAX_ROWS}; `too-many-columns` when the
 *   properties bear more than {@link MAX_COLUMNS} names; `too-many-cells` past {@link MAX_CELLS},
 *   or, before parsing, past {@link MAX_CELLS} arrays and objects or twice as many commas.
 */
export function readGeoJson(text: string): Table {
    const doc = parsedJson(text);
    const features =
        doc !== null && typeof doc === "object"
            ? (doc as { features?: unknown }).features
            : undefined;
    if (!Array.isArray(features))
        throw new PrepareError(
            "not-geojson",
            "not a table: JSON that is not a GeoJSON feature collection (see details.shape); prepare_data reads CSV and GeoJSON — ask the source for a CSV export",
            { shape: shapeOf(doc) }
        );
    return tableOfFeatures(features);
}

/**
 * Parses a JSON document once its structure is measured.
 *
 * @param text - The document.
 * @returns The parsed value.
 * @throws {PrepareError} `not-geojson` when the text is not JSON; the refusals of
 *   {@link boundedStructure}.
 */
export function parsedJson(text: string): unknown {
    boundedStructure(text);
    try {
        return JSON.parse(text);
    } catch {
        throw new PrepareError("not-geojson", "the file is not JSON");
    }
}

/**
 * The table of a GeoJSON collection's features: the union of their properties as columns.
 *
 * @param features - The collection's `features`.
 * @returns The table, each row with its geometry. Refused, by a {@link PrepareError}, past the
 *   row, column or cell ceiling.
 */
export function tableOfFeatures(features: readonly unknown[]): Table {
    bounded(features.length);
    const columns = new Set<string>();
    const rows = features.map((feature: unknown) => {
        const f = (feature ?? {}) as { properties?: unknown; geometry?: unknown };
        const cells = new Map<string, Cell>();
        const props = f.properties && typeof f.properties === "object" ? f.properties : {};
        for (const [key, value] of Object.entries(props)) {
            if (isUnsafeKey(key)) continue;
            columns.add(key);
            cells.set(key, cellOf(value));
        }
        // Checked as the names come: a refusal is due before the rows are all built.
        boundedShape(features.length, columns.size);
        return { cells, geometry: f.geometry ?? null };
    });
    return { columns: [...columns], rows };
}

/**
 * A short account of a JSON document's top level, for a refusal's details: never its values.
 *
 * @param doc - The parsed document.
 * @returns Its type, and its item count or first keys, cleaned.
 */
export function shapeOf(doc: unknown): ToolJson {
    if (Array.isArray(doc)) return { type: "array", items: doc.length };
    if (doc !== null && typeof doc === "object") {
        const keys = Object.keys(doc);
        return { type: "object", keys: keys.slice(0, 8).map(safeText), keyCount: keys.length };
    }
    return { type: typeof doc };
}

/** Whether a signed cell is a number written as text: `-5`, `+3.2`, `-0,75`, `-1.5e-3`. */
function isSignedNumber(cell: string): boolean {
    const [mantissa = "", exponent, ...rest] = cell.slice(1).replace(",", ".").split(/e/i);
    if (rest.length > 0 || !/^[\d.]+$/.test(mantissa)) return false;
    if (exponent !== undefined && !/^[+-]?\d+$/.test(exponent)) return false;
    return Number.isFinite(Number(mantissa));
}

/**
 * Keeps a spreadsheet from running a cell as a formula: a text that starts with `=`, `+`, `-`,
 * `@`, a tab or a carriage return is evaluated by the spreadsheet that opens the file, so it is
 * written behind an apostrophe, which a spreadsheet reads as "this is text". A number keeps its
 * sign untouched.
 */
function inert(cell: Cell | string): Cell | string {
    if (typeof cell !== "string" || cell === "") return cell;
    const first = cell.charAt(0);
    if (first === "+" || first === "-") return isSignedNumber(cell) ? cell : `'${cell}`;
    return first === "=" || first === "@" || first === "\t" || first === "\r" ? `'${cell}` : cell;
}

/**
 * Writes a table as CSV, comma-separated, header first, every line ended by CRLF; a cell a row
 * lacks is written empty. A cell or a column name that a spreadsheet would run as a formula is
 * written behind an apostrophe: the file is made to be opened, and its cells are a third party's.
 * ⚠️ Such a cell read back by a join no longer equals the source's: a key is not expected to start
 * with `=`, `@`, a tab or a carriage return, nor with a `+` or a `-` that is not a number's.
 *
 * @param table - The table.
 * @returns The text.
 * @remarks Propagates the shape check's {@link PrepareError}: `too-many-columns` past
 *   {@link MAX_COLUMNS}, `too-many-cells` past {@link MAX_CELLS}, since every row is written with
 *   every column.
 */
export function writeCsv(table: Table): string {
    boundedShape(table.rows.length, table.columns.length);
    const data = table.rows.map((row) => table.columns.map((c) => inert(row.cells.get(c) ?? "")));
    // One line break throughout, CRLF as RFC 4180 has it, and one at the end: the parser's own
    // `\r\n` beside an added `\n` read back as one more row, of a single line-break cell.
    const text = Papa.unparse(
        { fields: table.columns.map((c) => String(inert(c))), data },
        { newline: "\r\n" }
    );
    return `${text.replace(/\r\n$/, "")}\r\n`;
}

/**
 * Writes a table as a GeoJSON feature collection; a cell a row lacks is written `null`.
 *
 * @param table - A table whose rows carry geometries.
 * @returns The text.
 * @throws {PrepareError} `no-geometry` when a row has none — a CSV needs the `points` step first;
 *   `too-many-columns` past {@link MAX_COLUMNS}, `too-many-cells` past {@link MAX_CELLS}: every
 *   feature is written with every column.
 */
export function writeGeoJson(table: Table): string {
    boundedShape(table.rows.length, table.columns.length);
    const features = table.rows.map((row) => {
        if (row.geometry === undefined) {
            throw new PrepareError("no-geometry", "the rows have no geometry: add a points step");
        }
        // Built by `fromEntries`: a column name stays an own key, whatever it is.
        const properties = Object.fromEntries(
            table.columns.map((c): [string, Cell] => [c, row.cells.get(c) ?? null])
        );
        return { type: "Feature", properties, geometry: row.geometry };
    });
    return JSON.stringify({ type: "FeatureCollection", features });
}

/**
 * Checks that a table has a column.
 *
 * @param table - The table.
 * @param column - The column a step names.
 * @returns The column.
 * @throws {PrepareError} `unknown-column`, its details listing the columns the table has.
 */
export function column(table: Table, column: string): string {
    if (!table.columns.includes(column)) {
        throw new PrepareError(
            "unknown-column",
            "a step names a column the table does not have (see details.columns)",
            {
                column: safeText(column),
                columns: table.columns.slice(0, 30).map(safeText),
                columnCount: table.columns.length,
            }
        );
    }
    return column;
}

/**
 * Reads a cell as a number: a number as is, a string with a point or a comma as decimal mark.
 *
 * @param cell - The cell.
 * @returns The number, or `null` when the cell holds none.
 */
export function numberOf(cell: Cell | undefined): number | null {
    if (typeof cell === "number") return cell;
    if (typeof cell !== "string") return null;
    const text = cell.trim().replace(/\s/g, "").replace(",", ".");
    if (text === "" || !/^[-+.\deE]+$/.test(text)) return null;
    const n = Number(text);
    return Number.isFinite(n) ? n : null;
}
