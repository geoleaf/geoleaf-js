/**
 * Witness — an exported file carries the table's data, never an instruction of its own.
 *
 * ## What this file pins
 *
 * - **CSV.** A spreadsheet runs a cell that starts with `=`, `+`, `-` or `@` as a formula. Such
 *   a cell is written behind an apostrophe — unless it is a number: `-5` must stay `-5`.
 * - **KML.** `]]>` in an attribute closed the CDATA section and let the attribute write markup.
 * - **KML and GPX.** A coordinate was written as it came: one that is not a number could write
 *   an element or an attribute.
 *
 * ⚠️ The documents are judged as TEXT: the test DOM refuses a CDATA section containing `<`.
 */
import Papa from "papaparse";
import { describe, it, expect } from "vitest";
import { buildCSV, buildGPX, buildKML } from "../export.js";
import { buildExcelBuffer } from "../lazy/export-excel.js";

/** A feature whose geometry is hostile on purpose: the public type would refuse it. */
function feature(properties: Record<string, unknown>, geometry?: unknown) {
    return { properties, geometry };
}

/** The data rows of a CSV, BOM and header removed. */
function rows(csv: string): string[] {
    return csv
        .replace(/^\uFEFF/, "")
        .split("\r\n")
        .slice(1);
}

describe("buildCSV — a cell is never a formula", () => {
    it.each(["=1+1", "-", "-1.2.3", "+cmd|' /C calc'!A0", "-2+3", "@SUM(A1:A2)", "\tX", "\rX"])(
        "writes %j behind an apostrophe",
        (value) => {
            const [row] = rows(buildCSV([feature({ a: value })]));
            expect(row?.replace(/^"/, "").startsWith("'")).toBe(true);
        }
    );

    it.each([-5, "-5", "+3.2", "-0,75", "-1.5e-3", "+33"])(
        "leaves the number %j intact",
        (value) => {
            const [row] = rows(buildCSV([feature({ a: value })], { csvSeparator: ";" }));
            expect(row).toBe(String(value));
        }
    );

    it("neutralises a column name too, and still quotes what needs quoting", () => {
        const csv = buildCSV([feature({ "=HYPERLINK(1)": '=A1,"x"' })]);
        const [header, row] = csv.replace(/^\uFEFF/, "").split("\r\n");
        expect(header).toBe("'=HYPERLINK(1)");
        expect(row).toBe(`"'=A1,""x"""`);
    });

    it("leaves ordinary text and a negative-looking label that is not at the start alone", () => {
        const [row] = rows(buildCSV([feature({ a: "Ligne 4 - nord", b: "a=b" })]));
        expect(row).toBe("Ligne 4 - nord,a=b");
    });
});

describe("buildCSV — a number is judged whole, its decimal comma included", () => {
    it.each([
        '-1,5+HYPERLINK("https://evil.test";"x")',
        "-1,5+cmd|' /C calc'!A0",
        "-1,5*2",
        "+1,2-3",
        "-1,5;-2,5",
    ])("writes %j behind an apostrophe", (value) => {
        const csv = buildCSV([feature({ a: value })]).replace(/^\uFEFF/, "");
        expect(Papa.parse<string[]>(csv, { delimiter: "," }).data[1]).toEqual([`'${value}`]);
    });

    it.each(["x;-1,5+cmd|' /C calc'!A0", "x\n-1,5*2", "x\t+1,2-3"])(
        "inside a cell too: %j",
        (value) => {
            const [row] = rows(buildCSV([feature({ a: value })], { csvSeparator: ";" }));
            expect(row).toMatch(/x[;\n\t]'[+-]/);
        }
    );

    it.each(["+33612345678", "-12,5e3", "-,5", "claire@example.org"])(
        "leaves %j intact",
        (value) => {
            const [row] = rows(buildCSV([feature({ a: value })], { csvSeparator: ";" }));
            expect(row).toBe(value);
        }
    );
});

describe("buildCSV — whatever separator the file is read with", () => {
    const RUNNABLE = /^[=+@-]/;
    const CELLS = [
        "a;=1+1",
        "a,=1+1",
        "a\t@SUM(A1)",
        "a|+cmd",
        "a\n-2+cmd|' /C calc'!A0",
        'a;"=1+1;b',
        "a;;=1+1",
    ];

    it.each([",", ";"] as const)("no cell is a formula — written with %s", (csvSeparator) => {
        const properties = Object.fromEntries(CELLS.map((cell, i) => [`c${i}`, cell]));
        const csv = buildCSV([feature(properties)], { csvSeparator }).replace(/^\uFEFF/, "");
        for (const delimiter of [",", ";", "\t", "|"]) {
            const { data } = Papa.parse<string[]>(csv, { delimiter });
            const runnable = data.flat().filter((cell) => RUNNABLE.test(cell.replace(/^"+/, "")));
            expect(runnable, JSON.stringify(delimiter)).toEqual([]);
        }
    });

    it.each([
        "a; -b",
        "x, y - z",
        "1,-5",
        "1;-2,5",
        "a|b",
        "a@b.c; d@e.f",
        "[[1,-5.2],[-3,4]]",
        "x|-y",
        "Nord,-Sud",
        "À voir :\n- l'église, le port\n- 3 musées",
    ])("leaves %j as it is", (value) => {
        const csv = buildCSV([feature({ a: value, z: 1 })]).replace(/^\uFEFF/, "");
        expect(Papa.parse<string[]>(csv, { delimiter: "," }).data[1]).toEqual([value, "1"]);
    });

    it.each(["- A1+B2", "- cmd|x", "- SUM(A1)", "- a@b", "- a=b", "-y*2", "-y(1)", "+y", "- a!b"])(
        "takes a dash for a list mark only before plain words: %j",
        (part) => {
            const csv = buildCSV([feature({ a: `x\n${part}` })]).replace(/^\uFEFF/, "");
            expect(Papa.parse<string[]>(csv, { delimiter: "," }).data[1]).toEqual([`x\n'${part}`]);
        }
    );

    it("is written in the time its length takes", () => {
        const start = performance.now();
        buildCSV([feature({ a: "-" + "1".repeat(200_000) + "x", b: ";".repeat(200_000) })]);
        buildCSV([
            feature({ a: ";-" + "1".repeat(200_000) + "x", b: "\n- " + "a ".repeat(100_000) }),
        ]);
        buildCSV([feature({ a: ",-1;".repeat(50_000), b: "\n- a,".repeat(50_000) })]);
        buildCSV([feature({ a: '"'.repeat(200_000), b: "-1" + " ".repeat(200_000) + "x" })]);
        expect(performance.now() - start).toBeLessThan(1000);
    });
});

describe("an XML document — no character the format forbids", () => {
    // Built from codes: the characters themselves have no place in a source file.
    const forbidden = [0x00, 0x01, 0x1f, 0xfffe, 0xffff, 0xd800, 0xdc00]
        .map((code) => String.fromCharCode(code))
        .join("x");
    const kept = `é\t\u{1F333}`;
    const isForbidden = /[^\t\n\r\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u;

    it("KML: its description drops them, and keeps the text around", () => {
        const kml = buildKML([feature({ [`k${forbidden}`]: kept + forbidden })], "layer", ["1"]);
        expect(isForbidden.test(kml)).toBe(false);
        expect(kml).toContain(kept);
    });
});

describe("buildKML — nothing leaves its place", () => {
    it("an attribute cannot close the description's CDATA section", () => {
        const kml = buildKML(
            [feature({ note: "x]]><NetworkLink><href>https://evil.test</href></NetworkLink>" })],
            "layer",
            ["1"]
        );
        const opened = kml.split("<![CDATA[").length - 1;
        const closed = kml.split("]]>").length - 1;
        expect(opened).toBe(closed);
        // Outside every CDATA section, the hostile element never appears.
        expect(kml.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "")).not.toContain("<NetworkLink>");
    });

    it("an attribute NAME cannot close it either", () => {
        const kml = buildKML([feature({ "k]]><Folder>": "v" })], "layer", ["1"]);
        expect(kml.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "")).not.toContain("<Folder>");
    });

    it("a coordinate that is not a number writes no element", () => {
        const hostile = "0</coordinates></Point><NetworkLink/>";
        const kml = buildKML(
            [
                feature({}, { type: "Point", coordinates: [hostile, 45] }),
                feature(
                    {},
                    {
                        type: "LineString",
                        coordinates: [
                            [1, 2],
                            [hostile, 3],
                            [4, 5, hostile],
                        ],
                    }
                ),
                feature(
                    {},
                    {
                        type: "Polygon",
                        coordinates: [
                            [
                                [0, 0],
                                [1, hostile],
                                [1, 1],
                            ],
                        ],
                    }
                ),
            ],
            "layer",
            ["1", "2", "3"]
        );
        expect(kml).not.toContain("NetworkLink");
        expect(kml).toContain("<LineString><coordinates>1,2 4,5</coordinates></LineString>");
        expect(kml).toContain("<coordinates>0,0 1,1</coordinates>");
    });

    it("keeps honest coordinates, altitude and numeric strings included", () => {
        const kml = buildKML(
            [feature({}, { type: "Point", coordinates: ["2.5", 48.1, 120] })],
            "layer",
            ["1"]
        );
        expect(kml).toContain("<Point><coordinates>2.5,48.1,120</coordinates></Point>");
    });
});

describe("buildGPX — a coordinate cannot write an attribute", () => {
    it("drops a waypoint whose position is not a pair of numbers", () => {
        const gpx = buildGPX(
            [feature({}, { type: "Point", coordinates: ['1" onload="x', 45] })],
            "layer",
            ["1"]
        );
        expect(gpx).not.toContain("onload");
        expect(gpx).not.toContain("<wpt");
    });

    it("drops the hostile points of a track and of a route, and a hostile elevation", () => {
        const hostile = '0"><extensions><x/></extensions><trkpt lat="0';
        const gpx = buildGPX(
            [
                feature(
                    {},
                    {
                        type: "LineString",
                        coordinates: [
                            [1, 2],
                            [hostile, 3],
                            [4, 5, "9</ele><x/>"],
                        ],
                    }
                ),
                feature(
                    {},
                    {
                        type: "Polygon",
                        coordinates: [
                            [
                                [0, 0],
                                [1, hostile],
                                [1, 1],
                            ],
                        ],
                    }
                ),
            ],
            "layer",
            ["1", "2"]
        );
        expect(gpx).not.toContain("extensions");
        expect(gpx).not.toContain("<x/>");
        expect(gpx.split("<trkpt").length - 1).toBe(2);
        expect(gpx.split("<rtept").length - 1).toBe(2);
        expect(gpx).not.toContain("<ele>");
    });

    it("keeps honest positions and their elevation", () => {
        const gpx = buildGPX([feature({}, { type: "Point", coordinates: [2.5, 48.1] })], "l", [
            "1",
        ]);
        expect(gpx).toContain('<wpt lat="48.1" lon="2.5">');
        const track = buildGPX(
            [feature({}, { type: "LineString", coordinates: [[1, 2, 30]] })],
            "l",
            ["1"]
        );
        expect(track).toContain('<trkpt lat="2" lon="1"><ele>30</ele></trkpt>');
    });
});

describe("buildExcelBuffer — a cell is a string, never a formula", () => {
    it("writes a formula-looking value as an inline string", () => {
        const bytes = buildExcelBuffer([feature({ a: "=1+1" })]);
        const text = new TextDecoder("latin1").decode(bytes);
        // Stored (uncompressed) or not, the workbook never declares a formula cell.
        expect(text).not.toContain("<f>");
    });
});
