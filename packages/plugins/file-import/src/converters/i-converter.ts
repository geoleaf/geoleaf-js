/*!
 * GeoLeaf File Import Plugin — Converter Contract
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { FeatureCollection, Geometry } from "geojson";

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

/** Most warnings a conversion keeps; the rest are counted and summed up in one last line. */
export const MAX_WARNINGS = 100;

/** Where a converter writes its warnings. A plain array fits, so does {@link boundedWarnings}. */
export interface WarningSink {
    /** Records one warning. */
    push(message: string): void;
}

/** A {@link WarningSink} that keeps the first warnings and counts the others. */
interface BoundedWarnings extends WarningSink {
    /**
     * The warnings kept, followed by one line counting those that were not — so the array holds
     * `max + 1` entries at most.
     */
    list(): string[];
}

/**
 * Creates a warning sink that cannot grow with the file: a file of a million bad rows would
 * otherwise produce a million strings.
 *
 * @param max - Warnings kept in full. Defaults to {@link MAX_WARNINGS}.
 * @returns The sink.
 */
export function boundedWarnings(max: number = MAX_WARNINGS): BoundedWarnings {
    const kept: string[] = [];
    let dropped = 0;
    return {
        push(message) {
            if (kept.length < max) kept.push(message);
            else dropped++;
        },
        list() {
            return dropped > 0 ? [...kept, `… and ${dropped} more warning(s)`] : [...kept];
        },
    };
}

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
    /** Non-fatal warnings emitted during conversion. */
    warnings: string[];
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
