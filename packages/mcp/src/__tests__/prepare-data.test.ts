import { readFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { join } from "node:path";

import { strToU8, zipSync } from "fflate";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { MAX_FILE_BYTES } from "@geoleaf/profile-kit";

import { prepareData } from "../tools/prepare-data.js";
import { fakeFetcher, tempRoot } from "./helpers.js";

const URL_ZIP = "https://data.test/sites.zip";
const URL_CSV = "https://data.test/pop.csv";
const CSV =
    "code;nom;lat;lon;pop\n01;A;5,16;-52,65;1000\n02;B;5,2;-52,7;250\n01;A;5,16;-52,65;500\n";

let root: string;
let cleanup: () => Promise<void>;

beforeEach(async () => {
    ({ root, cleanup } = await tempRoot());
});
afterEach(() => cleanup());

describe("prepare_data", () => {
    it("opens a zip, takes its only table, aggregates, and writes a CSV under _prepared/", async () => {
        const zip = zipSync({ "readme.txt": strToU8("x"), "sites.csv": strToU8(CSV) });
        const out = await prepareData(
            root,
            {
                url: URL_ZIP,
                steps: [
                    { op: "aggregate", by: "code", sum: ["pop"] },
                    { op: "keep", columns: ["code", "pop"] },
                ],
                output: "sites.csv",
            },
            fakeFetcher({ [URL_ZIP]: { body: zip } })
        );
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true, data: { rows: 2 } });
        const text = await readFile(join(root, "_prepared", "sites.csv"), "utf8");
        expect(text.split(/\r?\n/).filter(Boolean)).toEqual(["code,pop", "01,1500", "02,250"]);
    });

    it("reads a table written in Windows-1252, writes it in UTF-8, and says so", async () => {
        const latin = Buffer.from(
            "nom;vocation\nPont Roux \u00e0 Keranvot;P\u00e9destre\n",
            "latin1"
        );
        const out = await prepareData(
            root,
            { url: URL_CSV, steps: [], output: "rando.csv" },
            fakeFetcher({ [URL_CSV]: { body: Uint8Array.from(latin) } })
        );
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: {
                sample: [{ nom: "Pont Roux à Keranvot", vocation: "Pédestre" }],
                encoding: "windows-1252",
            },
        });
        const text = await readFile(join(root, "_prepared", "rando.csv"), "utf8");
        expect(text).toContain("Pont Roux à Keranvot,Pédestre");
    });

    it("reads a series as one table, its opening filters applied to each dataset", async () => {
        const year = (y: number, rows: object[]) => ({
            body: strToU8(JSON.stringify(rows.map((r) => ({ year: y, ...r })))),
        });
        const urls = [2016, 2017, 2018].map((y) => `https://data.test/${y}.json`);
        const out = await prepareData(
            root,
            {
                url: urls[0] ?? "",
                more: urls.slice(1),
                steps: [
                    { op: "filter", column: "country", equals: "EL" },
                    { op: "keep", columns: ["year", "note"] },
                ],
                output: "series.csv",
            },
            fakeFetcher({
                [urls[0] ?? ""]: year(2016, [{ country: "EL" }, { country: "FR" }]),
                [urls[1] ?? ""]: year(2017, [{ country: "EL", note: "n" }]),
                [urls[2] ?? ""]: year(2018, [{ country: "FR" }]),
            })
        );
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: {
                rows: 2,
                rowsByDataset: [1, 1, 0],
                steps: [{ op: "filter", rows: 2, kept: 2, dropped: 2 }, { op: "keep" }],
            },
        });
        const text = await readFile(join(root, "_prepared", "series.csv"), "utf8");
        expect(text.split(/\r?\n/).filter(Boolean)).toEqual(["year,note", "2016,", "2017,n"]);
    });

    it("writes nothing when one dataset of a series is missing", async () => {
        const args = { url: URL_CSV, more: ["https://data.test/none.csv"], steps: [] };
        const out = await prepareData(
            root,
            { ...args, output: "x.csv" },
            fakeFetcher({ [URL_CSV]: { body: strToU8(CSV) } })
        ).catch(() => ({ ok: false }));
        expect(out.ok).toBe(false);
        await expect(readFile(join(root, "_prepared", "x.csv"))).rejects.toThrow();
    });

    it("turns latitude and longitude columns into points", async () => {
        const out = await prepareData(
            root,
            {
                url: URL_CSV,
                steps: [{ op: "points", latitude: "lat", longitude: "lon" }],
                output: "pts.geojson",
            },
            fakeFetcher({ [URL_CSV]: { body: CSV } })
        );
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true, data: { rows: 3 } });
        const geo = JSON.parse(await readFile(join(root, "_prepared", "pts.geojson"), "utf8"));
        expect(geo.features[1].geometry).toEqual({ type: "Point", coordinates: [-52.7, 5.2] });
    });

    it("refuses coordinates in metres of a projected system, and writes nothing", async () => {
        const lines = JSON.stringify({
            type: "FeatureCollection",
            features: [
                {
                    type: "Feature",
                    properties: { a: 1 },
                    geometry: {
                        type: "LineString",
                        coordinates: [
                            [652000, 6862000],
                            [652100, 6862100],
                        ],
                    },
                },
            ],
        });
        const url = "https://data.test/l93.geojson";
        for (const output of ["l93.geojson", "l93.fgb"]) {
            const out = await prepareData(
                root,
                { url, steps: [], output },
                fakeFetcher({ [url]: { body: lines } })
            );
            expect(out).toMatchObject({ ok: false, code: "projected" });
            await expect(readFile(join(root, "_prepared", output))).rejects.toThrow();
        }
    });

    it("places points from a [longitude, latitude] column", async () => {
        const url = "https://data.test/irve.csv";
        const out = await prepareData(
            root,
            {
                url,
                steps: [{ op: "coordinates", column: "coordonneesXY" }],
                output: "irve.geojson",
            },
            fakeFetcher({ [url]: { body: 'nom,coordonneesXY\nA,"[0.96, 43.1]"\n' } })
        );
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true, data: { rows: 1 } });
        const geo = JSON.parse(await readFile(join(root, "_prepared", "irve.geojson"), "utf8"));
        expect(geo.features[0].geometry).toEqual({ type: "Point", coordinates: [0.96, 43.1] });
    });

    it("renames a column, then joins a second table that shares its name", async () => {
        const other = "https://data.test/pop2.csv";
        const out = await prepareData(
            root,
            {
                url: URL_CSV,
                steps: [
                    { op: "keep", columns: ["code", "pop"] },
                    { op: "rename", column: "pop", to: "jeunes" },
                    { op: "join", url: other, on: { left: "code", right: "code" } },
                ],
                output: "joint.csv",
            },
            fakeFetcher({ [URL_CSV]: { body: CSV }, [other]: { body: "code,pop\n01,9\n" } })
        );
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: { columns: ["code", "jeunes", "pop"] },
        });
    });

    it("reads an API's [page, rows] as a table, and says when JSON holds none", async () => {
        const url = "https://data.test/api?format=json";
        const read = await prepareData(
            root,
            { url, steps: [], output: "x.csv" },
            fakeFetcher({ [url]: { body: '[{"page":1,"pages":352},[{"country":{"id":"FR"}}]]' } })
        );
        expect(read).toMatchObject({ ok: true, data: { rows: 1 } });
        expect(await readFile(join(root, "_prepared", "x.csv"), "utf8")).toMatch(
            /^country\.id\r?\nFR/
        );
        const out = await prepareData(
            root,
            { url, steps: [], output: "y.csv" },
            fakeFetcher({ [url]: { body: '[{"page":1,"pages":352},[1,2]]' } })
        );
        expect(out).toMatchObject({
            ok: false,
            code: "not-geojson",
            reason: expect.stringMatching(/^not a table: .*see details\.shape/),
            details: { shape: { type: "array", items: 2 } },
        });
    });

    it("refuses a download cut at its ceiling, and writes nothing", async () => {
        const out = await prepareData(
            root,
            { url: URL_CSV, steps: [], output: "cut.csv" },
            fakeFetcher({ [URL_CSV]: { body: CSV, truncated: true } })
        );
        expect(out).toMatchObject({
            ok: false,
            code: "too-large",
            reason: expect.stringContaining("link it as a layer with add_layer"),
        });
        await expect(readFile(join(root, "_prepared", "cut.csv"))).rejects.toThrow();
    });

    it("asks which file to take from a zip holding several", async () => {
        const zip = zipSync({ "a.csv": strToU8(CSV), "b.csv": strToU8(CSV) });
        const out = await prepareData(
            root,
            { url: URL_ZIP, steps: [], output: "x.csv" },
            fakeFetcher({ [URL_ZIP]: { body: zip } })
        );
        expect(out).toMatchObject({ ok: false, code: "zip-entry" });
    });

    it("refuses an output name that climbs out of _prepared/", async () => {
        const out = await prepareData(
            root,
            { url: URL_CSV, steps: [], output: "../x.csv" },
            fakeFetcher({ [URL_CSV]: { body: CSV } })
        );
        expect(out).toMatchObject({ ok: false, code: "unsafe-path" });
    });

    it("🔴 refuses a zip entry that opens past the limit while it declares a few bytes", async () => {
        // The archive's word: each record of the entry is rewritten to declare 16 bytes.
        const real = new Uint8Array(MAX_FILE_BYTES + 4096).fill(0x30);
        real.set(strToU8("a\n"), 0);
        const zip = zipSync({ "liar.csv": real });
        const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
        let patched = 0;
        for (let at = 0; at + 4 <= zip.byteLength; at++) {
            const signature = view.getUint32(at, true);
            // Local header: declared size at +22; central directory: at +24.
            if (signature === 0x04034b50) view.setUint32(at + 22, 16, true);
            else if (signature === 0x02014b50) view.setUint32(at + 24, 16, true);
            else continue;
            patched += 1;
        }
        expect(patched).toBe(2);
        const out = await prepareData(
            root,
            { url: URL_ZIP, steps: [], output: "liar.csv" },
            fakeFetcher({ [URL_ZIP]: { body: zip } })
        );
        expect(out, JSON.stringify(out).slice(0, 200)).toMatchObject({
            ok: false,
            code: "too-large",
        });
    });

    it("opens a gzip file, and refuses one that opens past the download limit", async () => {
        const fetch = fakeFetcher({
            [URL_CSV]: { body: gzipSync(strToU8(CSV)) },
            "https://data.test/bomb.csv.gz": { body: gzipSync(new Uint8Array(MAX_FILE_BYTES + 1)) },
        });
        const read = await prepareData(
            root,
            { url: URL_CSV, steps: [{ op: "keep", columns: ["code"] }], output: "codes.csv" },
            fetch
        );
        expect(read, JSON.stringify(read)).toMatchObject({ ok: true, data: { rows: 3 } });
        const bomb = await prepareData(
            root,
            { url: "https://data.test/bomb.csv.gz", steps: [], output: "bomb.csv" },
            fetch
        );
        expect(bomb).toMatchObject({ ok: false, code: "too-large" });
    });

    it("refuses a zipped JSON entry that is not an object, by a refusal", async () => {
        const out = await prepareData(
            root,
            { url: "https://data.test/x.json", steps: [], output: "x.geojson" },
            fakeFetcher({
                "https://data.test/x.json": { body: zipSync({ "x.json": strToU8("null") }) },
            })
        );
        expect(out).toMatchObject({ ok: false, code: "not-geojson" });
    });
});
