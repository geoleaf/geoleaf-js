/**
 * The attribute join — rows of a table written onto a layer's features.
 *
 * The defect this suite exists for is the SILENT wrong join: keys of another vintage, a leading
 * zero dropped by a spreadsheet, a duplicate row picked at random. Each would draw a map that is
 * wrong and credible. The join may fail; it may not fail quietly.
 *
 * Fixtures are synthetic: codes shaped like real ones, no source named.
 */
import { describe, expect, it } from "vitest";

import type { JoinDeclaration } from "../../../src/contracts/join.contract.js";
import { joinFeatures, type JoinableFeature } from "../../../src/capabilities/join/join-engine.js";
import { buildJoinReport } from "../../../src/capabilities/join/join-report.js";
import { resolveLimits } from "../../../src/capabilities/join/table-limits.js";
import { parseTable } from "../../../src/capabilities/join/table-parse.js";

const DECL: JoinDeclaration = {
    table: { url: "https://example.test/t.csv", format: "csv" },
    on: { feature: "code", table: "GEO" },
    fields: { rate: { column: "VAL", type: "number", kind: "rate" } },
};

const features = (...codes: unknown[]): JoinableFeature[] =>
    codes.map((code) => ({ type: "Feature", geometry: null, properties: { code } }));

const table = (text: string, decl: JoinDeclaration = DECL) =>
    parseTable(text, decl, resolveLimits());

const rates = (fs: JoinableFeature[]) => fs.map((f) => f.properties?.["rate"]);

describe("joinFeatures — one row per key", () => {
    it("writes each declared field, typed, onto the feature of the same key", () => {
        const fs = features("01001", "2A");
        const counts = joinFeatures(fs, table("GEO,VAL\n01001,12.5\n2A,3\n"), DECL);
        expect(rates(fs)).toEqual([12.5, 3]);
        expect(counts.joined).toBe(2);
        expect(counts.featuresWithoutRow).toEqual({ count: 0, sample: [] });
    });

    it("names the field by the profile, not by the source header", () => {
        const fs = features("1");
        joinFeatures(fs, table("GEO,VAL\n1,9\n"), DECL);
        expect(fs[0]!.properties).toEqual({ code: "1", rate: 9 });
    });

    it("gives several features of one key the same values (a territory in several polygons)", () => {
        const fs = features("2A", "2A", "2A");
        const counts = joinFeatures(fs, table("GEO,VAL\n2A,7\n"), DECL);
        expect(rates(fs)).toEqual([7, 7, 7]);
        expect(counts.joined).toBe(3);
        expect(counts.rowsWithoutFeature.count).toBe(0);
    });

    it("writes null for a feature without a row, and counts it with its key", () => {
        const fs = features("01001", "99999");
        const counts = joinFeatures(fs, table("GEO,VAL\n01001,1\n"), DECL);
        expect(rates(fs)).toEqual([1, null]);
        expect(counts.featuresWithoutRow).toEqual({ count: 1, sample: ["99999"] });
    });

    it("says, without alarm, which rows found no feature — aggregates, mostly", () => {
        const fs = features("01001");
        const counts = joinFeatures(fs, table("GEO,VAL\n01001,1\nFR,2\nEU27,3\n"), DECL);
        expect(counts.rowsWithoutFeature).toEqual({ count: 2, sample: ["FR", "EU27"] });
        expect(buildJoinReport("l", { rowsRead: 3, malformedRows: 0 }, counts).status).toBe(
            "complete"
        );
    });

    it("counts a feature with no key at all among the features without a row", () => {
        const fs: JoinableFeature[] = [
            { properties: {} },
            { properties: null },
            { properties: { code: "1" } },
        ];
        const counts = joinFeatures(fs, table("GEO,VAL\n1,5\n"), DECL);
        expect(counts.featuresWithoutRow.count).toBe(2);
        expect(fs.map((f) => f.properties?.["rate"])).toEqual([null, null, 5]);
    });

    it("counts the unreadable cells per field, and writes null for them", () => {
        const fs = features("1", "2", "3");
        const counts = joinFeatures(fs, table("GEO,VAL\n1,N/A\n2,\n3,4\n"), DECL);
        expect(rates(fs)).toEqual([null, null, 4]);
        expect(counts.invalidValues).toEqual({ rate: 2 });
        expect(counts.joined).toBe(3);
    });
});

