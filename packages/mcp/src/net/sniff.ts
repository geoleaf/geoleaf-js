/*!
 * @geoleaf/mcp — what a file is, from its first bytes
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Recognises the formats a profile can name, from the first bytes of a file rather than from its
 * extension or its announced media type, which are often wrong: PMTiles, FlatGeobuf, zip, gzip,
 * GeoJSON, CSV. For PMTiles, reads the fixed header (zooms, bounds, tile type) — the layer names
 * live in its metadata, read by the caller with a second range request.
 *
 * Every text taken from the file (a column name, a sample value) is a third party's: it is cut
 * short and stripped of control and invisible characters before it is handed back, and lists of
 * layers, fields and columns stop at {@link MAX_ITEMS}.
 */

import { brotliDecompressSync, gunzipSync } from "node:zlib";

import Papa from "papaparse";

import { maskUrl } from "@geoleaf/profile-kit";

import type { Cell } from "../data/data-table.js";
import { datesIn } from "../data/dates.js";
import type { ToolJson } from "../tool.js";

/** The formats recognised. */
export type SniffedFormat =
    | "pmtiles"
    | "flatgeobuf"
    | "zip"
    | "gzip"
    | "tiff"
    | "geojson"
    | "json"
    | "csv"
    | "wms"
    | "wmts"
    | "unknown";

/** The longest third-party text handed back, in code points. */
export const MAX_TEXT = 64;

/** The longest address handed back when a third party chose it (a redirection's target). */
export const MAX_URL = 512;

/** The longest file path or JSON pointer handed back when a profile on disk wrote it. */
export const MAX_PATH = 256;

/** Distinct sample values kept per column. */
const SAMPLES_PER_COLUMN = 3;

/** Rows read to type the columns of a CSV. */
const CSV_SAMPLE_ROWS = 50;

/** Line breaks: folded to a space, so that a value stays one line. */
const BREAKS = /[\p{Cc}\u2028\u2029]/gu;

/**
 * Characters a model reads but a person does not see, or that reorder what is shown: formats
 * (zero width, bidirectional controls, the byte order mark, the tag characters U+E0000–U+E007F
 * that spell invisible ASCII), variation selectors, which can carry hidden bytes, and lone
 * surrogates. Removed.
 */
// Default-ignorable points (Hangul fillers, the grapheme joiner, Khmer inherent vowels), private
// use and the blank Braille cell all render as nothing.
const HIDDEN = /[\p{Cf}\p{Cs}\p{Co}\p{Default_Ignorable_Code_Point}\p{Variation_Selector}\u2800]/gu;

/** The whole tag block, U+E0000–U+E007F, as UTF-16 pairs: its unassigned points are not `Cf`. */
const TAGS = /\uDB40[\uDC00-\uDC7F]/g;

/**
 * The opening of what reads as markup: `<` before a letter, `/`, `!` or `?`. A text can forge the
 * end of a tool's result or a system message with it; `< 5` and `a<b` are left as written.
 */
const MARKUP_OPEN = /<(?=[A-Za-z/!?])/g;

