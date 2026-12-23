import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { strToU8, zipSync } from "fflate";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { readJsonTable } from "../data/api-json.js";
import { PrepareError, type Table } from "../data/data-table.js";
import { inspectSource } from "../tools/inspect-source.js";
import { prepareData } from "../tools/prepare-data.js";
import { fakeFetcher, tempRoot } from "./helpers.js";

/** The prepare error a call throws, so that its code can be read. */
function thrown(call: () => unknown): PrepareError {
    try {
        call();
    } catch (err) {
        if (err instanceof PrepareError) return err;
        throw err;
    }
    throw new Error("expected a PrepareError");
}

/** The rows of a table as plain objects, for comparison. */
function plain(table: Table): Record<string, unknown>[] {
    return table.rows.map((row) => Object.fromEntries(row.cells));
}

/** A reduced Eurostat answer: heating degree days, two countries, two years, sparse values. */
const EUROSTAT = {
    version: "2.0",
    class: "dataset",
    label: "Heating degree days",
    id: ["freq", "indic_nrg", "geo", "time"],
    size: [1, 1, 2, 2],
    dimension: {
        freq: { category: { index: { A: 0 }, label: { A: "Annual" } } },
        indic_nrg: { category: { index: { HDD: 0 } } },
        geo: { category: { index: { FR: 0, DE: 1 }, label: { FR: "France", DE: "Germany" } } },
        time: { category: { index: ["2020", "2021"] } },
    },
    value: { "0": 2010.5, "1": 2205.1, "3": 3100 },
    status: { "1": "p" },
};

describe("JSON-stat", () => {
    it("reads a sparse cube as a long table, the last dimension fastest", () => {
        const { table, shape } = readJsonTable(JSON.stringify(EUROSTAT));
        expect(shape).toBe("json-stat");
        expect(table.columns).toEqual([
            "freq",
            "freq_label",
            "indic_nrg",
            "geo",
            "geo_label",
            "time",
            "value",
        ]);
        expect(plain(table).map((r) => [r["geo"], r["geo_label"], r["time"], r["value"]])).toEqual([
            ["FR", "France", "2020", 2010.5],
            ["FR", "France", "2021", 2205.1],
            ["DE", "Germany", "2021", 3100],
        ]);
    });

    it("reads a dense value list, nulls dropped", () => {
        const dense = { ...EUROSTAT, value: [1, null, 3, 4] };
        expect(plain(readJsonTable(JSON.stringify(dense)).table).map((r) => r["value"])).toEqual([
            1, 3, 4,
        ]);
    });

    it("refuses a declared cube past the cell ceiling before allocating it", () => {
        const huge = { ...EUROSTAT, size: [1, 1, 100_000, 100_000] };
        expect(thrown(() => readJsonTable(JSON.stringify(huge))).code).toBe("too-many-cells");
    });

    it("refuses sizes, categories and positions that disagree", () => {
        const codes = (doc: unknown) => thrown(() => readJsonTable(JSON.stringify(doc))).code;
        expect(codes({ ...EUROSTAT, size: [1, 1, 3, 2] })).toBe("bad-json-stat");
        expect(codes({ ...EUROSTAT, value: { "9": 1 } })).toBe("bad-json-stat");
        expect(codes({ ...EUROSTAT, value: [1, 2] })).toBe("bad-json-stat");
        expect(codes({ ...EUROSTAT, size: [1, 1, 2, -2] })).toBe("bad-json-stat");
        const twice = structuredClone(EUROSTAT);
        twice.dimension.geo.category.index = { FR: 0, DE: 0 };
        expect(codes(twice)).toBe("bad-json-stat");
    });

    it("refuses a dimension named like a reserved key, its name in details only", () => {
        const doc = JSON.stringify(EUROSTAT).replaceAll('"geo"', '"__proto__"');
        const err = thrown(() => readJsonTable(doc));
        expect(err.code).toBe("bad-column-name");
        expect(err.message).not.toContain("__proto__");
    });
});

describe("the JSON of an API", () => {
    it("reads Data Fair results, a point as a column", () => {
        const doc = {
            total: 2,
            results: [
                { commune: "Saint-Denis", conso: 12.5, _geopoint: "-20.9,55.4" },
                { commune: "Le Port", conso: 3 },
            ],
        };
        const { table, shape } = readJsonTable(JSON.stringify(doc));
        expect(shape).toBe("records");
        expect(table.columns).toEqual(["commune", "conso", "_geopoint"]);
        expect(plain(table)[1]).toEqual({ commune: "Le Port", conso: 3 });
    });

    it("reads the World Bank's [page, rows], nested objects as dotted columns", () => {
        const doc = [
            { page: 1, pages: 1 },
            [{ country: { id: "FR", value: "France" }, date: "2023", value: 68.2 }],
        ];
        expect(plain(readJsonTable(JSON.stringify(doc)).table)).toEqual([
            { "country.id": "FR", "country.value": "France", date: "2023", value: 68.2 },
        ]);
    });

    it("flattens Melodi observations, deeper levels kept as JSON text, reserved keys dropped", () => {
        const obs = {
            dimensions: { GEO: "COM-97411", TIME_PERIOD: "2021" },
            measures: { OBS_VALUE_NIVEAU: { value: 155_000 } },
            deep: { a: { b: { c: { d: 1 } } } },
            list: [1, 2],
            __proto__x: 1,
        };
        const text = JSON.stringify({ observations: [obs] }).replace('"__proto__x"', '"__proto__"');
        const [row] = plain(readJsonTable(text).table);
        expect(row).toEqual({
            "dimensions.GEO": "COM-97411",
            "dimensions.TIME_PERIOD": "2021",
            "measures.OBS_VALUE_NIVEAU.value": 155_000,
            "deep.a.b.c": '{"d":1}',
            list: "[1,2]",
        });
    });

    it("refuses JSON holding no table, its keys in details", () => {
        const err = thrown(() => readJsonTable('{"message":"ok","count":3}'));
        expect(err.code).toBe("not-geojson");
        expect(err.details).toEqual({
            shape: { type: "object", keys: ["message", "count"], keyCount: 2 },
        });
    });
});