describe("joinFeatures — duplicates are refused, never picked", () => {
    it("🛑 takes a duplicated key out of the index and lists it", () => {
        const fs = features("01001", "01002");
        const counts = joinFeatures(fs, table("GEO,VAL\n01001,1\n01001,999\n01002,2\n"), DECL);
        expect(rates(fs)).toEqual([null, 2]);
        expect(counts.duplicateKeys).toEqual({ count: 1, sample: ["01001"] });
        expect(counts.featuresWithoutRow.count).toBe(1);
    });

    it("counts a key seen three times once", () => {
        const counts = joinFeatures(features("1"), table("GEO,VAL\n1,a\n1,b\n1,c\n"), DECL);
        expect(counts.duplicateKeys.count).toBe(1);
    });

    it("detects a duplicate only AFTER normalization (`1001` and `01001` are one key)", () => {
        const decl = { ...DECL, keys: { table: { padStart: { length: 5 } } } };
        const counts = joinFeatures(
            features("01001"),
            table("GEO,VAL\n1001,1\n01001,2\n", decl),
            decl
        );
        expect(counts.duplicateKeys.sample).toEqual(["01001"]);
    });
});

describe("joinFeatures — `where` selects a long table before the join", () => {
    const LONG =
        "GEO,MEASURE,PERIOD,VAL\n" +
        "01001,RATE,2023,7\n01001,RATE,2024,8\n01001,COUNT,2024,500\n" +
        "01002,RATE,2023,5\n01002,RATE,2024,6\n01002,COUNT,2024,300\n";

    it("without a selection, every key of a long table is a duplicate — nothing joins", () => {
        const counts = joinFeatures(features("01001", "01002"), table(LONG), DECL);
        expect(counts.joined).toBe(0);
        expect(counts.duplicateKeys.count).toBe(2);
    });

    it("keeps the rows whose dimensions equal the declared values", () => {
        const decl: JoinDeclaration = { ...DECL, where: { MEASURE: "RATE", PERIOD: "2024" } };
        const fs = features("01001", "01002");
        const counts = joinFeatures(fs, table(LONG, decl), decl);
        expect(rates(fs)).toEqual([8, 6]);
        expect(counts.rowsSelected).toBe(2);
    });

    it("admits a list of values per column", () => {
        const decl: JoinDeclaration = {
            ...DECL,
            where: { MEASURE: ["RATE"], PERIOD: ["2024", "2025"] },
        };
        expect(joinFeatures(features("01001"), table(LONG, decl), decl).rowsSelected).toBe(2);
    });

    it("compares a JSON number dimension as text", () => {
        const decl: JoinDeclaration = {
            ...DECL,
            table: { url: "https://example.test/t.json", format: "json" },
            where: { PERIOD: "2024" },
        };
        const json = JSON.stringify([
            { GEO: "1", PERIOD: 2024, VAL: 3 },
            { GEO: "1", PERIOD: 2023, VAL: 2 },
        ]);
        const fs = features("1");
        joinFeatures(fs, table(json, decl), decl);
        expect(rates(fs)).toEqual([3]);
    });
});

describe("joinFeatures — sentinels, overwrites, unsafe names", () => {
    it("sets sentinels aside on both sides and counts them", () => {
        const decl = {
            ...DECL,
            keys: { table: { ignore: ["-99"] }, feature: { ignore: ["-99"] } },
        };
        const fs = features("1", "-99");
        const counts = joinFeatures(fs, table("GEO,VAL\n1,2\n-99,0\n", decl), decl);
        expect(counts.ignoredKeys).toBe(2);
        expect(counts.featuresWithoutRow.count).toBe(0);
        expect(buildJoinReport("l", { rowsRead: 2, malformedRows: 0 }, counts).status).toBe(
            "complete"
        );
    });

    it("🛑 replaces a property of the same name, and says so", () => {
        const fs: JoinableFeature[] = [{ properties: { code: "1", rate: "old" } }];
        const counts = joinFeatures(fs, table("GEO,VAL\n1,2\n"), DECL);
        expect(fs[0]!.properties?.["rate"]).toBe(2);
        expect(counts.overwrittenFields).toEqual(["rate"]);
    });

    it("says nothing is replaced when the layer is joined again to the same table", () => {
        const fs = features("1");
        joinFeatures(fs, table("GEO,VAL\n1,2\n"), DECL);
        expect(joinFeatures(fs, table("GEO,VAL\n1,2\n"), DECL).overwrittenFields).toEqual([]);
    });

    it("🛑 never writes a field named `__proto__`, `constructor` or `prototype`", () => {
        const decl: JoinDeclaration = {
            ...DECL,
            fields: JSON.parse(
                '{"__proto__":{"column":"VAL","type":"string"},"constructor":{"column":"VAL","type":"string"},"ok":{"column":"VAL","type":"string"}}'
            ),
        };
        const fs = features("1");
        const counts = joinFeatures(fs, table('GEO,VAL\n1,{"polluted":true}\n', decl), decl);
        const props = fs[0]!.properties!;
        expect(Object.getPrototypeOf(props)).toBe(Object.prototype);
        expect(Object.hasOwn(props, "__proto__")).toBe(false);
        expect(Object.hasOwn(props, "constructor")).toBe(false);
        expect(props["ok"]).toBe('{"polluted":true}');
        expect(counts.refusedFields).toEqual(["__proto__", "constructor"]);
        expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
    });

    it("keeps a formula cell as text in the joined property", () => {
        const decl: JoinDeclaration = {
            ...DECL,
            fields: { note: { column: "VAL", type: "string" } },
        };
        const fs = features("1");
        joinFeatures(fs, table("GEO,VAL\n1,=1+1\n", decl), decl);
        expect(fs[0]!.properties?.["note"]).toBe("=1+1");
    });
});

