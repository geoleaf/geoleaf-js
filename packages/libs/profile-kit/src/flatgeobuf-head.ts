/*!
 * @geoleaf/profile-kit — where a FlatGeobuf file lies and what it draws
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A FlatGeobuf file says in its header the extent of its features, their geometry type and their
 * coordinate system. Those three are read here by hand, without the format's library: they rank
 * the layer and tell data that is not in longitudes and latitudes. Its features are not read, so
 * nothing is said of its attributes.
 */

import type { JsonObject } from "./json.js";

/** Magic bytes, then the length of the header, then the header. */
const HEADER_AT = 12;
/** The geometry types, by their number in the format; 0 is "unknown". */
const GEOMETRIES = [
    "null",
    "Point",
    "LineString",
    "Polygon",
    "MultiPoint",
    "MultiLineString",
    "MultiPolygon",
    "GeometryCollection",
];
/** Places of the header's fields, in the order the format declares them. */
const ENVELOPE = 1;
const GEOMETRY_TYPE = 2;
const FEATURES_COUNT = 8;
const CRS = 10;
/** Place of the numeric code in the coordinate system's own table. */
const CRS_CODE = 1;

/** Where a field of a FlatBuffers table is written; 0 when the table leaves it out. */
function fieldAt(view: DataView, table: number, slot: number): number {
    const layout = table - view.getInt32(table, true);
    const at = 4 + 2 * slot;
    if (at + 2 > view.getUint16(layout, true)) return 0;
    const offset = view.getUint16(layout + at, true);
    return offset === 0 ? 0 : table + offset;
}

/** The four first numbers of the envelope: west, south, east, north. */
function envelopeOf(view: DataView, table: number): number[] | null {
    const field = fieldAt(view, table, ENVELOPE);
    if (field === 0) return null;
    const vector = field + view.getUint32(field, true);
    if (view.getUint32(vector, true) < 4) return null;
    const box = [0, 1, 2, 3].map((i) => view.getFloat64(vector + 4 + 8 * i, true));
    return box.every(Number.isFinite) ? box : null;
}

/** The code of the coordinate system, 0 when the header gives none. */
function crsCode(view: DataView, table: number): number {
    const field = fieldAt(view, table, CRS);
    if (field === 0) return 0;
    const code = fieldAt(view, field + view.getUint32(field, true), CRS_CODE);
    return code === 0 ? 0 : view.getInt32(code, true);
}

/**
 * Reads the extent, the geometry type and the coordinate system of a FlatGeobuf file.
 *
 * @param bytes - The file, or its beginning.
 * @returns What a data file's summary says of its place — `bbox`, `geometryTypes`, `crs` — with
 *   neither count nor attributes, which only its features tell; `null` when the header cannot be
 *   read.
 * @example
 * summarizeFlatGeobuf(bytes); // { bbox: [2, 48, 3, 49], geometryTypes: { Polygon: 12 } }
 */
export function summarizeFlatGeobuf(bytes: Uint8Array): JsonObject | null {
    if (bytes[0] !== 0x66 || bytes[1] !== 0x67 || bytes[2] !== 0x62) return null;
    try {
        const view = new DataView(
            bytes.buffer,
            bytes.byteOffset + HEADER_AT,
            bytes.byteLength - HEADER_AT
        );
        const table = view.getUint32(0, true);
        const type = fieldAt(view, table, GEOMETRY_TYPE);
        const count = fieldAt(view, table, FEATURES_COUNT);
        const name = GEOMETRIES[type === 0 ? 0 : view.getUint8(type)] ?? "null";
        const code = crsCode(view, table);
        return {
            bbox: envelopeOf(view, table),
            geometryTypes: {
                [name]: count === 0 ? 0 : Number(view.getBigUint64(count, true)),
            },
            ...(code === 0 || code === 4326 ? {} : { crs: `EPSG:${code}` }),
        };
    } catch {
        // An offset that leaves the file: a cut or a forged header.
        return null;
    }
}