describe("prepare_data and inspect_source on JSON and GTFS", () => {
    let root: string;
    let cleanup: () => Promise<void>;
    beforeEach(async () => {
        ({ root, cleanup } = await tempRoot());
    });
    afterEach(() => cleanup());

    it("pivots a JSON-stat answer wide", async () => {
        const url = "https://stat.test/nrg_chdd_a.json";
        const out = await prepareData(
            root,
            {
                url,
                steps: [
                    { op: "pivot", index: "geo", columns: "time", values: "value", prefix: "hdd_" },
                ],
                output: "hdd.csv",
            },
            fakeFetcher({ [url]: { body: JSON.stringify(EUROSTAT) } })
        );
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true, data: { rows: 2 } });
        const csv = await readFile(join(root, "_prepared", "hdd.csv"), "utf8");
        expect(csv.split(/\r?\n/)[0]).toBe("geo,hdd_2020,hdd_2021");
    });

    it("reads a GTFS: stops as points, shapes as lines ordered by sequence", async () => {
        const url = "https://bus.test/gtfs.zip";
        const zip = zipSync({
            "agency.txt": strToU8("agency_id,agency_name\nA,Bus\n"),
            "stops.txt": strToU8(
                "stop_id,stop_name,stop_lat,stop_lon\nS1,Gare,4.93,-52.33\nS2,Port,4.94,-52.31\n"
            ),
            "shapes.txt": strToU8(
                "shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\nL1,4.95,-52.30,10\nL1,4.93,-52.33,2\nL1,4.94,-52.31,9\nL2,4.90,-52.30,1\n"
            ),
        });
        const fetcher = fakeFetcher({ [url]: { body: zip } });
        const stops = await prepareData(
            root,
            {
                url,
                entry: "stops.txt",
                steps: [{ op: "points", latitude: "stop_lat", longitude: "stop_lon" }],
                output: "stops.geojson",
            },
            fetcher
        );
        expect(stops, JSON.stringify(stops)).toMatchObject({ ok: true, data: { rows: 2 } });
        const shapes = await prepareData(
            root,
            {
                url,
                entry: "shapes.txt",
                steps: [
                    { op: "points", latitude: "shape_pt_lat", longitude: "shape_pt_lon" },
                    { op: "track", by: "shape_id", order: "shape_pt_sequence" },
                ],
                output: "shapes.geojson",
            },
            fetcher
        );
        expect(shapes, JSON.stringify(shapes)).toMatchObject({ ok: true, data: { rows: 1 } });
        const written = JSON.parse(
            await readFile(join(root, "_prepared", "shapes.geojson"), "utf8")
        );
        expect(written.features[0].geometry.coordinates).toEqual([
            [-52.33, 4.93],
            [-52.31, 4.94],
            [-52.3, 4.95],
        ]);
    });

    it("inspect_source lists an API's columns and a few values", async () => {
        const url = "https://api.test/observations";
        const body = JSON.stringify({
            observations: [
                {
                    dimensions: { GEO: "COM-97411" },
                    measures: { OBS_VALUE_NIVEAU: { value: 155000 } },
                },
                {
                    dimensions: { GEO: "COM-97415" },
                    measures: { OBS_VALUE_NIVEAU: { value: 80000 } },
                },
            ],
        });
        const out = await inspectSource(url, fakeFetcher({ [url]: { body } }));
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: {
                format: "json",
                content: {
                    shape: "records",
                    rows: 2,
                    columns: [
                        {
                            name: "dimensions.GEO",
                            type: "string",
                            samples: ["COM-97411", "COM-97415"],
                        },
                        { name: "measures.OBS_VALUE_NIVEAU.value", type: "integer" },
                    ],
                },
            },
        });
    });

    it("inspect_source says too large, not unreadable, of a stream past its reading", async () => {
        const url = "https://export.test/whc001.geojson";
        const head = '{"type":"FeatureCollection","features":[';
        const body = head + '{"type":"Feature","properties":{},"geometry":null},'.repeat(150_000);
        const out = await inspectSource(url, fakeFetcher({ [url]: { body } }));
        expect(out).toMatchObject({
            ok: true,
            data: { format: "geojson", content: { note: expect.stringMatching(/^too large/) } },
        });
    });
});
