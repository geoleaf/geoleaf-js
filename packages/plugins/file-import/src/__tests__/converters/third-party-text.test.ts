/**
 * Text written by a third party inside a KML or GPX file must leave the converters as text,
 * with only web links, and without taking the place of a property the converter computes.
 *
 * The KML description is tested on the function that normalises it, not through an XML parse:
 * the DOM of this test environment refuses a CDATA section holding a `<`.
 */
import { describe, it, expect } from "vitest";
import type { Feature } from "geojson";
import { gpxConverter } from "../../converters/gpx-converter.js";
import type { ConvertResult } from "../../converters/i-converter.js";
import { kmlConverter } from "../../converters/kml-converter.js";
import {
    toPlainText,
    safeWebLink,
    isReservedKey,
    plainTextDeep,
} from "../../converters/third-party-text.js";

function gpxWrap(inner: string): string {
    return `<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1">${inner}</gpx>`;
}

function kmlWrap(inner: string): string {
    return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document>${inner}</Document></kml>`;
}

function featuresOf(result: unknown): Feature[] {
    return (result as { data: { features: Feature[] } }).data.features;
}

describe("toPlainText", () => {
    it("reduces the object form of an HTML description to its text", () => {
        const html = { "@type": "html", value: '<b>Bold</b><img src=x onerror="alert(1)"> text' };
        const text = toPlainText(html);
        expect(text).toBe("Bold text");
    });

    it("reduces a string holding markup to its text", () => {
        expect(toPlainText("<script>alert(1)</script><i>ok</i>")).toBe("ok");
    });

    it("answers an empty string for what is neither text nor the object form", () => {
        expect(toPlainText(undefined)).toBe("");
        expect(toPlainText(null)).toBe("");
        expect(toPlainText({ value: 3 })).toBe("");
        expect(toPlainText(["<b>x</b>"])).toBe("");
    });

    it("turns a number into its text", () => {
        expect(toPlainText(12)).toBe("12");
    });
});

describe("plainTextDeep", () => {
    it("leaves no tag opener, even from markup escaped twice or more", () => {
        expect(toPlainText("&lt;img src=x onerror=alert(1)&gt;A")).toBe("A");
        // Escaped twice, it is still entities after one parse: text to a page, not a tag.
        expect(toPlainText("&amp;lt;img src=x onerror=alert(1)&amp;gt;B")).not.toMatch(/</);
        const deep = "&amp;".repeat(1) + "amp;".repeat(6) + "lt;img onerror=alert(1)&gt;C";
        expect(toPlainText(deep)).not.toMatch(/<[a-z!/?]/i);
        expect(toPlainText("3 < 4 & 5 > 2")).toBe("3 < 4 & 5 > 2");
    });

    it("follows objects and arrays, drops prototype keys, keeps numbers and booleans", () => {
        const raw = JSON.parse(
            '{"a":"<b>x</b>","n":{"__proto__":{"p":1},"t":["<i>y</i>",2,true,null]},' +
                '"d":{"@type":"html","value":"<script>alert(1)</script>z"}}'
        ) as unknown;
        expect(plainTextDeep(raw)).toEqual({ a: "x", n: { t: ["y", 2, true, null] }, d: "z" });
        expect(({} as { p?: number }).p).toBeUndefined();
    });

    it("drops what is nested deeper than it follows", () => {
        let nested: unknown = "<b>bottom</b>";
        for (let i = 0; i < 40; i += 1) nested = { in: nested };
        expect(JSON.stringify(plainTextDeep(nested))).not.toMatch(/bottom/);
    });
});

describe("safeWebLink", () => {
    it("keeps http and https addresses", () => {
        expect(safeWebLink("https://example.org/a?b=1")).toBe("https://example.org/a?b=1");
        expect(safeWebLink("http://example.org")).toBe("http://example.org");
    });

    it("drops every other scheme, and what is not an absolute address", () => {
        expect(safeWebLink("javascript:alert(1)")).toBeNull();
        expect(safeWebLink(" JaVaScRiPt:alert(1)")).toBeNull();
        expect(safeWebLink("data:text/html,<script>1</script>")).toBeNull();
        expect(safeWebLink("vbscript:x")).toBeNull();
        expect(safeWebLink("/relative/path")).toBeNull();
        expect(safeWebLink("")).toBeNull();
    });
});

describe("isReservedKey", () => {
    it("names the keys that reach an object's prototype", () => {
        expect(isReservedKey("__proto__")).toBe(true);
        expect(isReservedKey("constructor")).toBe(true);
        expect(isReservedKey("prototype")).toBe(true);
        expect(isReservedKey("speed")).toBe(false);
    });
});

describe("GPX — third-party text", () => {
    it("reduces <desc> to text", () => {
        const gpx = gpxWrap(
            '<wpt lat="48" lon="2"><name>A</name><desc>&lt;img src=x onerror=alert(1)&gt;Hello &lt;b&gt;you&lt;/b&gt;</desc></wpt>'
        );
        const props = featuresOf(gpxConverter.convert(gpx))[0]?.properties ?? {};
        expect(props.description).toBe("Hello you");
    });

    it("reduces every other text of the file too: names, symbol, comment, link text, extensions", () => {
        // Written as entities, markup survives the XML parse as TEXT: `textContent` hands it back
        // whole, and a host that writes a name into its page would run it.
        const img = "&lt;img src=x onerror=alert(1)&gt;";
        const gpx = gpxWrap(
            `<metadata><name>${img}M</name><author><name>${img}A</name></author></metadata>` +
                `<wpt lat="48.8" lon="2.3"><name>${img}W</name><cmt>${img}C</cmt><src>${img}S</src>` +
                `<sym>${img}Y</sym><type>${img}T</type>` +
                `<link href="https://example.org/"><text>${img}L</text></link>` +
                `<extensions><note>${img}N</note><tag>${img}G</tag></extensions></wpt>` +
                `<trk><name>${img}K</name><trkseg><trkpt lat="1" lon="1"/><trkpt lat="2" lon="2"/></trkseg></trk>` +
                `<rte><name>${img}R</name><rtept lat="1" lon="1"/><rtept lat="2" lon="2"/></rte>`
        );
        const result = gpxConverter.convert(gpx) as ConvertResult;
        const all = JSON.stringify(result.data);
        expect(all).not.toMatch(/<|onerror/);
        const names = result.data.features.map((f) => f.properties?.title as unknown);
        expect(names).toEqual(["W", "K", "R"]);
        expect(result.data.features[0]!.properties).toMatchObject({
            id: "W",
            symbol: "Y",
            note: "N",
            tags: ["G"],
        });
    });

    it("drops a link that is not a web address", () => {
        const gpx = gpxWrap(
            '<wpt lat="48" lon="2"><link href="javascript:alert(1)"><text>bad</text></link>' +
                '<link href="https://example.org/ok"><text>good</text></link></wpt>'
        );
        const props = featuresOf(gpxConverter.convert(gpx))[0]?.properties ?? {};
        expect(props.links).toEqual([{ href: "https://example.org/ok", text: "good" }]);
    });

    it("does not let an extension take the place of a property the converter computes", () => {
        const gpx = gpxWrap(
            '<wpt lat="48" lon="2"><name>Real</name><desc>Real desc</desc>' +
                "<extensions><title>Forged</title><featureType>forged</featureType>" +
                "<description>Forged desc</description><symbol>forged</symbol><color>red</color></extensions></wpt>" +
                '<trk><name>T</name><trkseg><trkpt lat="1" lon="2"/></trkseg>' +
                "<extensions><title>Forged</title><featureType>forged</featureType>" +
                "<pointCount>99</pointCount><segmentIndex>7</segmentIndex><id>forged</id></extensions></trk>" +
                '<rte><name>R</name><rtept lat="1" lon="2"/>' +
                "<extensions><featureType>forged</featureType><id>forged</id><pointCount>99</pointCount></extensions></rte>"
        );
        const [wpt, trk, rte] = featuresOf(gpxConverter.convert(gpx));

        expect(wpt?.properties).toMatchObject({
            title: "Real",
            description: "Real desc",
            featureType: "waypoint",
            symbol: "",
            color: "red",
        });
        expect(trk?.properties).toMatchObject({
            id: "T-seg0",
            title: "T",
            featureType: "track",
            pointCount: 1,
            segmentIndex: 0,
        });
        expect(trk?.id).toBe("T-seg0");
        expect(rte?.properties).toMatchObject({ id: "R", featureType: "route", pointCount: 1 });
    });

    it("reads the extensions of an element, not those of its points", () => {
        const gpx = gpxWrap(
            '<trk><name>T</name><trkseg><trkpt lat="1" lon="2"><extensions><color>blue</color></extensions></trkpt></trkseg></trk>'
        );
        const props = featuresOf(gpxConverter.convert(gpx))[0]?.properties ?? {};
        expect(props.color).toBeUndefined();
    });
});

describe("KML — third-party text", () => {
    it("reduces the name and the extended data to text", () => {
        const kml = kmlWrap(`
            <Placemark>
                <name>&lt;b&gt;Paris&lt;/b&gt;</name>
                <ExtendedData>
                    <Data name="note"><value>&lt;img src=x onerror=alert(1)&gt;seen</value></Data>
                </ExtendedData>
                <Point><coordinates>2.35,48.85,0</coordinates></Point>
            </Placemark>`);
        const props = featuresOf(kmlConverter.convert(kml))[0]?.properties ?? {};
        expect(props.name).toBe("Paris");
        expect(props.note).toBe("seen");
    });

    it("reduces a folder name and the times written as entities", () => {
        const img = "&lt;img src=x onerror=alert(1)&gt;";
        const kml =
            `<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>` +
            `<Folder><name>${img}F</name><Placemark><name>${img}P</name>` +
            `<TimeSpan><begin>${img}B</begin><end>${img}E</end></TimeSpan>` +
            `<TimeStamp><when>${img}W</when></TimeStamp>` +
            `<Point><coordinates>2,48</coordinates></Point></Placemark></Folder></Document></kml>`;
        const result = kmlConverter.convert(kml) as ConvertResult;
        expect(JSON.stringify(result.data)).not.toMatch(/<|onerror/);
        expect(result.data.features[0]!.properties).toMatchObject({
            name: "P",
            folder: "F",
            timeStart: "B",
            timeEnd: "E",
            timestamp: "W",
        });
    });

    it("does not let extended data take the place of the folder, the times or the description", () => {
        const kml = kmlWrap(`
            <Folder><name>Real</name>
            <Placemark>
                <name>P</name>
                <description>Real desc</description>
                <TimeStamp><when>2026-01-01</when></TimeStamp>
                <ExtendedData>
                    <Data name="folder"><value>Forged</value></Data>
                    <Data name="timestamp"><value>forged</value></Data>
                    <Data name="description"><value>&lt;script&gt;x&lt;/script&gt;Forged</value></Data>
                    <Data name="name"><value>Forged</value></Data>
                </ExtendedData>
                <Point><coordinates>2.35,48.85,0</coordinates></Point>
            </Placemark>
            </Folder>`);
        const props = featuresOf(kmlConverter.convert(kml))[0]?.properties ?? {};
        expect(props.folder).toBe("Real");
        expect(props.timestamp).toBe("2026-01-01");
        expect(props.description).toBe("Real desc");
        expect(props.name).toBe("P");
    });
});
