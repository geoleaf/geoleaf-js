/*!
 * @geoleaf/mcp — how well the codes of a join meet
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The coverage of a join, measured before the map loads it: the codes of the layer's features
 * against the codes of the table. The features are read from the layer's embedded data, or from
 * its linked GeoJSON; tiles and services are not read, and the report says the side is unknown.
 *
 * The codes are compared trimmed, as the map compares them before any declared normalization: a
 * report that finds nothing usually means a key needs `keys` (a prefix, padding, case).
 */

import { layerAssets, type JsonObject } from "@geoleaf/profile-kit";

import { FetchRefused } from "../net/guarded-fetch.js";
import { readSourceText } from "./source-text.js";
import { safeText } from "../net/sniff.js";
import { layerConfig, type OpenedProfile } from "../profile/open-profile.js";
import type { Fetcher, ToolJson } from "../tool.js";
import { PrepareError, readCsv, readGeoJson, type Table } from "./data-table.js";

/** A linked GeoJSON is read for coverage up to this size; larger, the side is unknown. */
const COVERAGE_BYTES = 5 * 1024 * 1024;

/** Codes listed as examples, per side. */
const SAMPLE = 8;

/**
 * A side the measure could not read stays unknown: the coverage is a help, and a source that does
 * not answer or a file that does not parse must not stop the join it describes.
 */
async function unknownOnFailure(
    read: () => Promise<Set<string> | null>
): Promise<Set<string> | null> {
    try {
        return await read();
    } catch (err) {
        if (err instanceof FetchRefused || err instanceof PrepareError) return null;
        throw err;
    }
}

function keysOf(table: Table, column: string): Set<string> | null {
    if (!table.columns.includes(column)) return null;
    return new Set(
        table.rows.map((r) => String(r.cells.get(column) ?? "").trim()).filter((k) => k !== "")
    );
}

/**
 * The codes the layer's features carry.
 *
 * @param opened - The opened profile.
 * @param layer - The layer.
 * @param property - The feature property holding the code.
 * @param fetch - The guarded fetcher, for a linked GeoJSON.
 * @returns The codes, or `null` when the features cannot be read here: tiles or a service, a
 *   source that does not answer, a file that does not parse or holds too many rows.
 */
export async function featureKeys(
    opened: OpenedProfile,
    layer: string,
    property: string,
    fetch: Fetcher
): Promise<Set<string> | null> {
    return unknownOnFailure(() => readFeatureKeys(opened, layer, property, fetch));
}

async function readFeatureKeys(
    opened: OpenedProfile,
    layer: string,
    property: string,
    fetch: Fetcher
): Promise<Set<string> | null> {
    for (const asset of layerAssets(opened.draft, layer)) {
        const bytes = opened.bytes.get(asset.path);
        if (bytes !== undefined && /\.(geo)?json$/.test(asset.path)) {
            return keysOf(readGeoJson(readSourceText(bytes).text), property);
        }
    }
    const data = (layerConfig(opened.draft, layer)["data"] ?? {}) as JsonObject;
    // A linked GeoJSON file names its address in `data.file`, as the kit declares it.
    const url = typeof data["file"] === "string" ? data["file"] : null;
    if (url === null || !/^https:/.test(url)) return null;
    const reply = await fetch({ url, maxBytes: COVERAGE_BYTES });
    if (reply.status !== 200 || reply.truncated) return null;
    return keysOf(readGeoJson(readSourceText(reply.body).text), property);
}

/**
 * The codes of the join table.
 *
 * @param source - The embedded table's bytes, or where a linked table is.
 * @param column - The column holding the code.
 * @param fetch - The guarded fetcher.
 * @returns The codes, or `null` when the table cannot be read here: a JSON table, a source that
 *   does not answer, a file that does not parse or holds too many rows.
 */
export async function tableKeys(
    source: Uint8Array | LinkedTable,
    column: string,
    fetch: Fetcher
): Promise<Set<string> | null> {
    return unknownOnFailure(() => readTableKeys(source, column, fetch));
}

async function readTableKeys(
    source: Uint8Array | LinkedTable,
    column: string,
    fetch: Fetcher
): Promise<Set<string> | null> {
    if (source instanceof Uint8Array) return keysOf(readCsv(readSourceText(source).text), column);
    if (source.format !== "csv") return null;
    const reply = await fetch({ url: source.url, maxBytes: COVERAGE_BYTES });
    if (reply.status !== 200 || reply.truncated) return null;
    const text = readSourceText(reply.body).text;
    return keysOf(
        source.delimiter === null ? readCsv(text) : readCsv(text, source.delimiter),
        column
    );
}

/** A table the page reads from an address. */
export interface LinkedTable {
    readonly url: string;
    readonly format: "csv" | "json";
    /** The CSV delimiter when not guessed. */
    readonly delimiter: string | null;
}

function sample(keys: Iterable<string>): string[] {
    return [...keys].slice(0, SAMPLE).map((k) => safeText(k));
}

/**
 * The coverage report.
 *
 * @param features - The features' codes, or `null` when unknown.
 * @param table - The table's codes, or `null` when unknown.
 * @returns Matched and unmatched counts, and example codes left alone on each side.
 */
export function coverage(features: Set<string> | null, table: Set<string> | null): ToolJson {
    if (features === null || table === null) {
        return {
            measured: false,
            note: `${features === null ? "the features" : "the table"} could not be read here; the map's join report will say`,
        };
    }
    const alone = [...features].filter((k) => !table.has(k));
    const unused = [...table].filter((k) => !features.has(k));
    return {
        measured: true,
        featureCodes: features.size,
        matched: features.size - alone.length,
        unmatched: alone.length,
        unmatchedSample: sample(alone),
        tableCodesUnused: unused.length,
        tableUnusedSample: sample(unused),
    };
}
