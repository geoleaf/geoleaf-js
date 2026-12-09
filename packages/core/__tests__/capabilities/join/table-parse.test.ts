/**
 * Parsing of a join table — CSV and JSON, read as hostile input.
 *
 * Each threat has its fixture: a header that tries to reach a prototype, a giant cell, a header
 * of countless columns, a broken quote, an error page served with a success status, a JSON path
 * that climbs a prototype. The table is synthetic; no source is named.
 */
import { afterEach, describe, expect, it } from "vitest";

import type { JoinDeclaration } from "../../../src/contracts/join.contract.js";
import { JoinTableError, resolveLimits } from "../../../src/capabilities/join/table-limits.js";
import { parseTable } from "../../../src/capabilities/join/table-parse.js";

const csv = (extra: Partial<JoinDeclaration["table"]> = {}): JoinDeclaration => ({
    table: { url: "https://example.test/t.csv", format: "csv", ...extra },
    on: { feature: "code", table: "GEO" },
    fields: { rate: { column: "VAL", type: "number" } },
});

const json = (itemsPath?: string): JoinDeclaration => ({
    ...csv(),
    table: {
        url: "https://example.test/t.json",
        format: "json",
        ...(itemsPath ? { itemsPath } : {}),
    },
});

function failure(fn: () => unknown): string | null {
    try {
        fn();
    } catch (err) {
        if (err instanceof JoinTableError) return err.failure;
        throw err;
    }
    return null;
}

afterEach(() => {
    expect(Object.prototype).not.toHaveProperty("polluted");
});

describe("parseTable — the columns it keeps", () => {
    it("keeps the key, the `where` and the field columns, once each, and nothing else", () => {
        const decl: JoinDeclaration = {
            ...csv(),
            where: { MEASURE: "RATE", PERIOD: ["2024"] },
            fields: { a: { column: "VAL", type: "number" }, b: { column: "VAL", type: "string" } },
        };
        const [row] = parseTable(
            "GEO,MEASURE,PERIOD,VAL,X\n1,RATE,2024,2,y\n",
            decl,
            resolveLimits()
        ).rows;
        expect(Object.keys(row!)).toEqual(["GEO", "MEASURE", "PERIOD", "VAL"]);
    });
});

describe("parseTable — CSV", () => {
    it("reads the used columns, as text, leading zeros kept", () => {
        const table = parseTable("GEO,VAL,OTHER\n01001,12.5,x\n2A,3,y\n", csv(), resolveLimits());
        expect(table.rowsRead).toBe(2);
        expect(table.malformedRows).toBe(0);
        expect(table.rows.map((r) => ({ ...r }))).toEqual([
            { GEO: "01001", VAL: "12.5" },
            { GEO: "2A", VAL: "3" },
        ]);
    });

    it("keeps no column the declaration does not name, on a null prototype", () => {
        const [row] = parseTable("GEO,VAL,SECRET\n1,2,3\n", csv(), resolveLimits()).rows;
        expect(Object.getPrototypeOf(row)).toBeNull();
        expect(Object.keys(row!)).toEqual(["GEO", "VAL"]);
    });

    it("reads the declared delimiter, drops a BOM, trims header names", () => {
        const table = parseTable(
            "\uFEFFGEO ; VAL\n01001;4,2\n",
            csv({ delimiter: ";" }),
            resolveLimits()
        );
        expect({ ...table.rows[0] }).toEqual({ GEO: "01001", VAL: "4,2" });
    });

    it("reads RFC 4180 quoting: a delimiter and a line break inside a quoted cell", () => {
        const table = parseTable(
            'GEO,VAL,NOTE\n01001,1,"a, b\nc"\n01002,2,"he said ""hi"""\n',
            csv(),
            resolveLimits()
        );
        expect(table.rows.map((r) => r["GEO"])).toEqual(["01001", "01002"]);
        expect(table.malformedRows).toBe(0);
    });

    it("counts a row of the wrong width and shifts nothing into a neighbour", () => {
        const table = parseTable(
            "GEO,VAL\n01001,1\n01002\n01003,3,extra\n01004,4\n",
            csv(),
            resolveLimits()
        );
        expect(table.rowsRead).toBe(4);
        expect(table.malformedRows).toBe(2);
        expect(table.rows.map((r) => [r["GEO"], r["VAL"]])).toEqual([
            ["01001", "1"],
            ["01004", "4"],
        ]);
    });

    it("an unclosed quote swallows what follows into one malformed row, never into a valid one", () => {
        const table = parseTable('GEO,VAL\n01001,1\n01002,"2\n01003,3\n', csv(), resolveLimits());
        expect(table.rows.map((r) => r["GEO"])).toEqual(["01001"]);
        expect(table.malformedRows).toBe(1);
    });

    it("🛑 a header named `__proto__` reaches no prototype", () => {
        const decl: JoinDeclaration = {
            ...csv(),
            fields: { rate: { column: "__proto__", type: "string" } },
        };
        const [row] = parseTable(
            'GEO,__proto__,constructor\n1,{"polluted":1},x\n',
            decl,
            resolveLimits()
        ).rows;
        expect(Object.getPrototypeOf(row)).toBeNull();
        expect(row!["__proto__"]).toBe('{"polluted":1}');
        expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
    });

    it("refuses a table missing a declared column — `missing-columns`", () => {
        expect(failure(() => parseTable("GEO,OTHER\n1,2\n", csv(), resolveLimits()))).toBe(
            "missing-columns"
        );
    });

    it("🛑 an HTML error page served with a success status is a `missing-columns`, not a table", () => {
        const page = "<!DOCTYPE html>\n<html><body>Quota exceeded</body></html>\n";
        expect(failure(() => parseTable(page, csv(), resolveLimits()))).toBe("missing-columns");
    });

    it("refuses a cell over the length limit — `limit`", () => {
        const big = "x".repeat(1024 * 1024);
        expect(
            failure(() => parseTable(`GEO,VAL,NOTE\n1,2,${big}\n`, csv(), resolveLimits()))
        ).toBe("limit");
    });

    it("refuses a header over the column limit — `limit`", () => {
        const header = ["GEO", "VAL", ...Array.from({ length: 300 }, (_, i) => `C${i}`)].join(",");
        expect(failure(() => parseTable(`${header}\n`, csv(), resolveLimits()))).toBe("limit");
    });

    it("refuses a table over the row limit, and accepts one exactly at it", () => {
        const rows = (n: number) =>
            "GEO,VAL\n" + Array.from({ length: n }, (_, i) => `${i},1`).join("\n");
        const limits = resolveLimits({ maxRows: 3 });
        expect(parseTable(rows(3), csv(), limits).rowsRead).toBe(3);
        expect(failure(() => parseTable(rows(4), csv(), limits))).toBe("limit");
    });
});

