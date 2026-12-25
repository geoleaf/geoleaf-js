import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { MAX_ROWS, PrepareError, type Row, readCsv, writeCsv } from "../data/data-table.js";
import { aggregate } from "../data/steps-groups.js";
import { centroid } from "../data/steps-geometry.js";
import { recode } from "../data/steps-rows.js";
import { stepSchema } from "../data/steps.js";
import { typedColumns } from "../data/typed-columns.js";
import { prepareData } from "../tools/prepare-data.js";
import { fakeFetcher, tempRoot } from "./helpers.js";

const URL_CSV = "https://data.test/t.csv";

let root: string;
let cleanup: () => Promise<void>;

beforeEach(async () => {
    ({ root, cleanup } = await tempRoot());
});
afterEach(() => cleanup());

function thrown(call: () => unknown): PrepareError {
    try {
        call();
    } catch (err) {
        if (err instanceof PrepareError) return err;
        throw err;
    }
    throw new Error("expected a PrepareError");
}

function cellsOf(rows: readonly Row[]): Array<Record<string, unknown>> {
    return rows.map((r) => Object.fromEntries(r.cells));
}

describe("aggregate beyond a sum", () => {
    const STORMS = "id;cat;wind;name\nA;1;60;Ana\nA;4;120;\nA;2;90;Ana\nB;;40;Bob\nB;1;;Bob\n";

    it("counts the rows of each group and takes a maximum, a minimum and a mean", () => {
        const t = aggregate(readCsv(STORMS), {
            op: "aggregate",
            by: "id",
            max: ["cat"],
            min: ["wind"],
            count: "points",
        });
        expect(t.columns).toEqual(["id", "cat", "wind", "points"]);
        expect(cellsOf(t.rows)).toEqual([
            { id: "A", cat: 4, wind: 60, points: 3 },
            { id: "B", cat: 1, wind: 40, points: 2 },
        ]);
        const mean = aggregate(readCsv(STORMS), { op: "aggregate", by: "id", mean: ["wind"] });
        expect(cellsOf(mean.rows)).toEqual([
            { id: "A", wind: 90 },
            { id: "B", wind: 40 },
        ]);
    });

    it("🔴 a mean above the million keeps its units, and one below shows no stray decimal", () => {
        const meanOf = (...values: number[]): unknown =>
            cellsOf(
                aggregate(readCsv(`id;n\n${values.map((v) => `A;${v}`).join("\n")}\n`), {
                    op: "aggregate",
                    by: "id",
                    mean: ["n"],
                }).rows
            )[0]?.["n"];
        expect(meanOf(1_234_567, 1_234_569)).toBe(1_234_568);
        expect(meanOf(12_345_678, 12_345_679, 12_345_679)).toBe(12_345_679);
        expect(meanOf(-1_234_567, -1_234_569)).toBe(-1_234_568);
        expect(meanOf(0.1, 0.2, 0.3)).toBe(0.2);
        expect(meanOf(1, 1, 2)).toBe(1.33333);
        expect(meanOf(999_999, 1_000_000)).toBe(1_000_000);
    });

    it("keeps the first or the last filled cell of a column, as it is written", () => {
        const t = aggregate(readCsv(STORMS), {
            op: "aggregate",
            by: "id",
            first: ["name"],
            last: ["cat"],
        });
        expect(cellsOf(t.rows)).toEqual([
            { id: "A", name: "Ana", cat: "2" },
            { id: "B", name: "Bob", cat: "1" },
        ]);
    });

    it("names each result after its function when a column is asked twice", () => {
        const t = aggregate(readCsv(STORMS), {
            op: "aggregate",
            by: "id",
            max: ["wind"],
            min: ["wind"],
        });
        expect(t.columns).toEqual(["id", "wind_max", "wind_min"]);
        expect(cellsOf(t.rows)[0]).toEqual({ id: "A", wind_max: 120, wind_min: 60 });
    });

    it("leaves a group without a number empty, and still sums as before", () => {
        const t = aggregate(readCsv("k;n\na;x\nb;2\nb;3\n"), {
            op: "aggregate",
            by: "k",
            max: ["n"],
        });
        expect(cellsOf(t.rows)).toEqual([
            { k: "a", n: null },
            { k: "b", n: 3 },
        ]);
        const sum = aggregate(readCsv("k;n\na;1\na;2\n"), { op: "aggregate", by: "k", sum: ["n"] });
        expect(cellsOf(sum.rows)).toEqual([{ k: "a", n: 3 }]);
    });

    it("refuses a count named as the key or as a result", () => {
        expect(
            thrown(() =>
                aggregate(readCsv(STORMS), {
                    op: "aggregate",
                    by: "id",
                    max: ["cat"],
                    count: "cat",
                })
            ).code
        ).toBe("column-exists");
        expect(
            thrown(() => aggregate(readCsv(STORMS), { op: "aggregate", by: "id", count: "id" }))
                .code
        ).toBe("column-exists");
    });

    it("is accepted by the schema without a sum", () => {
        expect(stepSchema.safeParse({ op: "aggregate", by: "id", count: "n" }).success).toBe(true);
        expect(stepSchema.safeParse({ op: "aggregate", by: "id", sum: ["a"] }).success).toBe(true);
    });
});

