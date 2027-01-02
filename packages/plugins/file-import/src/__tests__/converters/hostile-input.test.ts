/**
 * Hostile but well-formed files: each one is small, valid for its format, and built to make a
 * converter spend far more time or memory than its size suggests. No library is mocked here —
 * the real parsers run on the real text.
 */
import { describe, it, expect } from "vitest";
import type { Feature, LineString } from "geojson";
import { gpxConverter } from "../../converters/gpx-converter.js";
import { topojsonConverter, MAX_TOPOJSON_VERTICES } from "../../converters/topojson-converter.js";
import { csvConverter } from "../../converters/csv-converter.js";
import { kmlConverter } from "../../converters/kml-converter.js";
import { MAX_WARNINGS, type ConvertResult } from "../../converters/i-converter.js";

function gpxWrap(inner: string): string {
    return `<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1">${inner}</gpx>`;
}

function lineOf(feature: Feature | undefined): LineString {
    return feature?.geometry as LineString;
}

describe("hostile input — GPX", () => {
    it("reads each point of nested <trk> elements once", () => {
        const depth = 150;
        const open = '<trk><trkseg><trkpt lat="1" lon="2"/><trkpt lat="1.1" lon="2.1"/></trkseg>';
        const gpx = gpxWrap(open.repeat(depth) + "</trk>".repeat(depth));

        const result = gpxConverter.convert(gpx) as ReturnType<typeof gpxConverter.convert> & {
            data: { features: Feature[] };
        };

        // Only the outermost track is a child of the root, and only its own segment is its child.
        expect(result.data.features).toHaveLength(1);
        expect(lineOf(result.data.features[0]).coordinates).toHaveLength(2);
    });

    it("does not read the points of a nested segment as its own", () => {
        const gpx = gpxWrap(
            '<trk><trkseg><trkpt lat="1" lon="2"/>' +
                '<trkseg><trkpt lat="3" lon="4"/><trkpt lat="5" lon="6"/></trkseg>' +
                "</trkseg></trk>"
        );
        const result = gpxConverter.convert(gpx) as { data: { features: Feature[] } };
        expect(result.data.features).toHaveLength(1);
        expect(lineOf(result.data.features[0]).coordinates).toEqual([[2, 1]]);
    });

    it("converts a track of more than 125 000 points carrying a speed", () => {
        const count = 130_000;
        const points: string[] = [];
        for (let i = 0; i < count; i++) {
            points.push(
                `<trkpt lat="45" lon="${(i / count).toFixed(6)}"><extensions><speed>${i % 40}</speed><hr>${100 + (i % 80)}</hr></extensions></trkpt>`
            );
        }
        const gpx = gpxWrap(`<trk><name>Long</name><trkseg>${points.join("")}</trkseg></trk>`);

        const result = gpxConverter.convert(gpx) as { data: { features: Feature[] } };

        expect(result.data.features).toHaveLength(1);
        const props = result.data.features[0]?.properties ?? {};
        expect(props.pointCount).toBe(count);
        expect(props.maxSpeed).toBe(39);
        expect(props.maxHeartRate).toBe(179);
    }, 120_000);

    it("skips a waypoint whose coordinates are out of range", () => {
        const gpx = gpxWrap(
            '<wpt lat="999" lon="2"/><wpt lat="48" lon="181"/><wpt lat="48" lon="2"/>'
        );
        const result = gpxConverter.convert(gpx) as {
            data: { features: Feature[] };
            warnings: string[];
        };
        expect(result.data.features).toHaveLength(1);
        expect(result.warnings.filter((w) => w.includes("invalid coordinates"))).toHaveLength(2);
    });
});

describe("hostile input — TopoJSON", () => {
    it("refuses a topology that cites one long arc thousands of times", () => {
        const arc: number[][] = [];
        for (let i = 0; i < 2_000; i++) arc.push([i, i]);
        const citations = new Array<number>(5_000).fill(0);
        const topology = {
            type: "Topology",
            arcs: [arc],
            objects: {
                bomb: {
                    type: "GeometryCollection",
                    geometries: [{ type: "MultiLineString", arcs: [citations] }],
                },
            },
        };
        expect(2_000 * 5_000).toBeGreaterThan(MAX_TOPOJSON_VERTICES);

        const started = performance.now();
        const result = topojsonConverter.convert(JSON.stringify(topology)) as {
            data: { features: Feature[] };
            warnings: string[];
        };

        expect(result.data.features).toHaveLength(0);
        expect(result.warnings.join(" ")).toMatch(/too many vertices/i);
        expect(performance.now() - started).toBeLessThan(2_000);
    });

    it("still converts a topology under the ceiling", () => {
        const topology = {
            type: "Topology",
            arcs: [
                [
                    [0, 0],
                    [1, 1],
                ],
            ],
            objects: { line: { type: "LineString", arcs: [0, -1] } },
        };
        const result = topojsonConverter.convert(JSON.stringify(topology)) as {
            data: { features: Feature[] };
        };
        expect(result.data.features).toHaveLength(1);
    });
});

/** What is said of a refused file; a converted one gives its number of features instead. */
function refusalOf(result: ConvertResult | Promise<ConvertResult>): string | number {
    const { data, issues } = result as ConvertResult;
    return data.features.length || (issues?.[0]?.params["detail"] ?? issues?.[0]?.code ?? "");
}

