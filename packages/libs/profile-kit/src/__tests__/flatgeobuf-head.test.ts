// @vitest-environment node
/*!
 * @geoleaf/profile-kit — the place of a FlatGeobuf file, read from its header
 * © 2026 Mattieu Pottier — MIT License
 */
import { describe, expect, it } from "vitest";

import { isOffGlobe, readPlace, readSummary, summarizeFlatGeobuf } from "../index.js";

/** A FlatGeobuf header holding the fields read, laid out as the format's builder does. */
function header(options: { box?: number[]; type?: number; count?: bigint; crs?: number }) {
    const bytes = new Uint8Array(12 + 160);
    bytes.set([0x66, 0x67, 0x62, 0x03, 0x66, 0x67, 0x62, 0x00]);
    const view = new DataView(bytes.buffer, 12);
    const layout = 4;
    const table = 32;
    view.setUint32(0, table, true);
    view.setUint16(layout, 4 + 2 * 11, true);
    view.setInt32(table, table - layout, true);
    /** Writes the place of a field, `at` bytes into the table. */
    const field = (slot: number, at: number) => view.setUint16(layout + 4 + 2 * slot, at, true);
    if (options.box) {
        field(1, 4);
        view.setUint32(table + 4, 60, true);
        view.setUint32(table + 64, options.box.length, true);
        options.box.forEach((v, i) => view.setFloat64(table + 68 + 8 * i, v, true));
    }
    if (options.type !== undefined) {
        field(2, 8);
        view.setUint8(table + 8, options.type);
    }
    if (options.count !== undefined) {
        field(8, 12);
        view.setBigUint64(table + 12, options.count, true);
    }
    if (options.crs !== undefined) {
        // The system's own table, at 40, laid out at 28: its code is the second field.
        field(10, 20);
        view.setUint32(table + 20, 20, true);
        view.setUint16(table + 28, 8, true);
        view.setUint16(table + 28 + 6, 4, true);
        view.setInt32(table + 40, 12, true);
        view.setInt32(table + 44, options.crs, true);
    }
    return bytes;
}

describe("summarizeFlatGeobuf", () => {
    it("reads the extent, the geometry type and the coordinate system", () => {
        const box = [652000, 6862000, 653000, 6863000];
        const summary = summarizeFlatGeobuf(header({ box, type: 6, count: 3n, crs: 2154 }));
        expect(summary).toEqual({
            bbox: box,
            geometryTypes: { MultiPolygon: 3 },
            crs: "EPSG:2154",
        });
        expect(isOffGlobe(readPlace(summary!).bbox!)).toBe(true);
        // Nothing is known of its attributes: it is no whole summary.
        expect(readSummary(summary!)).toBeNull();
    });

    it("names no system for longitudes and latitudes, and no extent when the header has none", () => {
        expect(summarizeFlatGeobuf(header({ type: 1, count: 2n, crs: 4326 }))).toEqual({
            bbox: null,
            geometryTypes: { Point: 2 },
        });
    });

    it("answers null to what is not one, or is cut", () => {
        expect(summarizeFlatGeobuf(new TextEncoder().encode("{}"))).toBeNull();
        expect(summarizeFlatGeobuf(header({ type: 1 }).slice(0, 30))).toBeNull();
        expect(summarizeFlatGeobuf(new Uint8Array([0x66, 0x67, 0x62]))).toBeNull();
    });
});
