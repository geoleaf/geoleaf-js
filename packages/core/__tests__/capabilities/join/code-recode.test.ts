/**
 * The correspondence table of a join — codes of one vintage rewritten into the other's.
 *
 * The defect this suite exists for is the vintage gap the join could only REPORT: outlines of one
 * year, a table of another, a merged or renumbered territory left without its row — or, when the
 * whole nomenclature moved, no territory joined at all. A declared table now rewrites the keys;
 * what would make a rewrite a guess (a split, a chain, a cycle) is refused and listed.
 *
 * Fixtures are synthetic: made-up codes, no nomenclature, no source named.
 */
import { describe, expect, it } from "vitest";

import type { JoinDeclaration } from "../../../src/contracts/join.contract.js";
import { RecodeCounter, recodeKey } from "../../../src/capabilities/join/code-recode.js";
import { buildRecodeTable } from "../../../src/capabilities/join/recode-build.js";
import { joinFeatures, type JoinableFeature } from "../../../src/capabilities/join/join-engine.js";
import { buildJoinReport } from "../../../src/capabilities/join/join-report.js";
import { resolveLimits } from "../../../src/capabilities/join/table-limits.js";
import { parseTable, parseTableSource } from "../../../src/capabilities/join/table-parse.js";

const RECODE_SOURCE = { url: "https://example.test/recode.csv", format: "csv" as const };

const DECL: JoinDeclaration = {
    table: { url: "https://example.test/t.csv", format: "csv" },
    on: { feature: "code", table: "GEO" },
    fields: { rate: { column: "VAL", type: "number", kind: "rate" } },
    recode: { table: RECODE_SOURCE, from: "OLD", to: "NEW" },
};

const withApply = (apply: "feature" | "table"): JoinDeclaration => ({
    ...DECL,
    recode: { ...DECL.recode!, apply },
});

const features = (...codes: unknown[]): JoinableFeature[] =>
    codes.map((code) => ({ type: "Feature", geometry: null, properties: { code } }));

const table = (text: string) => parseTable(text, DECL, resolveLimits());

const recodeOf = (text: string, decl: JoinDeclaration = DECL) =>
    buildRecodeTable(
        parseTableSource(text, RECODE_SOURCE, ["OLD", "NEW"], resolveLimits()),
        decl.recode!,
        decl.keys
    );

const rates = (fs: JoinableFeature[]) => fs.map((f) => f.properties?.["rate"]);