describe("recode", () => {
    const T = "iso;v\nGR;1\nGB;2\nFR;3\n";

    it("rewrites the values of a table of correspondence and leaves the others", () => {
        const { table, report } = recode(readCsv(T), {
            op: "recode",
            column: "iso",
            values: [
                ["GR", "EL"],
                ["GB", "UK"],
            ],
        });
        expect(cellsOf(table.rows).map((r) => r.iso)).toEqual(["EL", "UK", "FR"]);
        expect(report).toEqual({ recoded: 2, unchanged: 1 });
    });

    it("writes a new column, and empties what the table does not list when asked", () => {
        const { table } = recode(readCsv(T), {
            op: "recode",
            column: "iso",
            values: [["GR", "Grèce"]],
            to: "pays",
            others: "empty",
        });
        expect(table.columns).toEqual(["iso", "v", "pays"]);
        expect(cellsOf(table.rows).map((r) => r.pays)).toEqual(["Grèce", null, null]);
        expect(cellsOf(table.rows).map((r) => r.iso)).toEqual(["GR", "GB", "FR"]);
    });

    it("refuses an unknown column and a new column that exists", () => {
        const step = { op: "recode" as const, values: [["a", "b"]] as [string, string][] };
        expect(thrown(() => recode(readCsv(T), { ...step, column: "x" })).code).toBe(
            "unknown-column"
        );
        expect(thrown(() => recode(readCsv(T), { ...step, column: "iso", to: "v" })).code).toBe(
            "column-exists"
        );
    });
});

