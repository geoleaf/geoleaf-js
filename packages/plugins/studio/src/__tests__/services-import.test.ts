// @vitest-environment node
/*!
 * @geoleaf-plugins/studio — importing a dropped file
 * © 2026 Mattieu Pottier — MIT License
 */
import { describe, expect, it, vi } from "vitest";

import { MAX_FILE_BYTES, MAX_PROFILE_BYTES, summarize } from "@geoleaf/profile-kit";
import { type DroppedFile, type ImportDeps, importFile } from "../services/import.js";

const ROOMY = { remainingBytes: MAX_PROFILE_BYTES };

/** A dropped file whose reads are counted. */
function dropped(name: string, content: string | Uint8Array, size?: number) {
    const bytes = typeof content === "string" ? new TextEncoder().encode(content) : content;
    const read = vi.fn(() => Promise.resolve(bytes.slice().buffer));
    const file: DroppedFile = { name, size: size ?? bytes.byteLength, read };
    return { file, read };
}

const POINT = {
    type: "Feature",
    geometry: { type: "Point", coordinates: [2.35, 48.85] },
    properties: { kind: "a" },
};
const COLLECTION = { type: "FeatureCollection", features: [POINT] };

describe("importFile — what the map reads as it is", () => {
    it("keeps a GeoJSON collection, under a profile name, with its features for the inspector", async () => {
        const { file } = dropped("Mes Sites.GeoJSON", JSON.stringify(COLLECTION));
        const result = await importFile(file, "layer", ROOMY, {});
        expect(result).toMatchObject({
            ok: true,
            kind: "geojson",
            fileName: "mes-sites.geojson",
            mediaType: "application/geo+json",
            collection: COLLECTION,
            notices: [],
        });
    });

    it("wraps a lone Feature into a collection", async () => {
        const { file } = dropped("a.json", JSON.stringify(POINT));
        const result = await importFile(file, "layer", ROOMY, {});
        expect(result.ok && result.collection).toEqual(COLLECTION);
    });

    it("keeps a JSON that is no GeoJSON, and says it needs a mapping", async () => {
        const { file } = dropped("api.json", '{"results":[{"lat":1,"lng":2}]}');
        const result = await importFile(file, "layer", ROOMY, {});
        expect(result).toMatchObject({ ok: true, kind: "json", fileName: "api.json" });
        expect(result.ok && result.notices.map((n) => n.key)).toEqual([
            "studio.import.needsMapping",
        ]);
    });

    it.each([
        ["not JSON", "{", "studio.import.badJson"],
        ["not UTF-8", new Uint8Array([0xff, 0xfe, 0x00]), "studio.import.badJson"],
        [
            "a collection without features",
            '{"type":"FeatureCollection"}',
            "studio.import.badGeoJson",
        ],
        [
            "an unknown geometry",
            '{"type":"FeatureCollection","features":[{"type":"Feature","geometry":{"type":"Circle"}}]}',
            "studio.import.badFeature",
        ],
    ])("refuses %s", async (_name, content, key) => {
        const { file } = dropped("a.geojson", content);
        const result = await importFile(file, "layer", ROOMY, {});
        expect(result).toEqual({ ok: false, reason: expect.objectContaining({ key }) });
    });

    it("keeps a FlatGeobuf file byte for byte; the badge, not the import, names its plugin", async () => {
        const bytes = fgbHeader(3n, 0);
        const { file } = dropped("routes.FGB", bytes);
        const result = await importFile(file, "layer", ROOMY, {});
        expect(result).toMatchObject({ ok: true, kind: "flatgeobuf", fileName: "routes.fgb" });
        expect(result.ok && [...result.bytes]).toEqual([...bytes]);
        expect(result.ok && result.notices).toEqual([]);
    });

    it("refuses a .fgb whose header announces an index over zero features", async () => {
        // A reader that sizes the index from these two numbers never returns: written into the
        // profile, the file would freeze the map of every visitor.
        const { file } = dropped("trap.fgb", fgbHeader(0n, 16));
        const result = await importFile(file, "layer", ROOMY, {});
        expect(result).toMatchObject({ ok: false, reason: { key: "studio.import.badFlatGeobuf" } });
    });

    it("refuses a .fgb cut inside its header", async () => {
        const { file } = dropped("cut.fgb", fgbHeader(3n, 0).slice(0, 20));
        const result = await importFile(file, "layer", ROOMY, {});
        expect(result).toMatchObject({ ok: false, reason: { key: "studio.import.badFlatGeobuf" } });
    });

    it("refuses a .fgb that does not start like FlatGeobuf — a name is only a claim", async () => {
        const { file } = dropped("x.fgb", '{"type":"FeatureCollection","features":[]}');
        const result = await importFile(file, "layer", ROOMY, {});
        expect(result).toMatchObject({ ok: false, reason: { key: "studio.import.notFlatGeobuf" } });
    });
});

