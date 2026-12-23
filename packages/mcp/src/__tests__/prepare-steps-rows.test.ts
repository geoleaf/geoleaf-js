import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { MAX_COLUMNS, PrepareError, readCsv } from "../data/data-table.js";
import { PrepareRefusal, stepSchema } from "../data/steps.js";
import { extract, filter, pivot } from "../data/steps-rows.js";
import { prepareData } from "../tools/prepare-data.js";
import { fakeFetcher, tempRoot } from "./helpers.js";

/** The prepare error a call throws, so that its code and details can be read. */
function thrown(call: () => unknown): PrepareError {
    try {
        call();
    } catch (err) {
        if (err instanceof PrepareError) return err;
        throw err;
    }
    throw new Error("expected a PrepareError");
}

/** The values of one column, in row order. */
function columnOf(table: ReturnType<typeof readCsv>, name: string): unknown[] {
    return table.rows.map((r) => r.cells.get(name));
}

// A slice of Gaspar's national file: one row per natural-disaster decree and town.
const GASPAR = readCsv(
    "cod_commune;lib_risque;num_risque\n97411;Inondations;1\n75056;Inondations;1\n97302;Mouvement de terrain;2\n97411;Cyclone;3\n"
);

describe("filter", () => {
    it("keeps the rows whose cell is a value, text or number alike", () => {
        const { table, report } = filter(GASPAR, {
            op: "filter",
            column: "cod_commune",
            equals: 97411,
        });
        expect(columnOf(table, "lib_risque")).toEqual(["Inondations", "Cyclone"]);
        expect(report).toEqual({ kept: 2, dropped: 2 });
    });

    it("keeps the rows whose cell is one of a list, or drops them with not", () => {
        const step = {
            op: "filter" as const,
            column: "cod_commune",
            in: ["97411", "97302"],
        };
        expect(columnOf(filter(GASPAR, step).table, "cod_commune")).toEqual([
            "97411",
            "97302",
            "97411",
        ]);
        expect(columnOf(filter(GASPAR, { ...step, not: true }).table, "cod_commune")).toEqual([
            "75056",
        ]);
    });

    it("keeps a range of numbers; a cell that is not a number is outside every range", () => {
        const t = readCsv("v\n1\n2,5\n\nn/a\n10\n", ";");
        expect(columnOf(filter(t, { op: "filter", column: "v", min: 2 }).table, "v")).toEqual([
            "2,5",
            "10",
        ]);
        expect(
            columnOf(filter(t, { op: "filter", column: "v", min: 1, max: 3 }).table, "v")
        ).toEqual(["1", "2,5"]);
    });

    it("refuses no test, two tests, or a range upside down", () => {
        const base = { op: "filter", column: "num_risque" } as const;
        expect(thrown(() => filter(GASPAR, base)).code).toBe("bad-step");
        expect(thrown(() => filter(GASPAR, { ...base, equals: 1, min: 0 })).code).toBe("bad-step");
        expect(thrown(() => filter(GASPAR, { ...base, min: 3, max: 1 })).code).toBe("bad-step");
        expect(thrown(() => filter(GASPAR, { ...base, column: "nope", equals: 1 })).code).toBe(
            "unknown-column"
        );
    });

    it("takes at most a thousand values, at the schema", () => {
        const many = Array.from({ length: 1001 }, (_, i) => String(i));
        expect(stepSchema.safeParse({ op: "filter", column: "c", in: many }).success).toBe(false);
    });
});

