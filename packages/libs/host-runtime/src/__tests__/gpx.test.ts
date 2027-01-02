/*!
 * @geoleaf/host-runtime — GPX writer tests
 * © 2026 Mattieu Pottier — MIT License
 *
 * The bytes of a whole file are frozen by the table plugin, whose export came first. Here: what
 * the writer learnt for the tracks, and what it refuses to write.
 */
import { describe, expect, it } from "vitest";

import { escapeXml, writeGpx, writtenPosition, writtenPositions } from "../gpx.js";

const LINE = {
    type: "LineString",
    coordinates: [
        [6, 45, 900],
        [6.1, 45.1],
    ],
};

describe("writeGpx", () => {
    it("writes the credits once, in the document's description, and none without any", () => {
        const credited = writeGpx([{ name: "Loop", geometry: LINE }], "Loop", ["© A & B", "© C"]);
        expect(credited).toContain(
            "<metadata><name>Loop</name><desc>© A &amp; B — © C</desc></metadata>"
        );
        expect(writeGpx([{ name: "Loop", geometry: LINE }], "Loop")).toContain(
            "<metadata><name>Loop</name></metadata>"
        );
    });

    it("writes an altitude where there is one, and says nothing where there is none", () => {
        const gpx = writeGpx([{ name: "Loop", geometry: LINE }], "Loop");
        expect(gpx).toContain('<trkpt lat="45" lon="6"><ele>900</ele></trkpt>');
        expect(gpx).toContain('<trkpt lat="45.1" lon="6.1"></trkpt>');
    });

    it("writes one segment per piece of a line, without joining them", () => {
        const geometry = {
            type: "MultiLineString",
            coordinates: [LINE.coordinates, LINE.coordinates],
        };
        const gpx = writeGpx([{ name: "Loop", geometry }], "Loop");
        expect(gpx.match(/<trk>/g)).toHaveLength(1);
        expect(gpx.match(/<trkseg>/g)).toHaveLength(2);
    });

    it("escapes the name and the description, and keeps the order given", () => {
        const gpx = writeGpx(
            [
                {
                    name: "<Start>",
                    description: 'a "b" & c',
                    geometry: { type: "Point", coordinates: [6, 45] },
                },
                { name: "Loop", geometry: LINE },
            ],
            "Loop"
        );
        expect(gpx).toContain("<name>&lt;Start&gt;</name>");
        expect(gpx).toContain("<desc>a &quot;b&quot; &amp; c</desc>");
        expect(gpx.indexOf("<wpt")).toBeLessThan(gpx.indexOf("<trk>"));
    });
});

describe("escapeXml", () => {
    it("drops the control characters no XML document may hold, and keeps line breaks", () => {
        const broken = `a${String.fromCharCode(0)}b${String.fromCharCode(31)}c\n\td`;
        expect(escapeXml(broken)).toBe("abc\n\td");
    });

    it("drops what the format forbids above the control characters, and keeps a whole pair", () => {
        const broken = [0xfffe, 0xffff, 0xd83c, 0xdf33].map((c) => String.fromCharCode(c));
        expect(escapeXml(`a${broken[0]}b${broken[1]}c${broken[2]}d${broken[3]}e`)).toBe("abcde");
        expect(escapeXml("\u{1F333} é")).toBe("\u{1F333} é");
    });
});

describe("writtenPosition", () => {
    it("refuses what is not a pair of numbers, markup included", () => {
        expect(writtenPosition(['6"><x', 45])).toBeNull();
        expect(writtenPosition([6])).toBeNull();
        expect(writtenPosition([Number.NaN, 45])).toBeNull();
        expect(writtenPosition(["", 45])).toBeNull();
        expect(writtenPosition(null)).toBeNull();
    });

    it("keeps a position whose altitude is not a number, without it", () => {
        expect(writtenPosition([6, 45, "high"])).toEqual({ lon: 6, lat: 45 });
        expect(writtenPositions([[6, 45, 0], "x", [7, 46]])).toEqual([
            { lon: 6, lat: 45, alt: 0 },
            { lon: 7, lat: 46 },
        ]);
    });
});