/** Where Markdown reads a link's or an image's target: a client that renders it would fetch it. */
const LINK_TARGET = /\]\(/g;

/**
 * Whether a text holds what reads as markup — see {@link boundedText}, which defuses it.
 *
 * @param text - Any text.
 * @returns `true` when a `<` opens a tag, a closing tag, a comment or a processing instruction.
 * @example
 * hasMarkup("</system>"); // true
 * hasMarkup("under <5 years"); // false
 */
export function hasMarkup(text: string): boolean {
    return /<[A-Za-z/!?]/.test(text);
}

/**
 * A third party's text, made safe to hand back with a bound of one's choice: control and line
 * break characters folded to spaces, invisible and reordering characters removed, the `<` that
 * opens a tag written `‹` and a Markdown target `](` written `] (`, cut at `max` code points — a
 * surrogate pair is never split. A text so rewritten no longer forges a tag or an image a client
 * would render; it is for reading, not for naming the property it came from.
 *
 * @param text - The raw text.
 * @param max - The most code points kept; a cut text ends with `…`, counted in.
 * @returns The clean text, at most `max` code points.
 */
export function boundedText(text: string, max: number): string {
    // Read no further than a bound can keep: a crafted text can be megabytes long. Hidden
    // characters removed afterwards only shorten it, and a pair cut here is removed as lone.
    const head = text.length > max * 16 ? text.slice(0, max * 16) : text;
    const clean = head
        .replace(BREAKS, " ")
        .replace(TAGS, "")
        .replace(HIDDEN, "")
        .replace(MARKUP_OPEN, "‹")
        .replace(LINK_TARGET, "] (")
        .trim();
    const points = Array.from(clean);
    return points.length > max ? `${points.slice(0, max - 1).join("")}…` : clean;
}

/**
 * A third party's text, made safe to hand back: see {@link boundedText}.
 *
 * @param text - The raw text.
 * @returns At most {@link MAX_TEXT} code points.
 */
export function safeText(text: string): string {
    return boundedText(text, MAX_TEXT);
}

/**
 * An address a third party chose — the target of a redirection —, made safe to hand back: a key
 * parameter masked, cleaned and cut at {@link MAX_URL} code points.
 *
 * @param url - The address.
 * @returns The masked, bounded address.
 */
export function safeUrl(url: string): string {
    return boundedText(maskUrl(url), MAX_URL);
}

/** Items kept per array and keys kept per object of a third party's JSON handed back. */
export const MAX_ITEMS = 50;

/** The largest metadata block decompressed, in bytes. */
const MAX_METADATA_BYTES = 1024 * 1024;

/**
 * A third party's JSON, made safe to hand back to a model: every string and every key passed
 * through {@link safeText}, at most {@link MAX_ITEMS} items per array and keys per object, a few
 * levels deep. Text from a source is data for the model to read, and stays short enough that a
 * crafted one cannot fill its context.
 *
 * @param value - A summary, a sample, a header read from a source.
 * @param depth - Levels left; deeper values become `null`.
 * @returns The bounded copy, keys built by `fromEntries` so that `__proto__` stays an own key.
 */
export function boundedJson(value: unknown, depth = 6): ToolJson {
    if (typeof value === "string") return safeText(value);
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    if (typeof value === "boolean" || value === null || value === undefined) return value ?? null;
    if (depth === 0 || typeof value !== "object") return null;
    if (Array.isArray(value))
        return value.slice(0, MAX_ITEMS).map((v) => boundedJson(v, depth - 1));
    return Object.fromEntries(
        Object.entries(value)
            .slice(0, MAX_ITEMS)
            .map(([k, v]) => [safeText(k), boundedJson(v, depth - 1)])
    );
}

function startsWith(bytes: Uint8Array, ...prefix: number[]): boolean {
    return prefix.every((b, i) => bytes[i] === b);
}

/**
 * Recognises a format from the first bytes.
 *
 * @param head - The first bytes of the file (a few kilobytes are enough).
 * @returns The format, `unknown` when none matches.
 */
export function sniffFormat(head: Uint8Array): SniffedFormat {
    if (startsWith(head, 0x50, 0x4d, 0x54, 0x69, 0x6c, 0x65, 0x73)) return "pmtiles";
    if (startsWith(head, 0x66, 0x67, 0x62, 0x03)) return "flatgeobuf";
    if (startsWith(head, 0x50, 0x4b, 0x03, 0x04)) return "zip";
    if (startsWith(head, 0x1f, 0x8b)) return "gzip";
    // Little- and big-endian TIFF, classic (42) and BigTIFF (43).
    if (startsWith(head, 0x49, 0x49, 0x2a, 0x00) || startsWith(head, 0x4d, 0x4d, 0x00, 0x2a))
        return "tiff";
    if (startsWith(head, 0x49, 0x49, 0x2b, 0x00) || startsWith(head, 0x4d, 0x4d, 0x00, 0x2b))
        return "tiff";
    const text = new TextDecoder("utf-8")
        .decode(head.subarray(0, 4096))
        .replace(/^\uFEFF/, "")
        .trimStart();
    if (text.startsWith("{") || text.startsWith("[")) {
        return /"type"\s*:\s*"(FeatureCollection|Feature)"/.test(text) ? "geojson" : "json";
    }
    if (/<(?:WMS_Capabilities|WMT_MS_Capabilities)[\s>]/.test(text)) return "wms";
    // A WMTS names itself by its namespace, among the attributes of its root.
    if (/<[\w:]*Capabilities\s/.test(text) && /opengis\.net\/wmts/.test(text)) return "wmts";
    const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
    return /[,;\t]/.test(firstLine) && text.includes("\n") ? "csv" : "unknown";
}

/** The fixed header of a PMTiles v3 archive. */
interface PmtilesHeader {
    readonly version: number;
    readonly metadataOffset: number;
    readonly metadataLength: number;
    /** `none`, `gzip`, `brotli`, `zstd` or `unknown`. */
    readonly internalCompression: string;
    /** `mvt`, `png`, `jpeg`, `webp`, `avif` or `unknown`. */
    readonly tileType: string;
    readonly minZoom: number;
    readonly maxZoom: number;
    /** `[west, south, east, north]`, in degrees. */
    readonly bounds: readonly [number, number, number, number];
}

const COMPRESSIONS = ["unknown", "none", "gzip", "brotli", "zstd"];
const TILE_TYPES = ["unknown", "mvt", "png", "jpeg", "webp", "avif"];

/**
 * Reads the 127-byte header of a PMTiles v3 archive.
 *
 * @param head - At least the first 127 bytes.
 * @returns The header, or `null` when the bytes are not a v3 header.
 */
export function readPmtilesHeader(head: Uint8Array): PmtilesHeader | null {
    if (head.byteLength < 127 || sniffFormat(head) !== "pmtiles" || head[7] !== 3) return null;
    const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
    const u64 = (at: number): number => Number(view.getBigUint64(at, true));
    const deg = (at: number): number => view.getInt32(at, true) / 1e7;
    return {
        version: 3,
        metadataOffset: u64(24),
        metadataLength: u64(32),
        internalCompression: COMPRESSIONS[view.getUint8(97)] ?? "unknown",
        tileType: TILE_TYPES[view.getUint8(99)] ?? "unknown",
        minZoom: view.getUint8(100),
        maxZoom: view.getUint8(101),
        bounds: [deg(102), deg(106), deg(110), deg(114)],
    };
}

/** A vector layer of a tile archive: its internal name and its fields. */
type VectorLayer = {
    readonly id: string;
    readonly fields: Readonly<Record<string, string>>;
    /** Present when the layer declares more than {@link MAX_ITEMS} fields: the others are left out. */
    readonly fieldsTruncated?: true;
};

/** The vector layers of an archive, at most {@link MAX_ITEMS}. */
type VectorLayers = {
    readonly layers: VectorLayer[];
    /** True when the archive declares more layers than are handed back. */
    readonly truncated: boolean;
};

/** One declared layer, bounded, or `null` when it names no id. */
function vectorLayerOf(layer: unknown): VectorLayer | null {
    const { id, fields } = (layer ?? {}) as { id?: unknown; fields?: unknown };
    if (typeof id !== "string") return null;
    const entries = fields && typeof fields === "object" ? Object.entries(fields) : [];
    // Built by `fromEntries`: a field named `__proto__` in the archive stays an own key.
    const typed: Record<string, string> = Object.fromEntries(
        entries
            .slice(0, MAX_ITEMS)
            .map(([name, type]) => [
                safeText(name),
                safeText(typeof type === "object" ? "" : String(type)),
            ])
    );
    return entries.length > MAX_ITEMS
        ? { id: safeText(id), fields: typed, fieldsTruncated: true }
        : { id: safeText(id), fields: typed };
}

/**
 * Reads the vector layers of a PMTiles archive from its metadata block.
 *
 * @param metadata - The metadata bytes, as stored.
 * @param compression - The archive's internal compression.
 * @returns At most {@link MAX_ITEMS} layers of at most {@link MAX_ITEMS} fields each, and whether
 *   some were left out; `null` when the block cannot be read (zstd, broken JSON, or larger than
 *   1 MB once decompressed — a crafted block can open a thousand times its size).
 */
export function readVectorLayers(metadata: Uint8Array, compression: string): VectorLayers | null {
    let raw: Uint8Array;
    try {
        if (compression === "gzip")
            raw = gunzipSync(metadata, { maxOutputLength: MAX_METADATA_BYTES });
        else if (compression === "brotli")
            raw = brotliDecompressSync(metadata, { maxOutputLength: MAX_METADATA_BYTES });
        else if (compression === "none") raw = metadata;
        else return null;
        const json: unknown = JSON.parse(new TextDecoder().decode(raw));
        const declared = (json as { vector_layers?: unknown }).vector_layers;
        if (!Array.isArray(declared)) return { layers: [], truncated: false };
        const layers = declared.flatMap((layer: unknown) => vectorLayerOf(layer) ?? []);
        return { layers: layers.slice(0, MAX_ITEMS), truncated: layers.length > MAX_ITEMS };
    } catch {
        return null;
    }
}

/** A column of a table: its name, the type its values share, a few of them. */
type ColumnSample = {
    readonly name: string;
    /** `integer`, `number`, `boolean`, `string`, or `empty` when no row has a value. */
    readonly type: string;
    readonly samples: readonly string[];
};

/** The columns of a CSV, typed: at most {@link MAX_ITEMS}. */
type CsvSample = {
    readonly delimiter: string;
    readonly columns: ColumnSample[];
    /** The columns that hold dates, or are named after one. */
    readonly timeline?: ToolJson;
    /** Present when the header names more columns than are handed back: how many it names. */
    readonly columnCount?: number;
    readonly truncated?: true;
};

/**
 * Types the columns of a CSV from its first rows.
 *
 * @param text - The beginning of the file; a last, cut line is ignored.
 * @returns The delimiter and at most {@link MAX_ITEMS} columns — `truncated` and the header's
 *   `columnCount` when there are more —, or `null` when no header row is found.
 */
export function sampleCsv(text: string): CsvSample | null {
    const complete = text.slice(0, Math.max(text.lastIndexOf("\n"), 0));
    // Rows as arrays, read by position: rows as objects keyed by the header would let a column
    // named `__proto__` reach the prototype instead of its cells.
    const parsed = Papa.parse<string[]>(complete, {
        skipEmptyLines: true,
        preview: CSV_SAMPLE_ROWS + 1,
    });
    const [names = [], ...rows] = parsed.data;
    if (names.length === 0) return null;
    const columns = names.slice(0, MAX_ITEMS).map((name, at) => {
        const values = rows.map((row) => (row[at] ?? "").trim()).filter((v) => v !== "");
        return {
            name: safeText(name),
            type: typeOf(values),
            samples: [...new Set(values)].slice(0, SAMPLES_PER_COLUMN).map(safeText),
        };
    });
    const delimiter = parsed.meta.delimiter;
    const found = datesFound(names.map((name, at) => [name, rows.map((row) => row[at] ?? "")]));
    return {
        delimiter,
        columns,
        ...found,
        ...(names.length > MAX_ITEMS ? { columnCount: names.length, truncated: true } : {}),
    };
}

/**
 * What of a table a timeline can use, under the key an answer gives it.
 *
 * @param columns - Each column's name and a few of its values.
 * @returns `timeline` — columns that hold dates, columns named after one —, or nothing.
 */
export function datesFound(
    columns: ReadonlyArray<readonly [name: string, samples: readonly Cell[]]>
): { readonly timeline?: ToolJson } {
    const { dates, columnsPerDate } = datesIn(
        columns.map(([name, samples]) => ({ name, samples }))
    );
    if (dates === undefined && columnsPerDate === undefined) return {};
    return { timeline: boundedJson({ dates, columnsPerDate }) };
}

/** A decimal number, point or comma, exponent accepted; read without a backtracking regex. */
function isDecimal(value: string): boolean {
    const n = value.replace(",", ".");
    return /^[-+.\deE]+$/.test(n) && /\d/.test(n) && Number.isFinite(Number(n));
}

/** The type every value of a column shares, decimal comma accepted. */
function typeOf(values: readonly string[]): string {
    if (values.length === 0) return "empty";
    if (values.every((v) => /^-?\d+$/.test(v))) return "integer";
    if (values.every(isDecimal)) return "number";
    if (values.every((v) => /^(true|false)$/i.test(v))) return "boolean";
    return "string";
}
