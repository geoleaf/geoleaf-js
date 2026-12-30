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
 * A correspondence table (`recode`), when the join declares one, rewrites the normalized keys of
 * one side before they meet: the rows' keys before they are indexed, or the features' keys before
 * they are looked up (`code-recode.ts`).
 *
 * Linear in features and rows. Field names come from the profile, never from the table, and an
 * unsafe name (`__proto__`, `constructor`, `prototype`) is never written.
 */

import type { JoinDeclaration, KeySample } from "../../contracts/join.contract.js";
import { isUnsafeKey } from "../../utils/general/object-path-guard.js";
import { convertCell } from "./cell-conversion.js";
import { RecodeCounter, recodeKey, type RecodeTable } from "./code-recode.js";
import { normalizeKey } from "./key-normalization.js";
import { SampleCollector } from "./key-sample.js";
import type { ParsedTable, TableRow } from "./table-parse.js";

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
    /** Set when a correspondence table was applied. */
    recode?: RecodeCounts;
}

/** What a correspondence table did during one join. */
interface RecodeCounts {
    /** Keys of the rewritten side that the table rewrote. */
    recoded: number;
    /** Keys of the rewritten side the table names nowhere. */
    notInTable: KeySample;
    /** Features that received a row reached by several distinct original keys. */
    sharedRows: number;
}

/** One row's converted values, in the order of the declared field names. */
type Values = (number | string | null)[];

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
    invalid: Map<string, number>,
    rewrite: ((key: string) => string) | null
): RowIndex {
    const index = new Map<string, TableRow>();
    const duplicated = new Set<string>();
    let ignored = 0;
    let unkeyed = 0;
    for (const row of rows) {
        const key = normalizeKey(row[decl.on.table], decl.keys?.table);
        if (key.kind === "ignored") ignored++;
        else if (key.kind === "none") unkeyed++;
        else {
            // Rewritten rows meet here: a merge's former rows become duplicates, refused.
            const k = rewrite ? rewrite(key.key) : key.key;
            if (index.has(k) || duplicated.has(k)) duplicated.add(k);
            else index.set(k, row);
        }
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
        const value = values ? (values[i] ?? null) : null;
        // The same value again replaces nothing: a layer written again is joined again.
        if (Object.hasOwn(props, name) && props[name] !== value) overwritten.add(name);
        Object.defineProperty(props, name, {
            value,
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

/** The rows several distinct original keys reached, for a feature-side correspondence table. */
class Convergence {
    private readonly _origins = new Map<string, Set<string>>();
    private readonly _rows: string[] = [];

    add(row: string, original: string): void {
        const origins = this._origins.get(row);
        if (origins) origins.add(original);
        else this._origins.set(row, new Set([original]));
        this._rows.push(row);
    }

    /** Features whose row was reached by several distinct original keys. */
    shared(): number {
        return this._rows.filter((row) => (this._origins.get(row)?.size ?? 0) > 1).length;
    }
}

interface FeaturePass {
    joined: number;
    ignored: number;
    without: SampleCollector;
    used: Set<string>;
    overwritten: Set<string>;
    shared: number;
}

function _joinEach(
    features: readonly JoinableFeature[],
    decl: JoinDeclaration,
    fields: readonly string[],
    rows: Map<string, Values>,
    rewrite: ((key: string) => string) | null
): FeaturePass {
    const pass: FeaturePass = {
        joined: 0,
        ignored: 0,
        without: new SampleCollector(),
        used: new Set(),
        overwritten: new Set(),
        shared: 0,
    };
    const convergence = rewrite ? new Convergence() : null;
    for (const feature of features) {
        const props = _propertiesOf(feature);
        const key = normalizeKey(props[decl.on.feature], decl.keys?.feature);
        const row = key.kind !== "key" ? null : rewrite ? rewrite(key.key) : key.key;
        const values = row === null ? null : (rows.get(row) ?? null);
        _write(props, fields, values, pass.overwritten);
        if (values && row !== null && key.kind === "key") {
            pass.joined++;
            pass.used.add(row);
            convergence?.add(row, key.key);
        } else if (key.kind === "ignored") pass.ignored++;
        // The sample shows the key the feature carries, not its rewrite: that is what one fixes.
        else pass.without.add(key.kind === "key" ? key.key : undefined);
    }
    pass.shared = convergence?.shared() ?? 0;
    return pass;
}

/**
 * Joins a parsed table onto features, in place.
 *
 * @param features - The layer's features; their `properties` receive the declared fields.
 * @param table - The parsed table.
 * @param decl - The layer's join declaration.
 * @param recode - The declared correspondence table, read and checked; `null` or absent, no key
 *   is rewritten (none declared, or it could not be read).
 * @returns The counts of the join report, with those of the correspondence table when one was
 *   applied.
 * @example
 * const counts = joinFeatures(collection.features, table, layer.join);
 * counts.joined; // → features that received a row
 */
export function joinFeatures(
    features: readonly JoinableFeature[],
    table: ParsedTable,
    decl: JoinDeclaration,
    recode?: RecodeTable | null
): JoinCounts {
    const declared = Object.keys(decl.fields);
    const fields = declared.filter((name) => !isUnsafeKey(name));
    const invalid = new Map<string, number>();
    const counter = recode ? new RecodeCounter() : null;
    const rewrite =
        recode && counter ? (key: string): string => recodeKey(key, recode, counter) : null;
    const selected = table.rows.filter((row) => _selected(row, decl.where));
    const tableRewrite = recode?.side === "table" ? rewrite : null;
    const index = _indexRows(selected, decl, fields, invalid, tableRewrite);
    const featureRewrite = recode?.side === "feature" ? rewrite : null;
    const pass = _joinEach(features, decl, fields, index.rows, featureRewrite);
    const orphans = new SampleCollector();
    for (const key of index.rows.keys()) if (!pass.used.has(key)) orphans.add(key);
    for (let i = 0; i < index.unkeyed; i++) orphans.add();
    const counts: JoinCounts = {
        rowsSelected: selected.length,
        joined: pass.joined,
        featuresWithoutRow: pass.without.toSample(),
        rowsWithoutFeature: orphans.toSample(),
        duplicateKeys: index.duplicates.toSample(),
        ignoredKeys: index.ignored + pass.ignored,
        invalidValues: Object.fromEntries(invalid),
        overwrittenFields: [...pass.overwritten],
        refusedFields: declared.filter((name) => isUnsafeKey(name)),
    };
    if (counter) {
        counts.recode = {
            recoded: counter.recoded,
            notInTable: counter.notInTable.toSample(),
            sharedRows: pass.shared,
        };
    }
    return counts;
}
