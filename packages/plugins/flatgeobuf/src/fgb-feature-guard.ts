/*!
 * GeoLeaf FlatGeobuf Plugin — Guard on the features read
 *
 * In a FlatBuffers file the parts of a geometry are offsets, and several offsets may name the same
 * bytes: a few hundred bytes can unfold into millions of geometries. The bytes read say nothing of
 * what they become, so each feature is walked before the library turns it into GeoJSON, and held
 * to what its own bytes could carry.
 * @internal Not part of the public API.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { fromFeature } from "flatgeobuf/lib/mjs/geojson/feature.js";
import type { Geometry } from "flatgeobuf/lib/mjs/flat-geobuf/geometry.js";
import { FgbRefusedError } from "./fgb-guards.js";

/** Vertices, rings and parts one load may unfold. A higher `maxBytes` raises it with itself. */
const MAX_VERTICES = 5_000_000;
/**
 * How many times its own bytes one feature may unfold into. What repeats nothing stays under once;
 * the margin is for a writer that would name the same bytes twice.
 */
const MAX_UNFOLDING = 4;
/** Collections nested in one another that are still read. */
const MAX_DEPTH = 8;

function malformed(detail: string): FgbRefusedError {
    return new FgbRefusedError("malformed-geometry", detail);
}

/** Refuses ring ends that go backwards, or past the vertices they cut. */
function assertEnds(ends: Uint32Array, vertices: number): void {
    let previous = 0;
    for (const end of ends) {
        if (end < previous || end > vertices)
            throw malformed("its rings do not match its vertices.");
        previous = end;
    }
}

/** The lengths a geometry announces, refused when its file could not hold them. */
function announcedLengths(geometry: Geometry): { xy: number; ends: number; parts: number } {
    const size = geometry.bb?.capacity() ?? 0;
    const xy = geometry.xyLength();
    const ends = geometry.endsLength();
    const parts = geometry.partsLength();
    if (xy * 8 > size || ends * 4 > size || parts * 4 > size) {
        throw malformed("it announces more than the file holds.");
    }
    return { xy, ends, parts };
}

/**
 * The library's feature reader, behind a count shared by all the features of one load.
 *
 * @param maxBytes Most bytes the load may read: what its features weigh together, one feature
 *   named twice counted twice, stays under it too.
 * @returns A `fromFeature` that throws a {@link FgbRefusedError} instead of unfolding a feature
 *   past the limits: those of the load, and {@link MAX_UNFOLDING} times the feature's own bytes.
 */
export function guardedFromFeature(maxBytes: number): typeof fromFeature {
    // A vertex takes sixteen bytes: a file within `maxBytes` that repeats nothing stays below.
    const maxVertices = Math.max(MAX_VERTICES, maxBytes / 16);
    let vertices = 0;
    let bytes = 0;
    /** What the feature being read may still unfold into, in bytes. */
    let allowance = 0;

    const spend = (count: number, weight: number): void => {
        vertices += count;
        allowance -= weight;
        if (vertices > maxVertices) {
            throw new FgbRefusedError("too-many-vertices", `more than ${maxVertices} vertices.`);
        }
        if (allowance < 0) {
            throw new FgbRefusedError(
                "too-many-vertices",
                `a feature unfolds into more than ${MAX_UNFOLDING} times its bytes.`
            );
        }
    };

    const walk = (geometry: Geometry, depth: number): void => {
        if (depth > MAX_DEPTH) throw malformed(`its parts nest deeper than ${MAX_DEPTH} levels.`);
        const { xy, ends, parts } = announcedLengths(geometry);
        // A part costs its offset and its table, four bytes each at least.
        const numbers = xy + geometry.zLength() + geometry.mLength();
        spend(1 + xy / 2 + ends, 8 + numbers * 8 + ends * 4);
        if (ends) assertEnds(geometry.endsArray() ?? new Uint32Array(), xy / 2);
        for (let i = 0; i < parts; i++) {
            const part = geometry.parts(i);
            if (part) walk(part, depth + 1);
        }
    };

    return (id, feature, header) => {
        const size = feature.bb?.capacity() ?? 0;
        bytes += size;
        allowance = size * MAX_UNFOLDING;
        if (bytes > maxBytes) {
            throw new FgbRefusedError("too-large", `its features weigh over ${maxBytes} bytes.`);
        }
        const geometry = feature.geometry();
        if (geometry) walk(geometry, 0);
        return fromFeature(id, feature, header);
    };
}