describe("importFile — converted, or refused with the reason", () => {
    it.each([
        ["a.shp", "studio.import.refused.shapefile"],
        ["a.DBF", "studio.import.refused.shapefile"],
        ["a.gpkg", "studio.import.refused.geopackage"],
        ["a.tif", "studio.import.refused.raster"],
        ["a.pmtiles", "studio.import.refused.pmtiles"],
        ["a.zip", "studio.import.refused.archive"],
        ["a.xlsx", "studio.import.refused.unknown"],
        ["noextension", "studio.import.refused.noExtension"],
    ])("refuses %s without reading it", async (name, key) => {
        const { file, read } = dropped(name, "x");
        const result = await importFile(file, "layer", ROOMY, {});
        expect(result).toMatchObject({ ok: false, reason: { key } });
        expect(read).not.toHaveBeenCalled();
    });

    it("says which plugin converts a GPX when the host has none", async () => {
        const { file, read } = dropped("trace.gpx", "<gpx/>");
        const result = await importFile(file, "layer", ROOMY, {});
        expect(result).toEqual({
            ok: false,
            reason: { key: "studio.import.needsFileImport", params: { ext: "gpx" } },
        });
        expect(read).not.toHaveBeenCalled();
    });

    it("converts through file-import, keeps what it said, and records the format", async () => {
        const convert = vi.fn(() =>
            Promise.resolve({ data: COLLECTION, warnings: ["1 point skipped"] })
        );
        const { file } = dropped("Trace.gpx", "<gpx/>");
        const result = await importFile(file, "layer", ROOMY, { convert });
        expect(convert).toHaveBeenCalledWith(file);
        expect(result).toMatchObject({
            ok: true,
            kind: "geojson",
            fileName: "trace.geojson",
            convertedFrom: "gpx",
            notices: [{ key: "studio.import.converterSaid", params: { text: "1 point skipped" } }],
        });
    });

    it("refuses an empty conversion — file-import says a failure that way, it never rejects", async () => {
        const convert = () =>
            Promise.resolve({
                data: { type: "FeatureCollection", features: [] },
                warnings: ["Conversion failed for a.csv"],
            });
        const { file } = dropped("a.csv", "x");
        const result = await importFile(file, "layer", ROOMY, { convert });
        expect(result).toMatchObject({
            ok: false,
            reason: { key: "studio.import.convertFailed" },
            notices: [
                {
                    key: "studio.import.converterSaid",
                    params: { text: "Conversion failed for a.csv" },
                },
            ],
        });
    });

    it("says what file-import said in the reader's language, by its code", async () => {
        const convert = () =>
            Promise.resolve({
                data: COLLECTION,
                warnings: ["Row 3: invalid coordinates, skipped", "Something new"],
                issues: [
                    { code: "rowCoordinates", params: { row: "3" } },
                    { code: "notYetKnown", params: {} },
                ],
            });
        const { file } = dropped("a.csv", "x");
        const result = await importFile(file, "layer", ROOMY, { convert });
        expect(result.ok && result.notices).toEqual([
            { key: "studio.convert.rowCoordinates", params: { row: "3" } },
            { key: "studio.import.converterSaid", params: { text: "Something new" } },
        ]);
    });
});

