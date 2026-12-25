/*!
 * GeoLeaf File Import Plugin — Converter Contract
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { FeatureCollection, Geometry } from "geojson";
import type { ConvertIssue } from "./issues.js";

/** GeoJSON FeatureCollection shorthand used throughout the plugin. */
export type GeoJSONFeatureCollection = FeatureCollection<Geometry>;

/**
 * A fresh, empty FeatureCollection. Converters return this on empty or
 * unparseable input, so the shape (`{ type, features: [] }`) is defined once here
 * rather than re-declared in each converter.
 */
export const emptyFC = (): GeoJSONFeatureCollection => ({
    type: "FeatureCollection",
    features: [],
});

/**
 * Whether a latitude and a longitude are finite and inside the globe.
 *
 * @param lat - Latitude in degrees.
 * @param lon - Longitude in degrees.
 * @returns `true` when `lat` is within [-90, 90] and `lon` within [-180, 180].
 */
export function isLatLon(lat: number, lon: number): boolean {
    return (
        Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
    );
}

/**
 * Result returned by every converter.
 * `data` contains the converted GeoJSON; `warnings` lists non-fatal issues
 * encountered during conversion (e.g. unsupported elements, coordinate gaps).
 */
export interface ConvertResult {
    /** Converted GeoJSON FeatureCollection. */
    data: GeoJSONFeatureCollection;
    /** Non-fatal warnings emitted during conversion, in English. */
    warnings: string[];
    /**
     * The same warnings as codes and values, one per entry of `warnings` and in the same order,
     * for a host that words them in its own language. Absent from a converter that gives none.
     */
    issues?: ConvertIssue[];
}

/**
 * Contract that every format converter must implement.
 * Input is a string (XML/CSV/JSON text) or ArrayBuffer (binary like KMZ).
 */
export interface IFileConverter {
    /** Human-readable format name (e.g. "GPX", "KML"). */
    readonly formatName: string;

    /**
     * Convert raw file content to a GeoJSON FeatureCollection.
     * @param input - File content as string (text formats) or ArrayBuffer (binary).
     * @returns Conversion result with data and optional warnings.
     */
    convert(input: string | ArrayBuffer): ConvertResult | Promise<ConvertResult>;
}

/** Most warnings a conversion keeps; the rest are counted and summed up in one last line. */
export const MAX_WARNINGS = 100;
