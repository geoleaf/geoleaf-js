/*!
 * @geoleaf/profile-kit — what a feature collection holds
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

/** Where a data file lies and what it draws. */
interface DataPlace {
    /** `[west, south, east, north]`, or `null` when no feature has coordinates. */
    readonly bbox: [number, number, number, number] | null;
    /** The coordinate system the file names (`crs`), when it is not longitude and latitude. */
    readonly crs?: string;
    /** Features by geometry type; `null` counts features without geometry. */
    readonly geometryTypes: Record<string, number>;
}

/** What a collection holds. */
interface DataSummary extends DataPlace {
    readonly count: number;
    readonly fields: FieldSummary[];
    /** Attributes left out past {@link MAX_FIELDS}. */
    readonly fieldsOmitted: number;
}

/** A stored summary, as read back: each member is there or not, of any shape, until checked. */
interface StoredSummary {
    readonly count?: JsonValue;
    readonly bbox?: JsonValue;
    readonly crs?: JsonValue;
    readonly geometryTypes?: JsonValue;
    readonly fields?: JsonValue;
    readonly fieldsOmitted?: JsonValue;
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
    const crs = declaredCrs(collection);
    const summary = {
        count: features.length,
        bbox: bbox.w <= bbox.e ? [bbox.w, bbox.s, bbox.e, bbox.n] : null,
        ...(crs === null ? {} : { crs }),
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

/** The names of longitude and latitude in degrees, which is what the map reads. */
const LON_LAT = /(?:CRS84|EPSG:.*:?4326)$/i;

/** Longest system name kept: the file is a third party's. */
const MAX_CRS = 64;

/**
 * The coordinate system a collection names in a `crs` member — GeoJSON 2008; the current format
 * dropped it, and GIS software still writes it.
 *
 * @param collection - The collection.
 * @returns The name (`urn:ogc:def:crs:EPSG::2154`), or `null` when it names none, or names
 *   longitude and latitude in degrees.
 */
function declaredCrs(collection: JsonObject): string | null {
    const crs = collection.crs;
    const properties = isObject(crs) ? crs.properties : undefined;
    const name = isObject(properties) ? properties.name : undefined;
    if (typeof name !== "string" || !name.trim() || LON_LAT.test(name.trim())) return null;
    return name.trim().slice(0, MAX_CRS);
}

/**
 * Tells whether an extent cannot be longitudes and latitudes in degrees: the data is then in
 * another coordinate system — Lambert-93, a UTM zone, Web Mercator — and the map, which converts
 * nothing, cannot draw it. A longitude may pass ±180: data across the antimeridian does.
 *
 * @param extent - `[west, south, east, north]`.
 * @returns `true` when a latitude passes ±90 or a longitude ±360.
 * @example
 * isOffGlobe([651999, 6861999, 652100, 6862100]); // true
 */
export function isOffGlobe(extent: readonly [number, number, number, number]): boolean {
    const [west, south, east, north] = extent;
    return south < -90 || north > 90 || west < -360 || east > 360;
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
 * Reads where a data file lies and what it draws from its stored summary, which may say nothing
 * else — that of a FlatGeobuf file, whose features are not read (`summarizeFlatGeobuf`).
 *
 * @param value - The stored summary, untrusted.
 * @returns Its extent, its geometry types and the coordinate system it names; no extent and no
 *   type without a summary.
 */
export function readPlace(value: JsonObject | undefined): DataPlace {
    const stored: StoredSummary = value ?? {};
    const { bbox, crs, geometryTypes } = stored;
    const box =
        Array.isArray(bbox) && bbox.length === 4 && bbox.every((v) => typeof v === "number")
            ? (bbox as [number, number, number, number])
            : null;
    const types = isObject(geometryTypes) ? geometryTypes : {};
    return {
        bbox: box,
        ...(typeof crs === "string" ? { crs } : {}),
        geometryTypes: Object.fromEntries(
            Object.entries(types).filter(([, n]) => typeof n === "number")
        ) as Record<string, number>,
    };
}

/**
 * Reads a summary stored with a data file — untrusted, as everything read back is. A field of
 * an unexpected shape is dropped; a summary without a count or a field list is none.
 *
 * @param value - The stored summary.
 * @returns The summary, or `null` when its shape is not one.
 */
export function readSummary(value: JsonObject | undefined): DataSummary | null {
    const stored: StoredSummary = value ?? {};
    const { count, fields, fieldsOmitted } = stored;
    if (typeof count !== "number" || !Array.isArray(fields)) return null;
    return {
        ...readPlace(value),
        count,
        fields: fields.filter(isFieldSummary),
        fieldsOmitted: typeof fieldsOmitted === "number" ? fieldsOmitted : 0,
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
