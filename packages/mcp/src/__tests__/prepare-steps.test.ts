import { afterEach, describe, expect, it, vi } from "vitest";

import { coverage, tableKeys } from "../data/coverage.js";
import { aggregate } from "../data/steps-groups.js";
import {
    PrepareRefusal,
    derive,
    join,
    keep,
    pairPoints,
    points,
    rename,
    stepSchema,
    wktPoints,
} from "../data/steps.js";
import {
    MAX_CELLS,
    MAX_COLUMNS,
    MAX_DEPTH,
    MAX_ROWS,
    PrepareError,
    type Row,
    numberOf,
    readCsv,
    readGeoJson,
    writeCsv,
    writeGeoJson,
} from "../data/data-table.js";

const CSV = "code;pop;chom\n01;1000;80\n02;500;\n01;200;20\n";

/** The prepare error a call throws, so that its details can be read. */
function thrown(call: () => unknown): PrepareError {
    try {
        call();
    } catch (err) {
        if (err instanceof PrepareError) return err;
        throw err;
    }
    throw new Error("expected a PrepareError");
}

describe("tables", () => {
    it("reads a CSV, separator detected, every cell a string", () => {
        const t = readCsv(CSV);
        expect(t.columns).toEqual(["code", "pop", "chom"]);
        expect(Object.fromEntries(t.rows[0]?.cells ?? [])).toMatchObject({
            code: "01",
            pop: "1000",
        });
    });

    it("keeps a column named twice once, reading its last cell", () => {
        const t = readCsv("a,b,a\n1,2,3\n");
        expect(t.columns).toEqual(["a", "b"]);
        expect(Object.fromEntries(t.rows[0]?.cells ?? [])).toEqual({ a: "3", b: "2" });
        expect(writeCsv(t)).toBe("a,b\r\n3,2\r\n");
    });

    it("writes an empty table as its header alone, which reads back empty", () => {
        const t = readCsv("a,b\n");
        expect(writeCsv(t)).toBe("a,b\r\n");
        expect(readCsv(writeCsv(t)).rows).toHaveLength(0);
    });

    it("refuses a CSV whose header names no usable column", () => {
        expect(refusalCode(() => readCsv("__proto__,,\n1,2,3\n"))).toBe("empty");
    });

    it("drops a column named like a prototype key", () => {
        const t = readCsv("__proto__,a\n1,2\n");
        expect(t.columns).toEqual(["a"]);
    });

    it("refuses more rows than the ceiling", () => {
        const big = `a\n${"1\n".repeat(MAX_ROWS + 1)}`;
        expect(() => readCsv(big)).toThrow(/more than/);
    });

    it("reads GeoJSON properties as columns, keeping each geometry", () => {
        const t = readGeoJson(
            JSON.stringify({
                type: "FeatureCollection",
                features: [
                    {
                        type: "Feature",
                        properties: { a: 1, b: { x: 1 } },
                        geometry: { type: "Point", coordinates: [1, 2] },
                    },
                ],
            })
        );
        expect(t.columns).toEqual(["a", "b"]);
        expect(Object.fromEntries(t.rows[0]?.cells ?? [])).toEqual({ a: 1, b: '{"x":1}' });
        expect(t.rows[0]?.geometry).toEqual({ type: "Point", coordinates: [1, 2] });
    });

    it("refuses a JSON that is not a feature collection, saying its shape and never its values", () => {
        expect(() => readGeoJson("[1]")).toThrow(/feature collection/);
        expect(() => readGeoJson("{")).toThrow(/not JSON/);
        // A paginated API answer: an array of a page header and the rows, as the World Bank serves.
        expect(() => readGeoJson('[{"page":1},[{"value":"secret-cell"}]]')).toThrow(
            /^not a table: .*\(see details\.shape\).*ask the source for a CSV export$/
        );
        expect(thrown(() => readGeoJson('[{"page":1},[{"value":"secret-cell"}]]')).details).toEqual(
            { shape: { type: "array", items: 2 } }
        );
        expect(thrown(() => readGeoJson('{"data":[],"meta":{}}')).details).toEqual({
            shape: { type: "object", keys: ["data", "meta"], keyCount: 2 },
        });
        expect(() => readGeoJson('[{"value":"secret-cell"}]')).not.toThrow(/secret-cell/);
    });

    it("reads numbers with a point or a comma, and nothing else", () => {
        expect(numberOf("1,5")).toBe(1.5);
        expect(numberOf(" 1 000 ")).toBe(1000);
        expect(numberOf("0x10")).toBeNull();
        expect(numberOf("")).toBeNull();
        expect(numberOf(3)).toBe(3);
    });

    it("refuses to write GeoJSON from rows without geometry", () => {
        expect(() => writeGeoJson(readCsv(CSV))).toThrow(/points step/);
    });

    it("writes a CSV back, header first", () => {
        expect(writeCsv(keep(readCsv(CSV), ["code"]))).toBe("code\r\n01\r\n02\r\n01\r\n");
    });
});