describe("extract", () => {
    const AIRPORTS = readCsv("rep_airp;pax\nFR_LFPG;67000000\nFR_LFML;10000000\nLFBO;8000000\n");

    it("keeps what follows a separator, and leaves a cell without it whole", () => {
        const t = extract(AIRPORTS, { op: "extract", column: "rep_airp", after: "_" });
        expect(columnOf(t, "rep_airp")).toEqual(["LFPG", "LFML", "LFBO"]);
    });

    it("writes into a new column when asked, and refuses one the table has", () => {
        const t = extract(AIRPORTS, { op: "extract", column: "rep_airp", after: "_", to: "icao" });
        expect(t.columns).toEqual(["rep_airp", "pax", "icao"]);
        expect(columnOf(t, "rep_airp")[0]).toBe("FR_LFPG");
        const clash = thrown(() =>
            extract(AIRPORTS, { op: "extract", column: "rep_airp", after: "_", to: "pax" })
        );
        expect(clash).toBeInstanceOf(PrepareRefusal);
        expect(clash.code).toBe("column-exists");
    });

    it("slices, then pads with zeros: a town code read as a number keeps its leading zero", () => {
        const t = readCsv("code\n1001\n97411\n2A004\n");
        expect(columnOf(extract(t, { op: "extract", column: "code", pad: 5 }), "code")).toEqual([
            "01001",
            "97411",
            "2A004",
        ]);
        expect(
            columnOf(extract(t, { op: "extract", column: "code", from: 0, length: 2 }), "code")
        ).toEqual(["10", "97", "2A"]);
    });

    it("refuses an extract without a cut", () => {
        expect(thrown(() => extract(AIRPORTS, { op: "extract", column: "pax" })).code).toBe(
            "bad-step"
        );
    });
});

describe("pivot", () => {
    // Eurostat's SDMX-CSV: one row per country and year.
    const LONG = readCsv(
        "geo,TIME_PERIOD,OBS_VALUE\nFR,2021,1950.4\nDE,2021,3110\nFR,2005,2400\nDE,2005,3500,9\nFR,2021,1951\n,2021,7\n"
    );

    it("makes one row per place and one column per year, years in order, values as numbers", () => {
        const { table, report } = pivot(LONG, {
            op: "pivot",
            index: "geo",
            columns: "TIME_PERIOD",
            values: "OBS_VALUE",
            prefix: "y",
        });
        expect(table.columns).toEqual(["geo", "y2005", "y2021"]);
        expect(table.rows.map((r) => Object.fromEntries(r.cells))).toEqual([
            { geo: "FR", y2005: 2400, y2021: 1951 },
            { geo: "DE", y2005: 3500, y2021: 3110 },
        ]);
        // The row without a place is skipped; the second FR 2021 writes over the first.
        expect(report).toEqual({ columns: 2, skipped: 1, overwritten: 1 });
    });

    it("refuses a column name a value would make unsafe, and one that is the index's", () => {
        const proto = readCsv("k,c,v\na,__proto__,1\n");
        expect(
            thrown(() => pivot(proto, { op: "pivot", index: "k", columns: "c", values: "v" })).code
        ).toBe("bad-column-name");
        const self = readCsv("k,c,v\na,k,1\n");
        expect(
            thrown(() => pivot(self, { op: "pivot", index: "k", columns: "c", values: "v" })).code
        ).toBe("bad-column-name");
    });

    it("refuses more columns than a table may hold, before building a row", () => {
        const rows = Array.from({ length: MAX_COLUMNS + 1 }, (_, i) => `a,${i},1`).join("\n");
        const wide = readCsv(`k,c,v\n${rows}\n`);
        expect(
            thrown(() => pivot(wide, { op: "pivot", index: "k", columns: "c", values: "v" })).code
        ).toBe("too-many-columns");
    });
});

describe("prepare_data with the row steps", () => {
    let root: string;
    let cleanup: () => Promise<void>;
    beforeEach(async () => {
        ({ root, cleanup } = await tempRoot());
    });
    afterEach(() => cleanup());

    it("skips IBTrACS's row of units under the header before the steps read it", async () => {
        const url = "https://data.test/ibtracs.csv";
        const csv =
            "SID,ISO_TIME,LAT,LON,USA_WIND\n ,Year-Month-Day,degrees_north,degrees_east,kts\n2024A,2024-01-10 00:00:00,-20.1,55.2,90\n2024A,2024-01-10 06:00:00,-20.6,54.9,105\n";
        const out = await prepareData(
            root,
            {
                url,
                skipRows: 1,
                steps: [
                    { op: "filter", column: "USA_WIND", min: 100 },
                    { op: "points", latitude: "LAT", longitude: "LON" },
                ],
                output: "cyclones.geojson",
            },
            fakeFetcher({ [url]: { body: csv } })
        );
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: { rows: 1, steps: [{ op: "filter", kept: 1, dropped: 1 }, { op: "points" }] },
        });
        const geo = JSON.parse(await readFile(join(root, "_prepared", "cyclones.geojson"), "utf8"));
        expect(geo.features[0].geometry.coordinates).toEqual([54.9, -20.6]);
    });
});