describe("importFile — data that is not in longitudes and latitudes", () => {
    const lambert = {
        type: "FeatureCollection",
        crs: { type: "name", properties: { name: "urn:ogc:def:crs:EPSG::2154" } },
        features: [{ ...POINT, geometry: { type: "Point", coordinates: [652000, 6862000] } }],
    };

    it("refuses a projected GeoJSON, and names the system it declares", async () => {
        const { file } = dropped("a.geojson", JSON.stringify(lambert));
        expect(await importFile(file, "layer", ROOMY, {})).toEqual({
            ok: false,
            reason: {
                key: "studio.import.projected",
                params: { detail: "urn:ogc:def:crs:EPSG::2154" },
            },
        });
    });

    it("refuses one that names no system: the detail gives where it starts", async () => {
        const { crs: _crs, ...unnamed } = lambert;
        const { file } = dropped("a.geojson", JSON.stringify(unnamed));
        expect(await importFile(file, "layer", ROOMY, {})).toMatchObject({
            ok: false,
            reason: { key: "studio.import.projected", params: { detail: "652000, 6862000" } },
        });
    });
});

describe("importFile — the limits come before the bytes", () => {
    it("refuses a file over the per-file limit on its declared size", async () => {
        const { file, read } = dropped("big.geojson", "{}", MAX_FILE_BYTES + 1);
        const result = await importFile(file, "layer", ROOMY, {});
        expect(result).toMatchObject({ ok: false, reason: { key: "studio.import.tooLarge" } });
        expect(read).not.toHaveBeenCalled();
    });

    it("refuses a file the profile has no room for", async () => {
        const { file, read } = dropped("a.geojson", JSON.stringify(COLLECTION));
        const result = await importFile(file, "layer", { remainingBytes: 10 }, {});
        expect(result).toMatchObject({ ok: false, reason: { key: "studio.import.profileFull" } });
        expect(read).not.toHaveBeenCalled();
    });

    it("measures a converted file again: the GeoJSON can outgrow the file dropped", async () => {
        const convert = () => Promise.resolve({ data: COLLECTION, warnings: [] });
        const { file } = dropped("a.csv", "x");
        const result = await importFile(file, "layer", { remainingBytes: 20 }, { convert });
        expect(result).toMatchObject({ ok: false, reason: { key: "studio.import.profileFull" } });
    });
});

describe("importFile — the icon sprite", () => {
    const deps: ImportDeps = {
        sanitizeSvg: (text) => text.replace(/<script[^>]*>.*<\/script>/, ""),
    };

    it("keeps the sprite as the sanitizer gives it back, and says when it changed", async () => {
        const { file } = dropped("Icons.svg", "<svg><script>x()</script><symbol id='a'/></svg>");
        const result = await importFile(file, "icons", ROOMY, deps);
        expect(result).toMatchObject({ ok: true, kind: "svg", fileName: "icons.svg" });
        expect(result.ok && new TextDecoder().decode(result.bytes)).toBe(
            "<svg><symbol id='a'/></svg>"
        );
        expect(result.ok && result.notices.map((n) => n.key)).toEqual(["studio.import.svgCleaned"]);
    });

    it.each([
        ["no sanitizer to vouch for it", {}],
        ["a sanitizer that rejects it", { sanitizeSvg: () => null }],
    ])("writes nothing with %s", async (_name, sanitize: ImportDeps) => {
        const { file } = dropped("a.svg", "<svg/>");
        expect(await importFile(file, "icons", ROOMY, sanitize)).toMatchObject({
            ok: false,
            reason: { key: "studio.import.badSvg" },
        });
    });

    const latin = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));
    const utf16 = (text: string) =>
        Uint8Array.from([0xff, 0xfe, ...[...text].flatMap((c) => [c.charCodeAt(0), 0])]);
    it.each([
        ["bytes that are not UTF-8", latin("<svg><title>\xe9</title></svg>"), "svgNotUtf8"],
        ["UTF-16", utf16("<svg/>"), "svgNotUtf8"],
        [
            "another declared encoding",
            latin('<?xml version="1.0" encoding="ISO-2022-JP"?><svg/>'),
            "svgNotUtf8",
        ],
        ["an escape character", latin("<svg><title>\x1b$B</title></svg>"), "badSvg"],
        ["a null character", latin("<svg>\0</svg>"), "badSvg"],
    ])("🔴 refuses %s before the sanitizer judges it", async (_name, bytes, key) => {
        const sanitizeSvg = vi.fn((text: string) => text);
        const { file } = dropped("a.svg", bytes);
        expect(await importFile(file, "icons", ROOMY, { sanitizeSvg })).toMatchObject({
            ok: false,
            reason: { key: `studio.import.${key}` },
        });
        expect(sanitizeSvg).not.toHaveBeenCalled();
    });

    it.each(['encoding="UTF-8"', "encoding='us-ascii'", ""])(
        "takes a sprite that declares `%s`",
        async (encoding) => {
            const { file } = dropped("a.svg", `<?xml version="1.0" ${encoding}?><svg/>`);
            expect(await importFile(file, "icons", ROOMY, deps)).toMatchObject({ ok: true });
        }
    );

    it("takes nothing but SVG as the sprite", async () => {
        const { file, read } = dropped("a.png", "x");
        expect(await importFile(file, "icons", ROOMY, deps)).toMatchObject({
            ok: false,
            reason: { key: "studio.import.refused.notSvg" },
        });
        expect(read).not.toHaveBeenCalled();
    });
});