/** The code of the PrepareError a call throws; fails when it throws anything else. */
function refusalCode(call: () => unknown): string {
    try {
        call();
    } catch (err) {
        expect(err).toBeInstanceOf(PrepareError);
        return (err as PrepareError).code;
    }
    throw new Error("no refusal");
}

describe("tables a small file blows up", () => {
    const header = (n: number): string => Array.from({ length: n }, (_, i) => `c${i}`).join(",");

    it("refuses a CSV header wider than the column ceiling, before any row is built", () => {
        // Each row gave every column a cell: 1 MB of header and rows of one cell ran out of memory.
        const text = `${header(MAX_COLUMNS + 1)}\n${"x\n".repeat(50_000)}`;
        expect(refusalCode(() => readCsv(text))).toBe("too-many-columns");
    });

    it("refuses a CSV spanning more cells than the ceiling, rows times columns", () => {
        const columns = 500;
        const text = `${header(columns)}\n${"x\n".repeat(MAX_CELLS / columns + 1)}`;
        expect(refusalCode(() => readCsv(text))).toBe("too-many-cells");
    });

    it("refuses a CSV of more separators than a table may hold, before parsing a row", () => {
        expect(refusalCode(() => readCsv(`${",".repeat(2 * MAX_CELLS + 1)}\nx\n`))).toBe(
            "too-many-cells"
        );
    });

    it("keeps only the cells a CSV row has; a missing one is written empty or null", () => {
        const table = readCsv("a,b,c\n1\n2,3\n");
        expect([...(table.rows[0]?.cells.keys() ?? [])]).toEqual(["a"]);
        expect(writeCsv(table)).toBe("a,b,c\r\n1,,\r\n2,3,\r\n");
        const located = {
            columns: table.columns,
            rows: table.rows.map((r) => ({ cells: r.cells, geometry: null })),
        };
        const written = JSON.parse(writeGeoJson(located)) as {
            features: { properties: Record<string, unknown> }[];
        };
        expect(written.features[0]?.properties).toEqual({ a: "1", b: null, c: null });
    });

    it("refuses GeoJSON features whose properties bear more names than the column ceiling", () => {
        // 40,000 features with one property each, all named apart, ran out of memory on writing.
        const features = Array.from({ length: MAX_COLUMNS + 1 }, (_, i) => ({
            type: "Feature",
            properties: { [`k${i}`]: 1 },
            geometry: null,
        }));
        const text = JSON.stringify({ type: "FeatureCollection", features });
        expect(refusalCode(() => readGeoJson(text))).toBe("too-many-columns");
    });

    it("refuses GeoJSON nested deeper than the ceiling, where a million levels broke the stack", () => {
        const deep = "[".repeat(1_000_000) + "]".repeat(1_000_000);
        const text = `{"type":"FeatureCollection","features":[{"type":"Feature","properties":{"p":${deep}},"geometry":null}]}`;
        expect(refusalCode(() => readGeoJson(text))).toBe("too-deep");
        // Nesting up to the ceiling stays readable: a feature collection is shallow.
        const shallow = "[".repeat(MAX_DEPTH - 4) + "]".repeat(MAX_DEPTH - 4);
        const ok = `{"type":"FeatureCollection","features":[{"type":"Feature","properties":{"p":${shallow}},"geometry":null}]}`;
        expect(readGeoJson(ok).rows).toHaveLength(1);
    });

    describe("a JSON document measured before it is parsed", () => {
        // The parser stands in for one that would build the document: reaching it is the failure,
        // and the real one would take gigabytes on these documents.
        const parsing = (): ReturnType<typeof vi.spyOn> =>
            vi.spyOn(JSON, "parse").mockImplementation(() => {
                throw new Error("parsed");
            });
        const collection = (features: string): string =>
            `{"type":"FeatureCollection","features":${features}}`;

        afterEach(() => {
            vi.restoreAllMocks();
        });

        it("refuses fifty megabytes of opening brackets, a gzip of kilobytes, without parsing", () => {
            const parse = parsing();
            const text = collection("[".repeat(50 * 1024 * 1024));
            expect(refusalCode(() => readGeoJson(text))).toBe("too-deep");
            expect(parse).not.toHaveBeenCalled();
        });

        it("refuses more arrays and objects than a table may hold, without parsing", () => {
            const parse = parsing();
            // Shallow and far under the comma ceiling: only the count of objects refuses it.
            const text = collection(`[${"{}".repeat(MAX_CELLS + 1)}]`);
            expect(refusalCode(() => readGeoJson(text))).toBe("too-many-cells");
            expect(parse).not.toHaveBeenCalled();
        });

        it("refuses more commas than a table may hold, without parsing", () => {
            const parse = parsing();
            const text = collection(`[${"0,".repeat(2 * MAX_CELLS)}0]`);
            expect(refusalCode(() => readGeoJson(text))).toBe("too-many-cells");
            expect(parse).not.toHaveBeenCalled();
        });

        it("does not count what a string says, escaped quotes and backslashes included", () => {
            const brackets = "[{,".repeat(MAX_DEPTH + 1);
            const feature = {
                type: "Feature",
                properties: { a: `\\"${brackets}`, b: "ends in a backslash\\", c: brackets },
                geometry: null,
            };
            const table = readGeoJson(
                JSON.stringify({ type: "FeatureCollection", features: [feature] })
            );
            expect(table.columns).toEqual(["a", "b", "c"]);
        });
    });

    it("leaves a join's coverage unknown when its table is past a ceiling, without failing", async () => {
        const bytes = new TextEncoder().encode(`${header(MAX_COLUMNS + 1)}\n${"x\n".repeat(10)}`);
        const fetch = () => Promise.reject(new Error("no network here"));
        const codes = await tableKeys(bytes, "c0", fetch);
        expect(codes).toBeNull();
        expect(coverage(new Set(["a"]), codes)).toMatchObject({ measured: false });
    });

    it("refuses to write a table past the column or the cell ceiling", () => {
        const wide = { columns: header(MAX_COLUMNS + 1).split(","), rows: [] as Row[] };
        expect(refusalCode(() => writeCsv(wide))).toBe("too-many-columns");
        expect(refusalCode(() => writeGeoJson(wide))).toBe("too-many-columns");
        const columns = header(MAX_COLUMNS).split(",");
        const rows: Row[] = Array.from({ length: MAX_CELLS / MAX_COLUMNS + 1 }, () => ({
            cells: new Map(),
            geometry: null,
        }));
        expect(refusalCode(() => writeCsv({ columns, rows }))).toBe("too-many-cells");
        expect(refusalCode(() => writeGeoJson({ columns, rows }))).toBe("too-many-cells");
    });
});

