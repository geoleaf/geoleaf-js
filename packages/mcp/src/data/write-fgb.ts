/*!
 * @geoleaf/mcp — a prepared table written as FlatGeobuf
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Writes a table as FlatGeobuf: binary, about half the size of the same GeoJSON, read by the
 * `flatgeobuf` plugin. The writer of the `flatgeobuf` package types each column from the FIRST
 * feature only — a `null` there makes the column text, and the numbers of the other rows are then
 * written as text a style cannot compare. So the header is built here, from every row: a column
 * is a number when every value it holds is one, a boolean likewise, text otherwise.
 *
 * The package's lower layer (`buildHeader`, `buildFeature`) is reached by path: it is the writer
 * the package itself uses, and a test reads back what is written here with the package's reader,
 * so that a change of that layer shows.
 */

import type { Geometry } from "geojson";
import { geojson } from "flatgeobuf";
import { magicbytes } from "flatgeobuf/lib/mjs/constants.js";
import type { ColumnMeta } from "flatgeobuf/lib/mjs/column-meta.js";
import { ColumnType } from "flatgeobuf/lib/mjs/flat-geobuf/column-type.js";
import { buildFeature } from "flatgeobuf/lib/mjs/generic/feature.js";
import { buildHeader } from "flatgeobuf/lib/mjs/generic/featurecollection.js";
import { inferGeometryType } from "flatgeobuf/lib/mjs/generic/header.js";
import { parseGC, parseGeometry } from "flatgeobuf/lib/mjs/geojson/geometry.js";
import type { HeaderMeta } from "flatgeobuf/lib/mjs/header-meta.js";

import { type Cell, PhotoList, PrepareError, type Table } from "./data-table.js";

/** The type a column takes from all its values; `null` never decides. */
function typeOf(values: readonly Cell[]): ColumnType {
    const present = values.filter((v) => v !== null);
    if (present.length > 0 && present.every((v) => typeof v === "number")) return ColumnType.Double;
    if (present.length > 0 && present.every((v) => typeof v === "boolean")) return ColumnType.Bool;
    return ColumnType.String;
}

function columnMeta(name: string, type: ColumnType): ColumnMeta {
    return {
        name,
        type,
        title: null,
        description: null,
        width: -1,
        precision: -1,
        scale: -1,
        nullable: true,
        unique: false,
        primary_key: false,
    };
}

/** A cell as its column's type writes it: text for a text column, `null` kept. */
function cellAs(value: Cell, type: ColumnType): Exclude<Cell, PhotoList> {
    if (value === null) return value;
    if (type !== ColumnType.String && !(value instanceof PhotoList)) return value;
    return String(value);
}

/**
 * Writes a table of features as FlatGeobuf, without a spatial index (the file is embedded and read
 * whole).
 *
 * @param table - Rows that all carry a geometry.
 * @returns The file's bytes.
 * @throws {PrepareError} `no-geometry` when a row has none; `empty` for a table without rows.
 */
export function writeFlatGeobuf(table: Table): Uint8Array {
    if (table.rows.length === 0) throw new PrepareError("empty", "no feature to write");
    const features = table.rows.map((row) => {
        if (row.geometry === undefined) {
            throw new PrepareError("no-geometry", "the rows have no geometry: add a points step");
        }
        return { type: "Feature" as const, geometry: row.geometry as Geometry, properties: {} };
    });
    const types = table.columns.map((c) => typeOf(table.rows.map((r) => r.cells.get(c) ?? null)));
    const header: HeaderMeta = {
        geometryType: inferGeometryType(features),
        columns: table.columns.map((c, i) => columnMeta(c, types[i] ?? ColumnType.String)),
        envelope: null,
        featuresCount: features.length,
        indexNodeSize: 0,
        crs: null,
        title: null,
        description: null,
        metadata: null,
    };
    const head = buildHeader(header, 4326);
    const parts = table.rows.map((row, i) => {
        const geometry = features[i]?.geometry as Geometry;
        const parsed =
            geometry.type === "GeometryCollection" ? parseGC(geometry) : parseGeometry(geometry);
        const properties = Object.fromEntries(
            table.columns.map((c, k) => [
                c,
                cellAs(row.cells.get(c) ?? null, types[k] ?? ColumnType.String),
            ])
        );
        // `null` is written as an absent value by the package's writer.
        return buildFeature(parsed, properties, header);
    });
    const total = magicbytes.length + head.length + parts.reduce((n, p) => n + p.length, 0);
    const out = new Uint8Array(total);
    out.set(magicbytes);
    out.set(head, magicbytes.length);
    let at = magicbytes.length + head.length;
    for (const p of parts) {
        out.set(p, at);
        at += p.length;
    }
    return out;
}

/**
 * The column names of a FlatGeobuf file, read from its header only.
 *
 * @param bytes - A file `prepare_data` wrote.
 * @returns The names, in order; `null` when the bytes are not a FlatGeobuf file.
 * @example
 * await flatGeobufColumns(writeFlatGeobuf(table)); // table.columns
 */
export async function flatGeobufColumns(bytes: Uint8Array): Promise<string[] | null> {
    let names: string[] | null = null;
    try {
        const features = geojson.deserialize(bytes, {
            headerMetaFn: (header: HeaderMeta) => {
                names = (header.columns ?? []).map((c) => c.name);
            },
        }) as AsyncGenerator<unknown>;
        await features.next();
    } catch {
        return null;
    }
    return names;
}