describe("buildRecodeTable — what a row may rewrite", () => {
    it("maps a renumbered code to its new code", () => {
        const recode = recodeOf("OLD,NEW\nA1,B1\nA2,B2\n");
        expect([...recode.map]).toEqual([
            ["A1", "B1"],
            ["A2", "B2"],
        ]);
        expect(recode.refused).toEqual({ count: 0, sample: [] });
        expect(recode.rowsRead).toBe(2);
    });

    it("lets an unchanged code rewrite nothing, and is no chain for the codes merged into it", () => {
        // The shape of a published table: every code listed, most of them unchanged.
        const recode = recodeOf("OLD,NEW\nA1,B1\nB1,B1\nC1,C1\n");
        expect([...recode.map]).toEqual([["A1", "B1"]]);
        expect(recode.refused.count).toBe(0);
        expect(recode.known.has("C1")).toBe(true);
    });

    it("refuses a split: one source, two different targets", () => {
        const recode = recodeOf("OLD,NEW\nA1,B1\nA1,B2\nA3,B3\n");
        expect(recode.map.has("A1")).toBe(false);
        expect(recode.map.get("A3")).toBe("B3");
        expect(recode.refused).toEqual({ count: 1, sample: ["A1"] });
    });

    it("accepts the same pair listed twice", () => {
        const recode = recodeOf("OLD,NEW\nA1,B1\nA1,B1\n");
        expect(recode.map.get("A1")).toBe("B1");
        expect(recode.refused.count).toBe(0);
    });

    it("refuses a chain: a target that is itself rewritten", () => {
        const recode = recodeOf("OLD,NEW\nA1,B1\nB1,C1\n");
        expect(recode.map.has("A1")).toBe(false);
        expect(recode.map.get("B1")).toBe("C1");
        expect(recode.refused).toEqual({ count: 1, sample: ["A1"] });
    });

    it("refuses a cycle, both ways", () => {
        const recode = recodeOf("OLD,NEW\nA1,B1\nB1,A1\n");
        expect(recode.map.size).toBe(0);
        expect(recode.refused).toEqual({ count: 2, sample: ["A1", "B1"] });
    });

    it("refuses a target that is split elsewhere", () => {
        const recode = recodeOf("OLD,NEW\nA1,B1\nB1,C1\nB1,C2\n");
        expect(recode.map.size).toBe(0);
        expect(recode.refused.sample).toEqual(["B1", "A1"]);
    });

    it("counts a row without a usable code as refused, without sampling it", () => {
        const recode = recodeOf("OLD,NEW\n,B1\nA2,\nA3,B3\n");
        expect(recode.map.get("A3")).toBe("B3");
        expect(recode.refused).toEqual({ count: 2, sample: [] });
    });

    it("normalizes `from` by the rewritten side's rule, `to` by the other side's", () => {
        const decl: JoinDeclaration = {
            ...DECL,
            keys: { feature: { padStart: { length: 5 } }, table: { stripPrefix: ["X-"] } },
        };
        const recode = recodeOf("OLD,NEW\n1001,X-02001\n", decl);
        expect(recode.map.get("01001")).toBe("02001");
    });

    it("keeps a `__proto__` code as data, never as a prototype", () => {
        const recode = recodeOf("OLD,NEW\n__proto__,B1\nconstructor,B2\n");
        expect(recode.map.get("__proto__")).toBe("B1");
        expect(recode.map.get("constructor")).toBe("B2");
        expect(({} as Record<string, unknown>)["B1"]).toBeUndefined();
    });
});

describe("recodeKey — one key through the table", () => {
    it("rewrites a listed code, leaves a known one, and counts a code the table names nowhere", () => {
        const recode = recodeOf("OLD,NEW\nA1,B1\nC1,C1\n");
        const counter = new RecodeCounter();
        expect(recodeKey("A1", recode, counter)).toBe("B1");
        expect(recodeKey("C1", recode, counter)).toBe("C1");
        expect(recodeKey("B1", recode, counter)).toBe("B1");
        expect(recodeKey("Z9", recode, counter)).toBe("Z9");
        expect(counter.recoded).toBe(1);
        expect(counter.notInTable.toSample()).toEqual({ count: 1, sample: ["Z9"] });
    });
});