describe("centroid", () => {
    const square = (x: number, y: number, s: number): number[][] => [
        [x, y],
        [x + s, y],
        [x + s, y + s],
        [x, y + s],
        [x, y],
    ];

    it("puts a point at the middle of a surface", () => {
        const { table } = centroid({
            columns: ["n"],
            rows: [
                {
                    cells: new Map([["n", "a"]]),
                    geometry: { type: "Polygon", coordinates: [square(0, 0, 2)] },
                },
            ],
        });
        expect(table.rows[0]?.geometry).toEqual({ type: "Point", coordinates: [1, 1] });
        expect(table.rows[0]?.cells.get("n")).toBe("a");
    });

    it("moves the point inside a surface whose middle falls outside it", () => {
        // A U: the centroid lies in the notch.
        const u = [
            [0, 0],
            [3, 0],
            [3, 3],
            [2, 3],
            [2, 1],
            [1, 1],
            [1, 3],
            [0, 3],
            [0, 0],
        ];
        const { table } = centroid({
            columns: [],
            rows: [{ cells: new Map(), geometry: { type: "Polygon", coordinates: [u] } }],
        });
        const [x, y] = (table.rows[0]?.geometry as { coordinates: number[] }).coordinates as [
            number,
            number,
        ];
        const inNotch = x > 1 && x < 2 && y > 1;
        expect(inNotch).toBe(false);
        expect(x > 0 && x < 3 && y > 0 && y < 3).toBe(true);
    });

    it("takes the largest part of a multi-surface, the middle of a line, and keeps a point", () => {
        const { table, report } = centroid({
            columns: [],
            rows: [
                {
                    cells: new Map(),
                    geometry: {
                        type: "MultiPolygon",
                        coordinates: [[square(10, 10, 1)], [square(0, 0, 4)]],
                    },
                },
                {
                    cells: new Map(),
                    geometry: {
                        type: "LineString",
                        coordinates: [
                            [0, 0],
                            [1, 1],
                            [5, 5],
                        ],
                    },
                },
                { cells: new Map(), geometry: { type: "Point", coordinates: [7, 8] } },
                { cells: new Map(), geometry: null },
            ],
        });
        expect(
            table.rows.map((r) => (r.geometry as { coordinates: number[] }).coordinates)
        ).toEqual([
            [2, 2],
            [1, 1],
            [7, 8],
        ]);
        expect(report).toEqual({ dropped: 1 });
    });
});

describe("numbers written as numbers", () => {
    it("types a column whose every filled cell is a number, and keeps codes as text", () => {
        const table = readCsv("code;dep;mw;year;note\n01001;75;12,5;2020;a\n2A004;69;3;;4\n");
        const { table: typed, numbers } = typedColumns(table, []);
        expect(numbers).toEqual(["dep", "mw", "year"]);
        expect(cellsOf(typed.rows)).toEqual([
            { code: "01001", dep: 75, mw: 12.5, year: 2020, note: "a" },
            { code: "2A004", dep: 69, mw: 3, year: null, note: "4" },
        ]);
    });

    it("keeps as text a column the call names, a leading zero, and a number past exactness", () => {
        const table = readCsv("dep;zip;big;sign\n75;01;12345678901234567890;+5\n69;02;1;3\n");
        const { numbers } = typedColumns(table, ["dep"]);
        expect(numbers).toEqual([]);
    });

    it("writes the numbers of a CSV as numbers in a GeoJSON, and says which columns", async () => {
        const out = await prepareData(
            root,
            {
                url: URL_CSV,
                steps: [{ op: "points", latitude: "lat", longitude: "lon" }],
                output: "p.geojson",
            },
            fakeFetcher({
                [URL_CSV]: { body: "code;lat;lon;mw\n01;5.1;-52.6;120\n02;5.2;-52.7;80\n" },
            })
        );
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: { numbers: ["lat", "lon", "mw"] },
        });
        const doc = JSON.parse(await readFile(join(root, "_prepared", "p.geojson"), "utf8")) as {
            features: Array<{ properties: Record<string, unknown> }>;
        };
        expect(doc.features[0]?.properties).toEqual({ code: "01", lat: 5.1, lon: -52.6, mw: 120 });
    });

    it("leaves a CSV output as text, and a column named in text", async () => {
        const fetch = fakeFetcher({ [URL_CSV]: { body: "code;lat;lon;mw\n1;5.1;-52.6;120\n" } });
        const out = await prepareData(
            root,
            {
                url: URL_CSV,
                steps: [{ op: "points", latitude: "lat", longitude: "lon" }],
                output: "q.geojson",
                text: ["code"],
            },
            fetch
        );
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
        const doc = JSON.parse(await readFile(join(root, "_prepared", "q.geojson"), "utf8")) as {
            features: Array<{ properties: Record<string, unknown> }>;
        };
        expect(doc.features[0]?.properties.code).toBe("1");
        const csv = await prepareData(root, { url: URL_CSV, steps: [], output: "q.csv" }, fetch);
        expect((csv as { data: Record<string, unknown> }).data.numbers).toBeUndefined();
    });
});