describe("hostile input — what a TopoJSON geometry cites", () => {
    const SQUARE = [
        [0, 0],
        [1, 1],
    ];
    const convert = (geometry: object, arcs: unknown[] = [SQUARE]) =>
        topojsonConverter.convert(
            JSON.stringify({
                type: "Topology",
                transform: { scale: [1, 1], translate: [0, 0] },
                arcs,
                objects: { one: geometry },
            })
        );

    it("converts arcs cited by whole numbers", () => {
        expect(refusalOf(convert({ type: "LineString", arcs: [0, -1] }))).toBe(1);
        expect(refusalOf(convert({ type: "Point", coordinates: [1, 2, 3] }))).toBe(1);
        expect(refusalOf(convert({ type: null }))).toBe(1);
    });

    it.each([
        ["a text", ["0"]],
        ["a list read as a text", "0000"],
        ["a fraction", [0.5]],
        ["nothing", [null]],
        ["an object that says its length", { length: 1, 0: 0 }],
    ])("refuses an arc cited by %s", (_what, arcs) => {
        expect(refusalOf(convert({ type: "LineString", arcs }))).toMatch(/arc/);
    });

    it("refuses an arc, or a position, that is not a list", () => {
        const line = { type: "LineString", arcs: [0] };
        expect(refusalOf(convert(line, ["a".repeat(10)]))).toMatch(/not a list/);
        expect(refusalOf(convert(line, [[{ length: 10 }, [0, 0]]]))).toMatch(/not a list/);
        const point = { type: "Point", coordinates: { length: 10 } };
        expect(refusalOf(convert(point))).toMatch(/not a list/);
    });

    it("counts a position by the numbers it carries", () => {
        const wide = Array<number>(4_000).fill(0);
        const arcs = Array<number>(3_000).fill(0);
        expect(refusalOf(convert({ type: "LineString", arcs }, [[wide, wide]]))).toBe(
            "topojsonTooLarge"
        );
    });
});

describe("hostile input — the size of a CSV", () => {
    it("refuses more columns than a file has", () => {
        const wide = (n: number) => `lat,lng${",c".repeat(n - 2)}\n4,-52`;
        expect(refusalOf(csvConverter.convert(wide(2_000)))).toBe(1);
        expect(refusalOf(csvConverter.convert(wide(2_001)))).toBe("more than 2000 columns");
    });

    it("refuses more cells than a conversion may read", () => {
        const header = Array.from({ length: 1_998 }, (_, i) => `c${i}`).join(",");
        const csv = (rows: number) => `lat,lng,${header}\n` + "4,-52\n".repeat(rows);
        expect(refusalOf(csvConverter.convert(csv(2_500)))).toBe(2_500);
        expect(refusalOf(csvConverter.convert(csv(2_501)))).toMatch(/more than 5000000 cells/);
    });

    it("reads a row for what it holds, not for what the header announces", () => {
        let reads = 0;
        const original = RegExp.prototype.test;
        const header = Array.from({ length: 1_000 }, (_, i) => `c${i}`).join(",");
        RegExp.prototype.test = function (text: string): boolean {
            reads++;
            return original.call(this, text);
        };
        try {
            csvConverter.convert(`lat,lng,${header}\n` + "4,-52,7\n".repeat(500));
        } finally {
            RegExp.prototype.test = original;
        }
        // A handful of patterns per row: one per column would be 500 000.
        expect(reads).toBeLessThan(10_000);
    });
});

describe("hostile input — nested KML elements", () => {
    const POINT = "<Point><coordinates>1,2</coordinates></Point>";
    const kml = (inner: string) => `<kml><Document>${inner}</Document></kml>`;
    const nest = (tag: string, n: number, inner: string) =>
        `<${tag}>`.repeat(n) + inner + `</${tag}>`.repeat(n);

    it("refuses a placemark held by another", () => {
        const flat = `<Placemark>${POINT}</Placemark>`;
        expect(refusalOf(kmlConverter.convert(kml(flat + flat)))).toBe(2);
        expect(refusalOf(kmlConverter.convert(kml(nest("Placemark", 2, POINT))))).toBe(
            "nested Placemark"
        );
        const wrapped = `<Placemark><MultiGeometry>${flat}</MultiGeometry></Placemark>`;
        expect(refusalOf(kmlConverter.convert(kml(wrapped)))).toBe("nested Placemark");
    });

    it("refuses elements nested past any real file, never folders", () => {
        const placemark = (n: number) =>
            `<Placemark>${nest("MultiGeometry", n, POINT)}</Placemark>`;
        expect(refusalOf(kmlConverter.convert(kml(placemark(10))))).toBe(1);
        expect(refusalOf(kmlConverter.convert(kml(placemark(64))))).toMatch(/nested deeper/);
        expect(refusalOf(kmlConverter.convert(kml(nest("Style", 65, ""))))).toMatch(
            /nested deeper/
        );
        expect(refusalOf(kmlConverter.convert(kml(nest("Folder", 100, placemark(1)))))).toBe(1);
    });
});

describe("hostile input — warnings", () => {
    it("keeps a bounded number of warnings for a CSV of invalid rows", () => {
        const rows = ["lat,lng,name"];
        for (let i = 0; i < 5_000; i++) rows.push(`x,y,row${i}`);

        const result = csvConverter.convert(rows.join("\n")) as { warnings: string[] };

        expect(result.warnings).toHaveLength(MAX_WARNINGS + 1);
        expect(result.warnings.at(-1)).toMatch(/and 4900 more/);
    });

    it("skips a CSV row whose coordinates are out of range", () => {
        const result = csvConverter.convert("lat,lng\n999,2\n48,2") as {
            data: { features: Feature[] };
            warnings: string[];
        };
        expect(result.data.features).toHaveLength(1);
        expect(result.warnings.some((w) => w.includes("Row 1"))).toBe(true);
    });
});
