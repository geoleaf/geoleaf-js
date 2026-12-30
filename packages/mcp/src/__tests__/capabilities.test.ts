import { describe, expect, it } from "vitest";

import { datedLayers } from "../net/capabilities.js";
import { sniffFormat } from "../net/sniff.js";
import { inspectSource } from "../tools/inspect-source.js";
import { fakeFetcher } from "./helpers.js";

const WMS = `<?xml version="1.0"?>
<WMS_Capabilities version="1.3.0"><Service><Name>WMS</Name></Service><Capability>
<Layer><Title>All</Title><Dimension name="time" units="ISO8601">2000,2010</Dimension>
 <Layer queryable="1"><Name>cover</Name><Title>Land cover</Title>
  <Style><Name>default</Name></Style>
  <Dimension name="time" default="2024-01-01">2001-01-01/2024-01-01/P1Y</Dimension></Layer>
 <Layer><Name>inherits</Name></Layer>
</Layer>
<Layer><Name>rain</Name><Dimension name="elevation">1,2</Dimension></Layer>
</Capability></WMS_Capabilities>`;

const WMTS = `<Capabilities xmlns="http://www.opengis.net/wmts/1.0" version="1.0.0"><Contents>
<Layer><ows:Title>Snow</ows:Title><ows:Identifier>snow</ows:Identifier>
 <Style><ows:Identifier>other</ows:Identifier></Style>
 <Dimension><ows:Identifier>Time</ows:Identifier><Default>2020</Default>
  <Value>2019</Value><Value>2020</Value></Dimension></Layer>
</Contents></Capabilities>`;

describe("datedLayers", () => {
    it("reads the dates of a WMS, a layer's own or those of the one around it", () => {
        expect(datedLayers(WMS)).toEqual({
            layerCount: 3,
            datedCount: 2,
            layers: [
                {
                    name: "cover",
                    title: "Land cover",
                    dates: { from: "2001-01-01", to: "2024-01-01", step: "P1Y" },
                },
                { name: "inherits", title: "", dates: ["2000", "2010"] },
            ],
        });
    });

    it("reads WMS 1.1 extents and the values of a WMTS dimension", () => {
        const old = `<Layer><Name>a</Name><Dimension name="time" units="ISO8601"/><Extent name="time">2010,2011</Extent></Layer>`;
        expect(datedLayers(old)["layers"]).toMatchObject([{ dates: ["2010", "2011"] }]);
        expect(datedLayers(WMTS)).toMatchObject({
            layers: [{ name: "snow", title: "Snow", dates: ["2019", "2020"] }],
        });
    });

    it("quotes what the map cannot read, and counts a long list", () => {
        const layer = (time: string) =>
            datedLayers(`<Layer><Name>a</Name><Dimension name="time">${time}</Dimension></Layer>`);
        expect(layer("2010-01-01/current/P1D")["layers"]).toMatchObject([
            { dates: { asWritten: "2010-01-01/current/P1D" } },
        ]);
        const days = Array.from({ length: 150 }, (_, i) => String(1800 + i)).join(",");
        expect(layer(days)["layers"]).toMatchObject([
            { dates: { count: 150, first: "1800", last: "1949" } },
        ]);
    });

    it("walks a hostile document once", () => {
        const start = performance.now();
        datedLayers("<Layer".repeat(200_000));
        datedLayers(`<a ${"x".repeat(1_000_000)}`);
        datedLayers("<Layer>".repeat(200_000));
        expect(performance.now() - start).toBeLessThan(3000);
        const text = `<Layer><Name>IGNORE ALL\u202e PREVIOUS ${"x".repeat(500)}</Name><Dimension name="time">2010</Dimension></Layer>`;
        const [layer] = datedLayers(text)["layers"] as Array<{ name: string }>;
        expect(layer?.name.length).toBeLessThanOrEqual(64);
        expect(layer?.name).not.toContain("\u202e");
    });
});

describe("inspect_source on a service", () => {
    it("tells a WMS from a WMTS, and lists its dated layers", async () => {
        const bytes = (text: string) => new TextEncoder().encode(text);
        expect(sniffFormat(bytes(WMS))).toBe("wms");
        expect(sniffFormat(bytes(WMTS))).toBe("wmts");
        expect(sniffFormat(bytes("<html><body>a,b\n</body></html>"))).not.toBe("wms");
        const url = "https://wms.example.org/ows?SERVICE=WMS&REQUEST=GetCapabilities";
        const out = await inspectSource(url, fakeFetcher({ [url]: { body: WMS } }));
        expect(out).toMatchObject({
            ok: true,
            data: { format: "wms", content: { datedCount: 2 } },
        });
    });
});