describe("the row ceiling counts what the filters keep", () => {
    const big = (): string => {
        const lines = ["dep;v"];
        for (let i = 0; i < MAX_ROWS + 50; i++) lines.push(`${i % 100};${i}`);
        return lines.join("\n");
    };

    it("reads a table past the ceiling when its first steps filter it under", async () => {
        const out = await prepareData(
            root,
            {
                url: URL_CSV,
                steps: [
                    { op: "filter", column: "dep", equals: "7" },
                    { op: "filter", column: "v", max: 1000 },
                    { op: "keep", columns: ["v"] },
                ],
                output: "f.csv",
            },
            fakeFetcher({ [URL_CSV]: { body: big() } })
        );
        expect(out, JSON.stringify(out).slice(0, 400)).toMatchObject({
            ok: true,
            data: {
                rows: 10,
                steps: [
                    { op: "filter", rows: 2001, kept: 2001, dropped: MAX_ROWS + 50 - 2001 },
                    { op: "filter", rows: 10, kept: 10, dropped: 1991 },
                    { op: "keep", rows: 10 },
                ],
            },
        });
    });

    it("still refuses a table its filters leave past the ceiling, or that has none", async () => {
        const fetch = fakeFetcher({ [URL_CSV]: { body: big() } });
        const none = await prepareData(root, { url: URL_CSV, steps: [], output: "g.csv" }, fetch);
        expect(none).toMatchObject({ ok: false, code: "too-many-rows" });
        const wide = await prepareData(
            root,
            {
                url: URL_CSV,
                steps: [{ op: "filter", column: "v", min: 0 }],
                output: "g.csv",
            },
            fetch
        );
        expect(wide).toMatchObject({ ok: false, code: "too-many-rows" });
    });

    it("names an unknown column of a first filter, and counts skipped rows first", async () => {
        const fetch = fakeFetcher({ [URL_CSV]: { body: "a;b\nunit;unit\n1;x\n2;y\n" } });
        const bad = await prepareData(
            root,
            { url: URL_CSV, steps: [{ op: "filter", column: "zz", equals: "1" }], output: "h.csv" },
            fetch
        );
        expect(bad).toMatchObject({ ok: false, code: "unknown-column" });
        const out = await prepareData(
            root,
            {
                url: URL_CSV,
                skipRows: 1,
                steps: [{ op: "filter", column: "a", equals: "unit", not: true }],
                output: "h.csv",
            },
            fetch
        );
        expect(out).toMatchObject({
            ok: true,
            data: { rows: 2, steps: [{ kept: 2, dropped: 0 }] },
        });
    });
});

describe("a CSV a spreadsheet opens", () => {
    it("writes a cell that would run as a formula behind an apostrophe, numbers untouched", () => {
        const table = {
            columns: ["=cmd", "v"],
            rows: [
                {
                    cells: new Map<string, string | number>([
                        ["=cmd", "=1+1"],
                        ["v", "-5"],
                    ]),
                },
                {
                    cells: new Map<string, string | number>([
                        ["=cmd", "@SUM(A1)"],
                        ["v", "+3,2"],
                    ]),
                },
                {
                    cells: new Map<string, string | number>([
                        ["=cmd", "-cmd|x"],
                        ["v", -7],
                    ]),
                },
                {
                    cells: new Map<string, string | number>([
                        ["=cmd", "\tx"],
                        ["v", "plain"],
                    ]),
                },
            ],
        };
        expect(writeCsv(table).split("\r\n")).toEqual([
            "'=cmd,v",
            "'=1+1,-5",
            '\'@SUM(A1),"+3,2"',
            "'-cmd|x,-7",
            "'\tx,plain",
            "",
        ]);
    });
});