describe("joinFeatures with a correspondence table — the vintage gap", () => {
    const TABLE = "GEO,VAL\nB1,10\nB2,20\nC1,30\n";

    it("🛑 a PARTIAL gap: partial without the table, complete with it, each rewrite counted", () => {
        const plain = features("A1", "A2", "C1");
        const before = buildJoinReport("l", table(TABLE), joinFeatures(plain, table(TABLE), DECL));
        expect(before.status).toBe("partial");
        expect(rates(plain)).toEqual([null, null, 30]);

        const fs = features("A1", "A2", "C1");
        const recode = recodeOf("OLD,NEW\nA1,B1\nA2,B2\n");
        const counts = joinFeatures(fs, table(TABLE), DECL, recode);
        const report = buildJoinReport("l", table(TABLE), counts, { ok: true, table: recode });

        expect(rates(fs)).toEqual([10, 20, 30]);
        expect(report.status).toBe("complete");
        expect(report.recode).toEqual({
            status: "applied",
            rowsRead: 2,
            recoded: 2,
            notInTable: { count: 1, sample: ["C1"] },
            refused: { count: 0, sample: [] },
            sharedRows: 0,
        });
    });

    it("🛑 a WHOLE vintage gap: empty without the table, complete with it", () => {
        const plain = features("A1", "A2");
        const before = buildJoinReport("l", table(TABLE), joinFeatures(plain, table(TABLE), DECL));
        expect(before.status).toBe("empty");

        const fs = features("A1", "A2");
        const recode = recodeOf("OLD,NEW\nA1,B1\nA2,B2\n");
        const counts = joinFeatures(fs, table(TABLE), DECL, recode);
        expect(buildJoinReport("l", table(TABLE), counts).status).toBe("complete");
        expect(counts.recode?.recoded).toBe(2);
    });

    it("keeps the key the feature carries in the sample of features without a row", () => {
        const fs = features("A9");
        const counts = joinFeatures(fs, table(TABLE), DECL, recodeOf("OLD,NEW\nA9,Q9\n"));
        expect(counts.featuresWithoutRow).toEqual({ count: 1, sample: ["A9"] });
    });

    it("a MERGE on the feature side: each former part receives the merged row, and is counted", () => {
        const fs = features("A1", "A2", "B2", "C1", "C1");
        const recode = recodeOf("OLD,NEW\nA1,B1\nA2,B1\n");
        const counts = joinFeatures(fs, table(TABLE), DECL, recode);
        expect(rates(fs)).toEqual([10, 10, 20, 30, 30]);
        // Two distinct former codes reached B1; C1 is one territory in two polygons, no merge.
        expect(counts.recode?.sharedRows).toBe(2);
    });

    it("a MERGE on the table side: the former rows meet as duplicates, refused", () => {
        const decl = withApply("table");
        const fs = features("B1", "B3");
        const parsed = parseTable("GEO,VAL\nA1,4\nA2,6\nA3,7\n", decl, resolveLimits());
        const recode = recodeOf("OLD,NEW\nA1,B1\nA2,B1\nA3,B3\n", decl);
        const counts = joinFeatures(fs, parsed, decl, recode);
        expect(rates(fs)).toEqual([null, 7]);
        expect(counts.duplicateKeys).toEqual({ count: 1, sample: ["B1"] });
        expect(counts.recode).toMatchObject({ recoded: 3, sharedRows: 0 });
    });

    it("rewrites only the declared side", () => {
        const decl = withApply("table");
        const fs = features("A1");
        const recode = recodeOf("OLD,NEW\nA1,B1\n", decl);
        joinFeatures(fs, table("GEO,VAL\nB1,10\n"), decl, recode);
        expect(rates(fs)).toEqual([null]);
    });

    it("without a correspondence table, the counts carry no recode", () => {
        expect(joinFeatures(features("B1"), table(TABLE), DECL).recode).toBeUndefined();
        expect(joinFeatures(features("B1"), table(TABLE), DECL, null).recode).toBeUndefined();
    });
});

describe("buildJoinReport — the recode block", () => {
    it("says an unreadable correspondence table, and that nothing was rewritten", () => {
        const counts = joinFeatures(features("B1"), table("GEO,VAL\nB1,1\n"), DECL, null);
        const report = buildJoinReport("l", table("GEO,VAL\nB1,1\n"), counts, {
            ok: false,
            cause: "network",
        });
        expect(report.status).toBe("complete");
        expect(report.recode).toEqual({
            status: "unavailable",
            cause: "network",
            rowsRead: 0,
            recoded: 0,
            notInTable: { count: 0, sample: [] },
            refused: { count: 0, sample: [] },
            sharedRows: 0,
        });
    });

    it("carries no recode block when none is declared", () => {
        const counts = joinFeatures(features("B1"), table("GEO,VAL\nB1,1\n"), DECL);
        expect("recode" in buildJoinReport("l", table("GEO,VAL\nB1,1\n"), counts)).toBe(false);
    });
});
