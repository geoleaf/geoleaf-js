import { describe, expect, it } from "vitest";
import { csvConverter } from "../../converters/csv-converter.js";
import type { ConvertResult } from "../../converters/i-converter.js";

/** The points of a CSV, as `[lng, lat]`, and what the conversion said. */
function read(csv: string): { points: number[][]; warnings: string[]; result: ConvertResult } {
    const result = csvConverter.convert(csv) as ConvertResult;
    const points = result.data.features.map((f) => (f.geometry as GeoJSON.Point).coordinates);
    return { points, warnings: result.warnings, result };
}

describe("CSV — column and decimal separators, recognised together", () => {
    it("reads a French spreadsheet export: semicolons, decimals after a comma", () => {
        const { points, warnings } = read("nom;lat;lon\nCayenne;4,9372;-52,3260\n");
        expect(points).toEqual([[-52.326, 4.9372]]);
        expect(warnings).toEqual([]);
    });

    it("finds the semicolon even when the header text carries more commas", () => {
        const { points } = read("nom, commune, quartier;lat;lon\na, b, c;4,5;-52,5\n");
        expect(points).toEqual([[-52.5, 4.5]]);
    });

    it("reads quoted decimal commas between commas", () => {
        const { points } = read('nom,lat,lon\nA,"4,9372","-52,3260"\n');
        expect(points).toEqual([[-52.326, 4.9372]]);
    });

    it("reads the other numbers of a decimal-comma file as numbers", () => {
        const { result } = read("nom;lat;lon;debit;code\nA;4,5;-52,5;12,75;1,2,3\n");
        expect(result.data.features[0]?.properties).toEqual({
            nom: "A",
            debit: 12.75,
            code: "1,2,3",
        });
    });

    it("leaves a comma alone in a file whose decimals are points", () => {
        const { result } = read("nom;lat;lon;note\nA;4.5;-52.5;12,75\n");
        expect(result.data.features[0]?.properties?.note).toBe("12,75");
    });

    it("skips, and says so, a row whose commas separate both columns and decimals", () => {
        const { points, result } = read("nom,lat,lon\nA,4,9372,-52,3260\nB,5.1,-53.2\n");
        expect(points).toEqual([[-53.2, 5.1]]);
        expect(result.issues).toEqual([{ code: "rowAmbiguous", params: { row: "1" } }]);
        expect(result.warnings[0]).toMatch(/Row 1: ambiguous coordinates, skipped/);
    });

    it("keeps a row that only ends with an empty column too many", () => {
        const { points, warnings } = read("nom,lat,lon\nA,5.1,-53.2,\n");
        expect(points).toEqual([[-53.2, 5.1]]);
        expect(warnings).toEqual([]);
    });

    it("never cuts a coordinate at the first character it does not know", () => {
        const { points, warnings } = read("lat,lon\n12.5 S,45.2\n4.5.6,45.2\n12.5°,45.2\n");
        expect(points).toEqual([[45.2, 12.5]]);
        expect(warnings).toHaveLength(2);
    });

    it("names projected coordinates for what they are", () => {
        const { points, warnings, result } = read("x;y\n651999,95;6861999,95\n");
        expect(points).toEqual([]);
        expect(result.issues?.[0]?.code).toBe("rowProjected");
        expect(warnings[0]).toContain("651999.95, 6861999.95");
        expect(warnings[0]).toContain("EPSG:4326");
    });

    it("keeps a column of codes as text, whole: a leading zero is part of the code", () => {
        const { result } = read(
            "insee,population,siret,lat,lon\n01053,41000,12345678901234567890,46.2,5.2\n75056,2100000,1,48.8,2.3\n"
        );
        expect(result.data.features.map((f) => f.properties)).toEqual([
            // One column, one type: a join on the code finds both rows.
            { insee: "01053", population: 41000, siret: "12345678901234567890" },
            { insee: "75056", population: 2100000, siret: "1" },
        ]);
    });

    it("still reads zero, and decimals that start with it, as numbers", () => {
        const { result } = read("a,b,lat,lon\n0,0.5,4.5,5.5\n-0.25,00,4.6,5.6\n");
        expect(result.data.features.map((f) => f.properties)).toEqual([
            { a: 0, b: "0.5" },
            { a: -0.25, b: "00" },
        ]);
    });

    it("numbers a malformed row as the other warnings do", () => {
        const { warnings } = read("nom,lat,lon\nA,4.5,5.5\nB\n");
        expect(warnings).toEqual([
            expect.stringMatching(/^CSV row 2: Too few fields/),
            "Row 2: invalid coordinates, skipped",
        ]);
    });
});