describe("parseTable — JSON", () => {
    it("reads an array of objects at the root", () => {
        const table = parseTable(
            '[{"GEO":"01001","VAL":12},{"GEO":"2A","VAL":"3"}]',
            json(),
            resolveLimits()
        );
        expect(table.rows.map((r) => ({ ...r }))).toEqual([
            { GEO: "01001", VAL: 12 },
            { GEO: "2A", VAL: "3" },
        ]);
    });

    it("follows `itemsPath`, a numeric segment indexing an array (a `[page, rows]` envelope)", () => {
        const doc = JSON.stringify([{ page: 1 }, [{ GEO: "1", VAL: 2 }]]);
        expect(parseTable(doc, json("1"), resolveLimits()).rows).toHaveLength(1);
        const nested = JSON.stringify({ data: { rows: [{ GEO: "1", VAL: 2 }] } });
        expect(parseTable(nested, json("data.rows"), resolveLimits()).rows).toHaveLength(1);
    });

    it("🛑 refuses an `itemsPath` that climbs a prototype — `format`", () => {
        expect(failure(() => parseTable("{}", json("__proto__.polluted"), resolveLimits()))).toBe(
            "format"
        );
        expect(
            failure(() => parseTable("{}", json("constructor.prototype"), resolveLimits()))
        ).toBe("format");
    });

    it("refuses invalid JSON, a path that leads nowhere, a document that is not an array — `format`", () => {
        expect(failure(() => parseTable("{not json", json(), resolveLimits()))).toBe("format");
        expect(failure(() => parseTable('{"a":[]}', json("b"), resolveLimits()))).toBe("format");
        expect(
            failure(() => parseTable('{"error":"quota exceeded"}', json(), resolveLimits()))
        ).toBe("format");
    });

    it("🛑 a JSON error object in place of the rows is a `missing-columns`", () => {
        expect(
            failure(() => parseTable('[{"error":"quota exceeded"}]', json(), resolveLimits()))
        ).toBe("missing-columns");
    });

    it("counts an item that is not an object", () => {
        const table = parseTable('[{"GEO":"1","VAL":1}, 3, null, ["x"]]', json(), resolveLimits());
        expect(table.rowsRead).toBe(4);
        expect(table.malformedRows).toBe(3);
    });

    it("🛑 an own `__proto__` key in a JSON row reaches no prototype", () => {
        const decl: JoinDeclaration = {
            ...json(),
            fields: { rate: { column: "__proto__", type: "string" } },
        };
        const [row] = parseTable(
            '[{"GEO":"1","__proto__":{"polluted":1}}]',
            decl,
            resolveLimits()
        ).rows;
        expect(Object.getPrototypeOf(row)).toBeNull();
        expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
    });

    it("refuses a cell over the length limit and a row over the column limit — `limit`", () => {
        const long = JSON.stringify([{ GEO: "1", VAL: "x".repeat(20_000) }]);
        expect(failure(() => parseTable(long, json(), resolveLimits()))).toBe("limit");
        const wide = JSON.stringify([
            Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`C${i}`, i])),
        ]);
        expect(failure(() => parseTable(wide, json(), resolveLimits()))).toBe("limit");
    });
});

describe("resolveLimits", () => {
    it("moves a limit, never switches one off", () => {
        expect(resolveLimits({ maxRows: 10 }).maxRows).toBe(10);
        for (const bad of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
            expect(resolveLimits({ maxRows: bad }).maxRows).toBe(200_000);
        }
    });
});