describe("summarize — the inspector", () => {
    it("counts, bounds, types each attribute and lists its first distinct values", () => {
        const summary = summarize({
            type: "FeatureCollection",
            features: [
                POINT,
                {
                    type: "Feature",
                    geometry: {
                        type: "LineString",
                        coordinates: [
                            [0, 40],
                            [3, 50],
                        ],
                    },
                    properties: { kind: "b", n: 1 },
                },
                { type: "Feature", geometry: null, properties: { kind: "a", n: "x" } },
            ],
        });
        expect(summary).toEqual({
            count: 3,
            bbox: [0, 40, 3, 50],
            geometryTypes: { Point: 1, LineString: 1, null: 1 },
            fields: [
                {
                    name: "kind",
                    type: "string",
                    present: 3,
                    values: ["a", "b"],
                    distinct: 2,
                    distinctCapped: false,
                },
                {
                    name: "n",
                    type: "mixed",
                    present: 2,
                    values: [1, "x"],
                    distinct: 2,
                    distinctCapped: false,
                },
            ],
            fieldsOmitted: 0,
        });
    });

    it("bounds what it keeps of a free-text attribute", () => {
        const features = Array.from({ length: 1200 }, (_, i) => ({
            type: "Feature",
            geometry: null,
            properties: { id: `f${String(i)}` },
        }));
        const [field] = summarize({ type: "FeatureCollection", features }).fields as Array<{
            values: unknown[];
            distinct: number;
            distinctCapped: boolean;
        }>;
        expect(field?.values).toHaveLength(50);
        expect(field?.distinct).toBe(1000);
        expect(field?.distinctCapped).toBe(true);
    });
});

/** A FlatGeobuf made of a header alone, with the two numbers a reader sizes its index from. */
function fgbHeader(featuresCount: bigint, indexNodeSize: number): Uint8Array {
    const header = new Uint8Array(44);
    const view = new DataView(header.buffer);
    view.setUint32(0, 28, true); // root table
    view.setUint16(4, 24, true); // size of the field table (10 fields)
    view.setUint16(6, 16, true); // size of the table
    view.setUint16(8 + 2 * 8, 4, true); // features_count, 4 bytes into the table
    view.setUint16(8 + 2 * 9, 12, true); // index_node_size, 12 bytes into the table
    view.setInt32(28, 24, true); // back to the field table
    view.setBigUint64(32, featuresCount, true);
    view.setUint16(40, indexNodeSize, true);
    const file = new Uint8Array(12 + header.length);
    file.set([0x66, 0x67, 0x62, 0x03, 0x66, 0x67, 0x62, 0x00]);
    new DataView(file.buffer).setUint32(8, header.length, true);
    file.set(header, 12);
    return file;
}
