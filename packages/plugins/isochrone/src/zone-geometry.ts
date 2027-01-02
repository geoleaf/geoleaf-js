/*!
 * @geoleaf-plugins/isochrone — Geometry of a zone
 *
 * Reads the polygon an engine answered, whichever engine it is: every one of them writes GeoJSON.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import { isUnknownArray } from "@geoleaf/host-runtime";
import type { IsochroneGeometry, IsochronePosition } from "./model.js";

/**
 * Whether a position exists. A longitude may run past ±180, up to a full turn, as a zone across
 * the antimeridian is often written.
 */
function isPlace(position: readonly unknown[]): boolean {
    const [lon, lat] = position;
    return (
        typeof lon === "number" &&
        typeof lat === "number" &&
        Math.abs(lon) <= 360 &&
        Math.abs(lat) <= 90
    );
}

/**
 * Whether every position of a zone exists — what an engine registered by the application is held
 * to, whose zones were not read by {@link readGeometry}.
 *
 * @param geometry The zone.
 * @returns `false` as soon as one position is missing, is not a number or is off the Earth.
 */
export function isOnEarth(geometry: IsochroneGeometry): boolean {
    const isRing = (ring: readonly IsochronePosition[]): boolean =>
        ring.every((position) => isUnknownArray(position) && isPlace(position));
    return geometry.type === "Polygon"
        ? geometry.coordinates.every(isRing)
        : geometry.coordinates.every((polygon) => polygon.every(isRing));
}

/**
 * Copies a position, keeping numbers only.
 *
 * @param value What the engine sent where a position is expected.
 * @returns The position, or `null` when it is not at least two finite numbers, or off the Earth.
 */
function readPosition(value: unknown): IsochronePosition | null {
    if (!isUnknownArray(value) || !isPlace(value)) return null;
    return value.every((n): n is number => typeof n === "number" && Number.isFinite(n))
        ? [...value]
        : null;
}

/**
 * Copies a list, reading each entry with `read`.
 *
 * @param value What the engine sent where a list is expected.
 * @param read Reads one entry, or answers `null`.
 * @returns The entries, or `null` when the list is empty, is not a list, or holds an entry
 *   that cannot be read.
 */
function readList<T>(value: unknown, read: (entry: unknown) => T | null): T[] | null {
    if (!Array.isArray(value) || value.length === 0) return null;
    const out: T[] = [];
    for (const entry of value) {
        const item = read(entry);
        if (item === null) return null;
        out.push(item);
    }
    return out;
}

/**
 * Copies the rings of one polygon.
 *
 * @param value What the engine sent where a polygon's coordinates are expected.
 * @returns The rings, or `null`.
 */
function readPolygon(value: unknown): IsochronePosition[][] | null {
    return readList(value, (ring) => readList(ring, readPosition));
}

/**
 * Reads the geometry of one feature.
 *
 * @param value The feature's `geometry`.
 * @returns A polygon or a multi-polygon, or `null` for anything else.
 */
export function readGeometry(value: unknown): IsochroneGeometry | null {
    const geometry = (value ?? {}) as { type?: unknown; coordinates?: unknown };
    if (geometry.type === "Polygon") {
        const coordinates = readPolygon(geometry.coordinates);
        return coordinates ? { type: "Polygon", coordinates } : null;
    }
    if (geometry.type === "MultiPolygon") {
        const coordinates = readList(geometry.coordinates, readPolygon);
        return coordinates ? { type: "MultiPolygon", coordinates } : null;
    }
    return null;
}
