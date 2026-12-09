/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The attribute join itself — rows of a parsed table written onto the features of a layer.
 *
 * 1. Keep the rows `where` selects (equality on dimension columns).
 * 2. Index them by normalized key. A key carried by several kept rows is a DUPLICATE: it leaves
 *    the index and is listed. Picking one of the rows would be a silent choice, and summing them
 *    is wrong for a rate — the join refuses rather than guesses.
 * 3. Give each feature the declared fields of its row, typed; a feature without a row receives
 *    `null` for each field, so a style falls back to its default rule and a popup shows the gap.
 *    Several features may share one key (a territory drawn as several polygons): each one
 *    receives the values.
 *
 * Linear in features and rows. Field names come from the profile, never from the table, and an
 * unsafe name (`__proto__`, `constructor`, `prototype`) is never written.
 */

import type { JoinDeclaration, KeySample } from "../../contracts/join.contract.js";
import { isUnsafeKey } from "../../utils/general/object-path-guard.js";
import { convertCell } from "./cell-conversion.js";
import { normalizeKey } from "./key-normalization.js";
import type { ParsedTable, TableRow } from "./table-parse.js";

/** How many keys a sample lists. The counts are always exact. */
const SAMPLE_SIZE = 20;

/** A feature as the loader holds it. */
export interface JoinableFeature {
    properties?: Record<string, unknown> | null;
    [key: string]: unknown;
}

/** What a join did — the counts of the report. */
export interface JoinCounts {
    rowsSelected: number;
    joined: number;
    /** Features that received no row; the sample lists their distinct keys. */
    featuresWithoutRow: KeySample;
    /** Kept, unique rows no feature asked for; the sample lists their keys. */
    rowsWithoutFeature: KeySample;
    /** Distinct keys carried by several kept rows. */
    duplicateKeys: KeySample;
    ignoredKeys: number;
    invalidValues: Record<string, number>;
    overwrittenFields: string[];
    /** Declared field names refused as unsafe — never written. */
    refusedFields: string[];
}

/** One row's converted values, in the order of the declared field names. */
type Values = (number | string | null)[];

class SampleCollector {
    count = 0;
    private readonly _keys = new Set<string>();

    add(key?: string): void {
        this.count++;
        if (key !== undefined && this._keys.size < SAMPLE_SIZE) this._keys.add(key);
    }

    toSample(): KeySample {
        return { count: this.count, sample: [...this._keys] };
    }
}

function _cellText(value: unknown): string | null {
    if (typeof value === "string") return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
    return null;
}

function _selected(row: TableRow, where: JoinDeclaration["where"]): boolean {
    if (!where) return true;
    for (const [column, admitted] of Object.entries(where)) {
        const text = _cellText(row[column]);
        if (text === null) return false;
        if (Array.isArray(admitted) ? !admitted.includes(text) : admitted !== text) return false;
    }
    return true;
}

interface RowIndex {
    rows: Map<string, Values>;
    duplicates: SampleCollector;
    ignored: number;
    unkeyed: number;
}

function _indexRows(
    rows: readonly TableRow[],
    decl: JoinDeclaration,
    fields: readonly string[],
    invalid: Map<string, number>
): RowIndex {
    const index = new Map<string, TableRow>();
    const duplicated = new Set<string>();
    let ignored = 0;
    let unkeyed = 0;
    for (const row of rows) {
        const key = normalizeKey(row[decl.on.table], decl.keys?.table);
        if (key.kind === "ignored") ignored++;
        else if (key.kind === "none") unkeyed++;
        else if (index.has(key.key) || duplicated.has(key.key)) duplicated.add(key.key);
        else index.set(key.key, row);
    }
    const duplicates = new SampleCollector();
    for (const key of duplicated) {
        index.delete(key);
        duplicates.add(key);
    }
    const decimal = decl.table.decimal ?? ".";
    const converted = new Map<string, Values>();
    for (const [key, row] of index) {
        const values: Values = new Array<number | string | null>(fields.length).fill(null);
        // Indexed loops, not `.entries()`: measured slower on a 35 000-feature layer.
        for (let i = 0; i < fields.length; i++) {
            const name = fields[i];
            if (name === undefined) continue;
            const field = decl.fields[name];
            if (!field) continue;
            const cell = convertCell(row[field.column], field, decimal);
            if (cell.invalid) invalid.set(name, (invalid.get(name) ?? 0) + 1);
            values[i] = cell.value;
        }
        converted.set(key, values);
    }
    return { rows: converted, duplicates, ignored, unkeyed };
}

function _write(
    props: Record<string, unknown>,
    fields: readonly string[],
    values: Values | null,
    overwritten: Set<string>
): void {
    for (let i = 0; i < fields.length; i++) {
        const name = fields[i];
        if (name === undefined) continue;
        if (Object.hasOwn(props, name)) overwritten.add(name);
        Object.defineProperty(props, name, {
            value: values ? (values[i] ?? null) : null,
            writable: true,
            enumerable: true,
            configurable: true,
        });
    }
}

function _propertiesOf(feature: JoinableFeature): Record<string, unknown> {
    if (!feature.properties || typeof feature.properties !== "object") feature.properties = {};
    return feature.properties;
}

/**
 * Joins a parsed table onto features, in place.
 *
 * @param features - The layer's features; their `properties` receive the declared fields.
 * @param table - The parsed table.
 * @param decl - The layer's join declaration.
 * @returns The counts of the join report.
 * @example
 * const counts = joinFeatures(collection.features, table, layer.join);
 * counts.joined; // → features that received a row
 */
export function joinFeatures(
    features: readonly JoinableFeature[],
    table: ParsedTable,
    decl: JoinDeclaration
): JoinCounts {
    const declared = Object.keys(decl.fields);
    const fields = declared.filter((name) => !isUnsafeKey(name));
    const invalid = new Map<string, number>();
    const selected = table.rows.filter((row) => _selected(row, decl.where));
    const index = _indexRows(selected, decl, fields, invalid);
    const without = new SampleCollector();
    const used = new Set<string>();
    const overwritten = new Set<string>();
    let joined = 0;
    let ignoredFeatures = 0;
    for (const feature of features) {
        const props = _propertiesOf(feature);
        const key = normalizeKey(props[decl.on.feature], decl.keys?.feature);
        const values = key.kind === "key" ? (index.rows.get(key.key) ?? null) : null;
        _write(props, fields, values, overwritten);
        if (values && key.kind === "key") {
            joined++;
            used.add(key.key);
        } else if (key.kind === "ignored") ignoredFeatures++;
        else without.add(key.kind === "key" ? key.key : undefined);
    }
    const orphans = new SampleCollector();
    for (const key of index.rows.keys()) if (!used.has(key)) orphans.add(key);
    for (let i = 0; i < index.unkeyed; i++) orphans.add();
    return {
        rowsSelected: selected.length,
        joined,
        featuresWithoutRow: without.toSample(),
        rowsWithoutFeature: orphans.toSample(),
        duplicateKeys: index.duplicates.toSample(),
        ignoredKeys: index.ignored + ignoredFeatures,
        invalidValues: Object.fromEntries(invalid),
        overwrittenFields: [...overwritten],
        refusedFields: declared.filter((name) => isUnsafeKey(name)),
    };
}
