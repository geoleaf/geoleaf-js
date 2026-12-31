/*!
 * @geoleaf/mcp — the JSON an API answers, read as a table
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Open-data APIs rarely answer GeoJSON: Data Fair and Opendatasoft list their rows under
 * `results`, the World Bank answers `[page, rows]`, Insee Melodi lists `observations` whose values
 * nest (`dimensions.GEO`, `measures.OBS_VALUE_NIVEAU.value`), Eurostat answers JSON-stat. One
 * reader for all of them: a GeoJSON collection stays one, a JSON-stat dataset becomes a long table,
 * and a list of records becomes rows whose nested objects are flattened into dotted column names.
 *
 * Where the list is looked for is fixed — the root, the second item of a two-item root, or one of
 * {@link RECORD_KEYS} — never a path the client names. Nested objects flatten down to
 * {@link FLATTEN_DEPTH} levels; deeper, and arrays, stay as their JSON text in one cell.
 */

import { isUnsafeKey } from "@geoleaf/profile-kit";

import {
    PrepareError,
    bounded,
    boundedShape,
    cellOf,
    parsedJson,
    shapeOf,
    tableOfFeatures,
    type Cell,
    type Table,
} from "./data-table.js";
import { isJsonStat, readJsonStat } from "./json-stat.js";
import { readRoute } from "./route-json.js";

/** The keys an API's list of records is looked for under, in this order. */
const RECORD_KEYS = ["results", "records", "data", "lines", "observations", "items"] as const;

/** Nested objects flatten this deep; below, a value stays as its JSON text. */
const FLATTEN_DEPTH = 4;

/** What the reader recognised, for `inspect_source` to say. */
type JsonShape = "geojson" | "json-stat" | "route" | "records";

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** A list every item of which is an object: a list of records. */
function isRecordList(value: unknown): value is Record<string, unknown>[] {
    return Array.isArray(value) && value.length > 0 && value.every(isRecord);
}

/** The list of records of a document, at one of the fixed places, or `null`. */
function recordsOf(doc: unknown): Record<string, unknown>[] | null {
    if (isRecordList(doc)) return doc;
    // The World Bank: `[page, rows]`.
    if (Array.isArray(doc) && doc.length === 2 && isRecordList(doc[1])) return doc[1];
    if (!isRecord(doc)) return null;
    for (const key of RECORD_KEYS) {
        const list = doc[key];
        if (isRecordList(list)) return list;
    }
    return null;
}

/** Puts a record's values in `cells`, nested objects as dotted names, unsafe keys dropped. */
function flatten(
    value: Record<string, unknown>,
    prefix: string,
    depth: number,
    cells: Map<string, Cell>
): void {
    for (const [key, inner] of Object.entries(value)) {
        if (isUnsafeKey(key)) continue;
        const name = prefix === "" ? key : `${prefix}.${key}`;
        if (isRecord(inner) && depth < FLATTEN_DEPTH) flatten(inner, name, depth + 1, cells);
        else cells.set(name, cellOf(inner));
    }
}

/**
 * The table of a list of records.
 *
 * @param records - The records, each an object.
 * @returns One row per record, the union of the flattened names as columns, no geometry. Refused,
 *   by a {@link PrepareError}, past the row, column or cell ceiling.
 */
function tableOfRecords(records: readonly Record<string, unknown>[]): Table {
    bounded(records.length);
    const columns = new Set<string>();
    const rows = records.map((record) => {
        const cells = new Map<string, Cell>();
        flatten(record, "", 1, cells);
        for (const name of cells.keys()) columns.add(name);
        // Checked as the names come: a refusal is due before the rows are all built.
        boundedShape(records.length, columns.size);
        return { cells, geometry: null };
    });
    return { columns: [...columns], rows };
}

/**
 * Reads a JSON document as a table: a GeoJSON collection, a JSON-stat dataset, a route of
 * Valhalla (one line per leg, see `route-json.ts`), or a list of
 * records at the root, as `[page, rows]`, or under `results`, `records`, `data`, `lines`,
 * `observations` or `items`.
 *
 * @param text - The document's text.
 * @returns The table, and which of these shapes it was read as.
 * @throws {PrepareError} `not-geojson` for a text that is not JSON or holds none of them
 *   (the top level's keys in `details.shape`); the bounds of the readers, before parsing for the
 *   document's structure.
 */
export function readJsonTable(text: string): { table: Table; shape: JsonShape } {
    const doc = parsedJson(text);
    const features = isRecord(doc) ? doc["features"] : undefined;
    if (Array.isArray(features)) return { table: tableOfFeatures(features), shape: "geojson" };
    if (isJsonStat(doc)) return { table: readJsonStat(doc), shape: "json-stat" };
    const route = readRoute(doc);
    if (route !== null) return { table: route, shape: "route" };
    const records = recordsOf(doc);
    if (records !== null) return { table: tableOfRecords(records), shape: "records" };
    throw new PrepareError(
        "not-geojson",
        "not a table: JSON that is neither a GeoJSON collection, a JSON-stat dataset nor a list of records (see details.shape) — ask the source for a CSV export",
        { shape: shapeOf(doc) }
    );
}
