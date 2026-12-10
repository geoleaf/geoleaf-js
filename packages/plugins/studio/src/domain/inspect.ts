/*!
 * @geoleaf-plugins/studio — what a feature collection holds
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The inspector reads a collection once, at import, and keeps a summary with the data file: its
 * features, the extent they cover, their geometry types, and for each attribute its type and its
 * first distinct values. The style assistants and the attribute pickers read the summary; only
 * freezing a graduated style and the map preview read the data again.
 *
 * Every count is bounded: a collection of a million features with a free-text field yields the
 * same small summary as a sample would — the bounds say what was left out.
 */

import { type JsonObject, type JsonValue } from "./json.js";

/** Most attributes described; beyond, the summary says how many were left out. */
const MAX_FIELDS = 200;
/** Most distinct values kept per attribute. */
const MAX_DISTINCT = 50;
/** Distinct values counted per attribute before the count stops ("more than …"). */
const DISTINCT_COUNT_CAP = 1000;

/** The type of an attribute across the features that carry it. */
type FieldType = "string" | "number" | "boolean" | "object" | "mixed" | "null";

/** One attribute, as the summary describes it. */
export interface FieldSummary {
    readonly name: string;
    readonly type: FieldType;
    /** Features that carry a non-null value. */
    readonly present: number;
    /** The first distinct scalar values, in order of appearance, {@link MAX_DISTINCT} at most. */
    readonly values: Array<string | number | boolean>;
    /** Distinct values counted, up to the cap. */
    readonly distinct: number;
    /** Whether the count stopped at its cap. */
    readonly distinctCapped: boolean;
}

/** What a collection holds. */
interface DataSummary {
    readonly count: number;
    /** `[west, south, east, north]`, or `null` when no feature has coordinates. */
    readonly bbox: [number, number, number, number] | null;
    /** Features by geometry type; `null` counts features without geometry. */
    readonly geometryTypes: Record<string, number>;
    readonly fields: FieldSummary[];
    /** Attributes left out past {@link MAX_FIELDS}. */
    readonly fieldsOmitted: number;
}

interface FieldTally {
    type: FieldType | null;
    present: number;
    seen: Set<string>;
    values: Array<string | number | boolean>;
}

/**
 * Summarizes a feature collection.
 *
 * @param collection - A checked GeoJSON FeatureCollection.
 * @returns Its summary, as plain JSON — it is stored with the data file's description.
 * @example
 * summarize({ type: "FeatureCollection", features: [
 *   { type: "Feature", geometry: { type: "Point", coordinates: [2, 48] }, properties: { kind: "a" } },
 * ] }).count; // 1
 */
export function summarize(collection: JsonObject): JsonObject {
    const features = Array.isArray(collection.features) ? collection.features : [];
    const bbox = { w: Infinity, s: Infinity, e: -Infinity, n: -Infinity };
    // A Map, turned into an object by `fromEntries`, which DEFINES its keys: a geometry type
    // read from the data can never reach a prototype setter.
    const geometryTypes = new Map<string, number>();
    const tallies = new Map<string, FieldTally>();
    let omitted = new Set<string>();
    for (const feature of features) {
        if (!isObject(feature)) continue;
        const geometry = isObject(feature.geometry) ? feature.geometry : null;
        const type = typeof geometry?.type === "string" ? geometry.type : "null";
        geometryTypes.set(type, (geometryTypes.get(type) ?? 0) + 1);
        if (geometry) extend(bbox, geometry);
        if (isObject(feature.properties)) omitted = tally(tallies, feature.properties, omitted);
    }
    // `satisfies` checks the shape and keeps the literal's type, which is plain JSON as it is.
    const summary = {
        count: features.length,
        bbox: bbox.w <= bbox.e ? [bbox.w, bbox.s, bbox.e, bbox.n] : null,
        geometryTypes: Object.fromEntries(geometryTypes),
        fields: [...tallies].map(([name, t]) => ({
            name,
            type: t.type ?? "null",
            present: t.present,
            values: t.values,
            distinct: t.seen.size,
            distinctCapped: t.seen.size >= DISTINCT_COUNT_CAP,
        })),
        fieldsOmitted: omitted.size,
    } satisfies DataSummary;
    return summary;
}