describe("joinFeatures — samples are capped, counts are exact", () => {
    it("lists at most 20 keys, and counts every one", () => {
        const fs = features(...Array.from({ length: 50 }, (_, i) => `F${i}`));
        const counts = joinFeatures(fs, table("GEO,VAL\nX,1\n"), DECL);
        expect(counts.featuresWithoutRow.count).toBe(50);
        expect(counts.featuresWithoutRow.sample).toHaveLength(20);
    });
});

/**
 * 🛑 THE VINTAGE TRAP — the gate of this capability.
 *
 * Municipalities merge every year. A table published with this year's codes, joined onto
 * outlines of last year, misses the merged ones: their old codes have no row, the new code has
 * no outline. Nothing breaks; the merged territories simply draw as « no data » — or, without a
 * report, as nothing at all that anyone would notice.
 *
 * Synthetic fixture: 10 municipalities on the outlines; 3 of them (01003, 01004, 01005) merged
 * into a new 01099 in the table's vintage. The report must say `partial`, with exactly the 3
 * outlines without a row and the 1 row without an outline.
 */
describe("the vintage trap — keys of one year on outlines of the previous", () => {
    const OUTLINES = Array.from({ length: 10 }, (_, i) => `010${String(i + 1).padStart(2, "0")}`);
    const MERGED = new Set(["01003", "01004", "01005"]);
    const TABLE =
        "GEO,VAL\n" +
        OUTLINES.filter((code) => !MERGED.has(code))
            .map((code, i) => `${code},${i + 1}`)
            .join("\n") +
        "\n01099,42\n";

    it("🛑 gives a `partial` report naming every outline left without a row", () => {
        const fs = features(...OUTLINES);
        const parsed = table(TABLE);
        const report = buildJoinReport("municipalities", parsed, joinFeatures(fs, parsed, DECL));
        expect(report.status).toBe("partial");
        expect(report.joined).toBe(7);
        expect(report.featuresWithoutRow).toEqual({
            count: 3,
            sample: ["01003", "01004", "01005"],
        });
        expect(report.rowsWithoutFeature).toEqual({ count: 1, sample: ["01099"] });
    });

    it("🛑 a dropped leading zero joins NOTHING — `empty`, until `padStart` is declared", () => {
        const dropped =
            "GEO,VAL\n" + OUTLINES.map((code, i) => `${Number(code)},${i}`).join("\n") + "\n";
        const parsed = table(dropped);
        const before = buildJoinReport(
            "m",
            parsed,
            joinFeatures(features(...OUTLINES), parsed, DECL)
        );
        expect(before.status).toBe("empty");
        expect(before.rowsWithoutFeature.sample.slice(0, 3)).toEqual(["1001", "1002", "1003"]);

        const fixed = { ...DECL, keys: { table: { padStart: { length: 5 } } } };
        const after = buildJoinReport(
            "m",
            parsed,
            joinFeatures(features(...OUTLINES), parsed, fixed)
        );
        expect(after.status).toBe("complete");
        expect(after.joined).toBe(10);
    });
});
