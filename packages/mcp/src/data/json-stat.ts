/*!
 * @geoleaf/mcp — a JSON-stat 2.0 dataset read as a long table
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * JSON-stat is how statistics offices such as Eurostat serve a cube: the dimensions and their
 * categories once, then one flat list of values in row-major order (the last dimension moves
 * fastest), dense as an array or sparse as an object keyed by position. Read here as a long table:
 * one column per dimension holding the category code, one `<dimension>_label` column when the
 * dataset names its categories, and `value`. A `pivot` step then makes it wide.
 *
 * The sizes a dataset declares are the third party's: their product is bounded before anything is
 * allocated, every category list must match its declared size, and the values are counted before
 * any row is built. `status` (flags such as « provisional ») is not read.
 */

import { isUnsafeKey } from "@geoleaf/profile-kit";

import { boundedText, MAX_TEXT } from "../net/sniff.js";

import {
    MAX_CELLS,
    PrepareError,
    bounded,
    boundedShape,
    cellOf,
    type Cell,
    type Row,
    type Table,
} from "./data-table.js";

/** A dataset with more dimensions than this is refused: no statistics cube has as many. */
const MAX_DIMENSIONS = 32;

/** One dimension, its category codes in position order and their labels when given. */
interface Dimension {
    readonly id: string;
    readonly codes: readonly string[];
    readonly labels: readonly (string | null)[] | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Whether a parsed JSON document is a JSON-stat 2.0 dataset: `class: "dataset"` with `id` and
 * `size` arrays.
 *
 * @param doc - The parsed document.
 * @returns `true` for a dataset, whatever its content is worth.
 */
export function isJsonStat(doc: unknown): doc is Record<string, unknown> {
    return (
        isRecord(doc) &&
        doc["class"] === "dataset" &&
        Array.isArray(doc["id"]) &&
        Array.isArray(doc["size"])
    );
}

function bad(message: string): PrepareError {
    return new PrepareError("bad-json-stat", message);
}

/** The declared sizes, checked: whole, non-negative, as many as the ids, product bounded. */
function sizesOf(ids: readonly unknown[], sizes: readonly unknown[]): number[] {
    if (ids.length === 0 || ids.length > MAX_DIMENSIONS || sizes.length !== ids.length) {
        throw bad(`a dataset needs 1 to ${MAX_DIMENSIONS} dimensions, each with a size`);
    }
    let cells = 1;
    return sizes.map((size) => {
        if (typeof size !== "number" || !Number.isSafeInteger(size) || size < 1)
            throw bad("a dimension size is not a positive whole number");
        cells *= size;
        // Checked as the product grows: a refusal before any list of that size is made.
        if (cells > MAX_CELLS)
            throw new PrepareError(
                "too-many-cells",
                `the cube declares more than ${MAX_CELLS} cells`
            );
        return size;
    });
}

/** The codes of a category `index`, array or object of positions, as a list in position order. */
function codesOf(index: unknown, size: number, label: unknown): string[] {
    // A single-category dimension may name its category by its label alone.
    if (index === undefined && size === 1 && isRecord(label)) {
        const only = Object.keys(label);
        if (only.length === 1 && only[0] !== undefined) return only;
    }
    if (Array.isArray(index)) {
        if (index.length !== size || !index.every((c) => typeof c === "string"))
            throw bad("a dimension's category list does not match its size");
        return index;
    }
    if (!isRecord(index)) throw bad("a dimension has no category index");
    const entries = Object.entries(index);
    if (entries.length !== size) throw bad("a dimension's category list does not match its size");
    const placed: [string, number][] = [];
    for (const [code, at] of entries) {
        if (typeof at !== "number") throw bad("a dimension's category position is not a number");
        placed.push([code, at]);
    }
    placed.sort((a, b) => a[1] - b[1]);
    // Sorted, the positions must read 0, 1, 2…: none missing, none twice, none outside.
    placed.forEach(([, at], i) => {
        if (at !== i)
            throw bad("a dimension's category positions are not 0 to its size, once each");
    });
    return placed.map(([code]) => code);
}

function dimensionOf(id: unknown, size: number, dimensions: Record<string, unknown>): Dimension {
    if (typeof id !== "string" || id === "" || isUnsafeKey(id) || id === "value")
        throw new PrepareError("bad-column-name", "a dimension name cannot be a column", {
            dimension: typeof id === "string" ? boundedText(id, MAX_TEXT) : null,
        });
    const dim = dimensions[id];
    const category = isRecord(dim) ? dim["category"] : undefined;
    if (!isRecord(category)) throw bad("a dimension listed in id has no category");
    const codes = codesOf(category["index"], size, category["label"]);
    const label = category["label"];
    const labels = isRecord(label)
        ? codes.map((code) => (typeof label[code] === "string" ? (label[code] as string) : null))
        : null;
    return { id, codes, labels };
}

/** The values as `[position, cell]` pairs, nulls dropped, counted before they are kept. */
function valuesOf(value: unknown, cells: number): [number, Cell][] {
    const pairs: [number, Cell][] = [];
    const keep = (at: number, raw: unknown): void => {
        const cell = cellOf(raw);
        if (cell === null) return;
        pairs.push([at, cell]);
        bounded(pairs.length);
    };
    if (Array.isArray(value)) {
        if (value.length !== cells) throw bad("the value list does not match the declared sizes");
        value.forEach((raw: unknown, at) => keep(at, raw));
        return pairs;
    }
    if (!isRecord(value)) throw bad("a dataset has no value list");
    for (const [key, raw] of Object.entries(value)) {
        const at = Number(key);
        if (!/^\d+$/.test(key) || at >= cells) throw bad("a value position is outside the cube");
        keep(at, raw);
    }
    return pairs.sort((a, b) => a[0] - b[0]);
}

/**
 * Reads a JSON-stat 2.0 dataset as a long table, one row per value given.
 *
 * @param doc - A parsed document {@link isJsonStat} accepts.
 * @returns The table: per dimension its code column and, when labelled, `<id>_label`; then
 *   `value`. No geometry.
 * @throws {PrepareError} `bad-json-stat` when sizes, categories or positions disagree;
 *   `bad-column-name` for a dimension named like a reserved key or `value`; `too-many-cells`
 *   when the declared cube exceeds {@link MAX_CELLS}; `too-many-rows` past the row ceiling.
 */
export function readJsonStat(doc: Record<string, unknown>): Table {
    const ids = doc["id"] as unknown[];
    const sizes = sizesOf(ids, doc["size"] as unknown[]);
    const dimensions = isRecord(doc["dimension"]) ? doc["dimension"] : {};
    const dims = ids.map((id, d) => dimensionOf(id, sizes[d] ?? 1, dimensions));
    const columns: string[] = [];
    for (const dim of dims) {
        columns.push(dim.id);
        if (dim.labels !== null) columns.push(`${dim.id}_label`);
    }
    columns.push("value");
    if (new Set(columns).size !== columns.length)
        throw new PrepareError("bad-column-name", "two dimensions would make the same column");
    const pairs = valuesOf(
        doc["value"],
        sizes.reduce((a, b) => a * b, 1)
    );
    boundedShape(pairs.length, columns.length);
    const rows: Row[] = pairs.map(([at, value]) => {
        const cells = new Map<string, Cell>();
        let rest = at;
        // Row-major: the last dimension moves fastest.
        for (let d = dims.length - 1; d >= 0; d--) {
            const dim = dims[d] as Dimension;
            const size = sizes[d] ?? 1;
            const pos = rest % size;
            rest = Math.floor(rest / size);
            cells.set(dim.id, dim.codes[pos] ?? null);
            if (dim.labels !== null) cells.set(`${dim.id}_label`, dim.labels[pos] ?? null);
        }
        cells.set("value", value);
        return { cells, geometry: null };
    });
    return { columns, rows };
}
