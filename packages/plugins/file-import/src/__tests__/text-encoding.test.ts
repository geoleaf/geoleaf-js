import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { convert } from "../public-api.js";

/** Bytes of a text in a single-byte Western encoding. */
const latin = (text: string): Uint8Array<ArrayBuffer> =>
    Uint8Array.from(text, (c) => c.charCodeAt(0));

/** Bytes of a text in UTF-16, little end first, behind its mark. */
const utf16 = (text: string): Uint8Array<ArrayBuffer> =>
    Uint8Array.from([0xff, 0xfe, ...Array.from(text).flatMap((c) => [c.charCodeAt(0), 0])]);

const CSV = "nom;lat;lon\nSaint-Élie, Régina;4,5;-53,3\n";
const KML =
    '<?xml version="1.0" encoding="ISO-8859-1"?><kml xmlns="http://www.opengis.net/kml/2.2">' +
    "<Placemark><name>Régina</name><Point><coordinates>-52,4</coordinates></Point></Placemark></kml>";

describe("text files — their encoding", () => {
    it("reads a Windows-1252 CSV with its accents, and says so", async () => {
        const { data, warnings, issues } = await convert(new File([latin(CSV)], "a.csv"));
        expect(data.features[0]?.properties?.nom).toBe("Saint-Élie, Régina");
        expect(issues).toEqual([{ code: "encoding", params: { encoding: "Windows-1252" } }]);
        expect(warnings).toEqual([expect.stringContaining("Windows-1252")]);
    });

    it("says nothing of a UTF-8 or a marked UTF-16 file", async () => {
        for (const bytes of [new TextEncoder().encode(CSV), utf16(CSV)]) {
            const { data, warnings } = await convert(new File([bytes], "a.csv"));
            expect(data.features[0]?.properties?.nom).toBe("Saint-Élie, Régina");
            expect(warnings).toEqual([]);
        }
    });

    it("obeys the encoding an XML file declares, in a KML and in a KMZ", async () => {
        const files = [
            new File([latin(KML)], "a.kml"),
            new File([new Uint8Array(zipSync({ "doc.kml": latin(KML) }))], "a.kmz"),
        ];
        for (const file of files) {
            const { data, warnings } = await convert(file);
            expect(data.features[0]?.properties?.name).toBe("Régina");
            expect(warnings).toEqual([]);
        }
    });

    it("keeps codes and sentences in step, and drops the codes a converter does not give", async () => {
        const { registerConverter } = await import("../public-api.js");
        registerConverter(".own", {
            formatName: "own",
            convert: () => ({
                data: { type: "FeatureCollection", features: [] },
                warnings: ["mine"],
            }),
        });
        const own = await convert(new File([latin("é")], "a.own"));
        expect(own.warnings).toHaveLength(2);
        expect(own.issues).toBeUndefined();
        const bad = await convert(new File([new Uint8Array(strToU8("not a zip"))], "a.kmz"));
        expect(bad.issues).toHaveLength(bad.warnings.length);
    });
});
