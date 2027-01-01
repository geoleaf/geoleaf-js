/**
 * @geoleaf-plugins/table — the GPX file, byte for byte
 *
 * The writer is shared with other plugins: whatever it learns for them, the file the table writes
 * does not move. Every branch of the writer is in the fixture.
 */
import { describe, expect, it } from "vitest";
import { buildGPX } from "../export.js";

const FEATURES = [
    {
        properties: { nom: 'Col "haut" & bas' },
        geometry: { type: "Point", coordinates: [6.1, 45.2, 1200] },
    },
    { properties: {}, geometry: { type: "Point", coordinates: ["x", 45.2] } },
    {
        properties: { n: 1 },
        geometry: {
            type: "LineString",
            coordinates: [
                [6, 45, 100],
                [6.1, 45.1],
                ["bad", 1],
                [6.2, 45.2, "12"],
            ],
        },
    },
    {
        properties: null,
        geometry: {
            type: "MultiLineString",
            coordinates: [
                [
                    [6, 45],
                    [6.1, 45.1],
                ],
                [
                    [7, 46, 5],
                    [7.1, 46.1],
                ],
            ],
        },
    },
    {
        properties: { s: "<b>" },
        geometry: {
            type: "Polygon",
            coordinates: [
                [
                    [0, 0],
                    [1, 0],
                    [1, 1],
                    [0, 0],
                ],
            ],
        },
    },
    {
        properties: {},
        geometry: {
            type: "MultiPolygon",
            coordinates: [
                [
                    [
                        [2, 2],
                        [3, 2],
                        [3, 3],
                        [2, 2],
                    ],
                ],
            ],
        },
    },
    { properties: {}, geometry: null },
];
const IDS = ["Col", "Vide", "Trace & co", "Morceaux", "Zone", "Zones", "Rien"];

describe("buildGPX — the file of the table", () => {
    it("is the same, byte for byte", () => {
        expect(buildGPX(FEATURES as never, "couche <1>", IDS)).toMatchInlineSnapshot(`
          "<?xml version="1.0" encoding="UTF-8"?>
          <gpx version="1.1" creator="GeoLeaf" xmlns="http://www.topografix.com/GPX/1/1">
            <metadata><name>couche &lt;1&gt;</name></metadata>
            <wpt lat="45.2" lon="6.1">
              <name>Col</name>
              <desc>{&quot;nom&quot;:&quot;Col \\&quot;haut\\&quot; &amp; bas&quot;}</desc>
            </wpt>
            <trk>
              <name>Trace &amp; co</name>
              <desc>{&quot;n&quot;:1}</desc>
              <trkseg>
                <trkpt lat="45" lon="6"><ele>100</ele></trkpt>
                <trkpt lat="45.1" lon="6.1"></trkpt>
                <trkpt lat="45.2" lon="6.2"><ele>12</ele></trkpt>
              </trkseg>
            </trk>
            <trk>
              <name>Morceaux</name>
              <desc>{}</desc>
              <trkseg>
                <trkpt lat="45" lon="6"></trkpt>
                <trkpt lat="45.1" lon="6.1"></trkpt>
              </trkseg>
              <trkseg>
                <trkpt lat="46" lon="7"><ele>5</ele></trkpt>
                <trkpt lat="46.1" lon="7.1"></trkpt>
              </trkseg>
            </trk>
            <rte>
              <name>Zone</name>
              <desc>{&quot;s&quot;:&quot;&lt;b&gt;&quot;}</desc>
              <rtept lat="0" lon="0"></rtept>
              <rtept lat="0" lon="1"></rtept>
              <rtept lat="1" lon="1"></rtept>
              <rtept lat="0" lon="0"></rtept>
            </rte>
            <rte>
              <name>Zones</name>
              <desc>{}</desc>
              <rtept lat="2" lon="2"></rtept>
              <rtept lat="2" lon="3"></rtept>
              <rtept lat="3" lon="3"></rtept>
              <rtept lat="2" lon="2"></rtept>
            </rte>
          </gpx>"
        `);
    });

    it("keeps its default name, with no layer and no feature", () => {
        expect(buildGPX([], undefined, [])).toMatchInlineSnapshot(`
          "<?xml version="1.0" encoding="UTF-8"?>
          <gpx version="1.1" creator="GeoLeaf" xmlns="http://www.topografix.com/GPX/1/1">
            <metadata><name>GeoLeaf Export</name></metadata>

          </gpx>"
        `);
    });
});
