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
import { MAX_WARNINGS } from "../../converters/i-converter.js";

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