describe("steps", () => {
    it("keeps columns in order, and names the columns when one is unknown", () => {
        expect(keep(readCsv(CSV), ["pop", "code"]).columns).toEqual(["pop", "code"]);
        expect(() => keep(readCsv(CSV), ["nope"])).toThrow(/^a step names a column the table/);
        expect(thrown(() => keep(readCsv(CSV), ["nope"])).details).toEqual({
            column: "nope",
            columns: ["code", "pop", "chom"],
            columnCount: 3,
        });
    });

    it("derives a ratio, scaled, and counts the rows without a value", () => {
        const { table, report } = derive(readCsv(CSV), {
            op: "derive",
            name: "taux",
            kind: "ratio",
            of: ["chom", "pop"],
            scale: 100,
        });
        expect(table.rows.map((r) => r.cells.get("taux"))).toEqual([8, null, 10]);
        expect(report).toEqual({ empty: 1 });
    });

    it("🔴 a ratio above the million keeps its units", () => {
        const { table } = derive(readCsv("a;b\n3703704;3\n1;3\n"), {
            op: "derive",
            name: "r",
            kind: "ratio",
            of: ["a", "b"],
        });
        expect(table.rows.map((row) => row.cells.get("r"))).toEqual([1_234_568, 0.333333]);
    });

    it("derives a sum, and refuses a ratio of three columns", () => {
        const { table } = derive(readCsv(CSV), {
            op: "derive",
            name: "s",
            kind: "sum",
            of: ["pop", "chom"],
        });
        expect(table.rows[0]?.cells.get("s")).toBe(1080);
        expect(() =>
            derive(readCsv(CSV), {
                op: "derive",
                name: "r",
                kind: "ratio",
                of: ["pop", "chom", "code"],
            })
        ).toThrow(/numerator/);
    });

    it("aggregates by a key, summing", () => {
        const t = aggregate(readCsv(CSV), { op: "aggregate", by: "code", sum: ["pop", "chom"] });
        expect(t.rows.map((r) => Object.fromEntries(r.cells))).toEqual([
            { code: "01", pop: 1200, chom: 100 },
            { code: "02", pop: 500, chom: 0 },
        ]);
    });

    it("turns coordinates into points, dropping the invalid ones", () => {
        const t = readCsv("lat,lon\n5,-52\n95,0\n,1\n");
        const { table, report } = points(t, "lat", "lon");
        expect(table.rows[0]?.geometry).toEqual({ type: "Point", coordinates: [-52, 5] });
        expect(report).toEqual({ kept: 1, dropped: 2 });
    });

    it("turns WKT points into points, dropping what is not a point in degrees", () => {
        const t = readCsv(
            [
                "id;geom",
                "a;POINT(-52.65 5.16)",
                'b;"SRID=4326;POINT Z (2.35 48.85 35)"',
                "c;point( 1.5   43 )",
                "d;LINESTRING(0 0, 1 1)",
                "e;POINT(700000 6600000)",
                "f;",
            ].join("\n"),
            ";"
        );
        const { table, report } = wktPoints(t, "geom");
        expect(table.rows.map((r) => r.geometry)).toEqual([
            { type: "Point", coordinates: [-52.65, 5.16] },
            { type: "Point", coordinates: [2.35, 48.85] },
            { type: "Point", coordinates: [1.5, 43] },
        ]);
        expect(report).toEqual({ kept: 3, dropped: 3 });
        expect(thrown(() => wktPoints(t, "nope")).details).toMatchObject({ column: "nope" });
    });

    it("turns [longitude, latitude] pairs into points, as France's charging-point schema writes them", () => {
        const t = readCsv(
            [
                "id;coordonneesXY",
                'a;"[0.96140168594856, 43.101933508937]"',
                'b;"-52.65,5.16"',
                'c;"[43.1, 200]"',
                "d;[1e3, 2]",
                'e;"[1, 2, 3]"',
                "f;",
            ].join("\n"),
            ";"
        );
        const { table, report } = pairPoints(t, "coordonneesXY");
        expect(table.rows.map((r) => r.geometry)).toEqual([
            { type: "Point", coordinates: [0.96140168594856, 43.101933508937] },
            { type: "Point", coordinates: [-52.65, 5.16] },
        ]);
        expect(report).toEqual({ kept: 2, dropped: 4 });
    });

    it("reads a long hostile WKT cell in linear time", () => {
        const cell = `POINT(${"1 ".repeat(50_000)}`;
        const t = readCsv(`geom\n"${cell}"\n`);
        const start = performance.now();
        expect(wktPoints(t, "geom").report).toEqual({ kept: 0, dropped: 1 });
        expect(performance.now() - start).toBeLessThan(200);
    });

    it("joins a second table by a key, every row kept, and reports the matches", () => {
        const other = readCsv("insee,nom\n01,Ain\n03,Allier\n");
        const { table, report } = join(readCsv(CSV), other, { left: "code", right: "insee" });
        expect(table.rows.map((r) => r.cells.get("nom"))).toEqual(["Ain", null, "Ain"]);
        expect(report).toEqual({ matched: 2, unmatched: 1 });
    });

    it("refuses a join that would overwrite a column, and names the rename step", () => {
        const other = readCsv("code2,pop\n01,1\n");
        let refusal: unknown;
        try {
            join(readCsv(CSV), other, { left: "code", right: "code2" });
        } catch (err) {
            refusal = err;
        }
        // The column is the downloaded table's text: beside the sentence, never inside it.
        expect(refusal).toBeInstanceOf(PrepareRefusal);
        expect((refusal as PrepareRefusal).message).toMatch(/rename it first \(a rename step\)/);
        expect((refusal as PrepareRefusal).message).not.toContain("pop");
        expect((refusal as PrepareRefusal).details).toEqual({ column: "pop" });
    });

    it("renames a column in place, so that two tables sharing a name can join", () => {
        const other = readCsv("code2,pop\n01,1\n");
        const renamed = rename(readCsv(CSV), "pop", "pop_totale");
        expect(renamed.columns).toEqual(["code", "pop_totale", "chom"]);
        expect(renamed.rows[0]?.cells.get("pop_totale")).toBe("1000");
        const { table } = join(renamed, other, { left: "code", right: "code2" });
        expect(table.columns).toEqual(["code", "pop_totale", "chom", "pop"]);
        const exists = thrown(() => rename(readCsv(CSV), "pop", "chom"));
        expect(exists.code).toBe("column-exists");
        expect(exists.message).not.toContain("chom");
        expect(exists.details).toMatchObject({ column: "chom" });
        expect(thrown(() => rename(readCsv(CSV), "nope", "x")).details).toMatchObject({
            column: "nope",
        });
        expect(stepSchema.safeParse({ op: "rename", column: "a", to: "__proto__" }).success).toBe(
            false
        );
    });

    it("sums exactly: a count is not rounded to a map's precision, at any step", () => {
        const rows = Array.from(
            { length: 10_000 },
            (_, i) => `${i % 2 === 0 ? "a" : "b"};1234567;0.1`
        );
        const t = aggregate(readCsv(["k;n;d", ...rows].join("\n")), {
            op: "aggregate",
            by: "k",
            sum: ["n", "d"],
        });
        expect(t.rows.map((r) => [r.cells.get("n"), r.cells.get("d")])).toEqual([
            [6_172_835_000, 500],
            [6_172_835_000, 500],
        ]);
        const d = derive(readCsv("x;y\n123456789;1\n0.1;0.2"), {
            op: "derive",
            name: "s",
            kind: "sum",
            of: ["x", "y"],
        });
        expect(d.table.rows.map((r) => r.cells.get("s"))).toEqual([123_456_790, 0.3]);
    });

    it("refuses a column named as an object's prototype", () => {
        for (const name of ["__proto__", "constructor", "prototype"]) {
            const step = { op: "derive", name, kind: "sum", of: ["a", "b"] };
            expect(stepSchema.safeParse(step).success, name).toBe(false);
        }
    });
});