function tally(
    tallies: Map<string, FieldTally>,
    properties: JsonObject,
    omitted: Set<string>
): Set<string> {
    for (const [name, value] of Object.entries(properties)) {
        let t = tallies.get(name);
        if (!t) {
            if (tallies.size >= MAX_FIELDS) {
                omitted.add(name);
                continue;
            }
            t = { type: null, present: 0, seen: new Set(), values: [] };
            tallies.set(name, t);
        }
        if (value === null) continue;
        t.present += 1;
        t.type = merge(t.type, typeOf(value));
        if (typeof value === "object") continue;
        const token = `${typeof value}:${String(value)}`;
        if (t.seen.has(token) || t.seen.size >= DISTINCT_COUNT_CAP) continue;
        t.seen.add(token);
        if (t.values.length < MAX_DISTINCT) t.values.push(value);
    }
    return omitted;
}

function typeOf(value: JsonValue): FieldType {
    if (value === null) return "null";
    if (typeof value === "object") return "object";
    return typeof value as "string" | "number" | "boolean";
}

function merge(held: FieldType | null, next: FieldType): FieldType {
    return held === null || held === next ? next : "mixed";
}

/** Widens the box to every position of a geometry, nested collections included. */
function extend(box: { w: number; s: number; e: number; n: number }, geometry: JsonObject): void {
    if (Array.isArray(geometry.geometries)) {
        for (const g of geometry.geometries) if (isObject(g)) extend(box, g);
        return;
    }
    const walk = (coords: JsonValue): void => {
        if (!Array.isArray(coords)) return;
        const [x, y] = coords;
        if (typeof x === "number" && typeof y === "number") {
            if (!Number.isFinite(x) || !Number.isFinite(y)) return;
            box.w = Math.min(box.w, x);
            box.e = Math.max(box.e, x);
            box.s = Math.min(box.s, y);
            box.n = Math.max(box.n, y);
            return;
        }
        for (const c of coords) walk(c);
    };
    walk(geometry.coordinates ?? null);
}

function isObject(value: JsonValue | undefined): value is JsonObject {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Reads a summary stored with a data file — untrusted, as everything read back is. A field of
 * an unexpected shape is dropped; a summary without a count or a field list is none.
 *
 * @param value - The stored summary.
 * @returns The summary, or `null` when its shape is not one.
 */
export function readSummary(value: JsonObject | undefined): DataSummary | null {
    if (!value || typeof value.count !== "number" || !Array.isArray(value.fields)) return null;
    const bbox = value.bbox;
    const box =
        Array.isArray(bbox) && bbox.length === 4 && bbox.every((v) => typeof v === "number")
            ? (bbox as [number, number, number, number])
            : null;
    const types = isObject(value.geometryTypes) ? value.geometryTypes : {};
    return {
        count: value.count,
        bbox: box,
        geometryTypes: Object.fromEntries(
            Object.entries(types).filter(([, n]) => typeof n === "number")
        ) as Record<string, number>,
        fields: value.fields.filter(isFieldSummary),
        fieldsOmitted: typeof value.fieldsOmitted === "number" ? value.fieldsOmitted : 0,
    };
}

function isFieldSummary(value: JsonValue): value is JsonObject & FieldSummary {
    if (!isObject(value)) return false;
    const { name, type, present, values, distinct } = value;
    return (
        typeof name === "string" &&
        typeof type === "string" &&
        typeof present === "number" &&
        typeof distinct === "number" &&
        Array.isArray(values) &&
        values.every((v) => v !== null && typeof v !== "object")
    );
}
