/**
 * Rows written in the call: a trip's stages become a layer without an address being read, under
 * bounds of their own, and the arguments that describe a file are refused beside them.
 */

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { prepareData, prepareDataTool } from "../tools/prepare-data.js";
import { fakeFetcher, tempRoot } from "./helpers.js";

let root: string;
let cleanup: () => Promise<void>;

beforeEach(async () => {
    ({ root, cleanup } = await tempRoot());
});
afterEach(() => cleanup());

/** Ten stages, one a day, as an assistant writes them. */
const STAGES = Array.from({ length: 10 }, (_, i) => ({
    day: `2027-06-${String(i + 1).padStart(2, "0")}`,
    name: `Étape ${String(i + 1)}`,
    programme: "Remparts, port, marché",
    lat: 48.45 + i / 50,
    lon: -2.05 - i / 10,
}));

const POINTS = { op: "points", latitude: "lat", longitude: "lon" } as const;

const prepared = async (file: string): Promise<string> =>
    readFile(join(root, "_prepared", file), "utf8");

describe("prepare_data, rows given in the call", () => {
    it("writes ten stages as points, and reads no address", async () => {
        const fetch = fakeFetcher({});
        const out = await prepareData(
            root,
            { rows: STAGES, steps: [POINTS], output: "stages.geojson" },
            fetch
        );
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true, data: { rows: 10 } });
        expect(fetch.calls).toEqual([]);
        const doc = JSON.parse(await prepared("stages.geojson")) as {
            features: Array<{ properties: Record<string, unknown>; geometry: unknown }>;
        };
        expect(doc.features).toHaveLength(10);
        expect(doc.features[0]).toMatchObject({
            properties: { day: "2027-06-01", programme: "Remparts, port, marché" },
            geometry: { type: "Point", coordinates: [-2.05, 48.45] },
        });
    });

    it("writes them as a table, a value left out being empty", async () => {
        const rows = [{ day: "J1", note: "Marché" }, { day: "J2" }];
        const out = await prepareData(root, { rows, steps: [], output: "t.csv" }, fakeFetcher({}));
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
        expect(await prepared("t.csv")).toBe("day,note\r\nJ1,Marché\r\nJ2,\r\n");
    });

    it("applies the filters it opens with, and reports what they drop", async () => {
        const out = await prepareData(
            root,
            {
                rows: STAGES,
                steps: [{ op: "filter", column: "day", in: ["2027-06-01", "2027-06-02"] }],
                output: "t.csv",
            },
            fakeFetcher({})
        );
        expect(out).toMatchObject({
            ok: true,
            data: { rows: 2, steps: [{ op: "filter", kept: 2, dropped: 8 }] },
        });
    });

    it.each([
        ["url", { url: "https://data.test/a.csv" }],
        ["more", { more: ["https://data.test/a.csv"] }],
        ["entry", { entry: "a.csv" }],
        ["delimiter", { delimiter: ";" }],
        ["skipRows", { skipRows: 1 }],
    ])("refuses %s beside rows, before reading anything", async (_, extra) => {
        const fetch = fakeFetcher({});
        const args = { rows: STAGES, steps: [], output: "t.csv", ...extra };
        const out = await prepareData(root, args, fetch);
        expect(out).toMatchObject({ ok: false, code: "one-source" });
        expect(fetch.calls).toEqual([]);
    });

    it("refuses a call with neither url nor rows", async () => {
        const out = await prepareData(root, { steps: [], output: "t.csv" }, fakeFetcher({}));
        expect(out).toMatchObject({ ok: false, code: "no-source" });
    });
});

describe("a join step, rows given in the call", () => {
    const track = (day: string, i: number): string =>
        JSON.stringify({
            type: "FeatureCollection",
            features: [
                {
                    type: "Feature",
                    properties: { name: day, "track-length": "1000" },
                    geometry: {
                        type: "LineString",
                        coordinates: [
                            [-2 - i / 10, 48],
                            [-2.1 - i / 10, 48.1],
                        ],
                    },
                },
            ],
        });
    const address = (i: number): string => `https://route.test/${String(i)}`;
    const tracks = (): ReturnType<typeof fakeFetcher> =>
        fakeFetcher(
            Object.fromEntries(STAGES.map(({ day }, i) => [address(i), { body: track(day, i) }]))
        );
    const texts = STAGES.map(({ day, name, programme }) => ({ day, title: name, programme }));
    const on = { left: "name", right: "day" };
    const trip = (rows: typeof texts): Parameters<typeof prepareData>[1] => ({
        url: address(0),
        more: STAGES.slice(1).map((_, i) => address(i + 1)),
        steps: [{ op: "join", rows, on }],
        output: "days.geojson",
    });

    it("gives ten tracks their ten texts, each its own, in one layer", async () => {
        const out = await prepareData(root, trip([...texts].reverse()), tracks());
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: { rows: 10, steps: [{ op: "join", matched: 10, unmatched: 0, unused: 0 }] },
        });
        const doc = JSON.parse(await prepared("days.geojson")) as {
            features: Array<{ properties: Record<string, unknown>; geometry: { type: string } }>;
        };
        expect(
            doc.features.map((f) => [f.properties["name"], f.properties["title"], f.geometry.type])
        ).toEqual(STAGES.map(({ day, name }) => [day, name, "LineString"]));
    });

    it("reports a day without text, and a text whose day no track has", async () => {
        const rows = texts.map((t, i) => (i === 3 ? { ...t, day: "2027-07-04" } : t));
        const out = await prepareData(root, trip(rows), tracks());
        expect(out).toMatchObject({
            ok: true,
            data: { steps: [{ matched: 9, unmatched: 1, unused: 1 }] },
        });
    });

    it("counts a second text written for the same day", async () => {
        const [first, ...rest] = texts;
        if (first === undefined) throw new Error("no text");
        const out = await prepareData(root, trip([first, first, ...rest]), tracks());
        expect(out).toMatchObject({ ok: true, data: { steps: [{ matched: 10, unused: 1 }] } });
    });

    it.each([
        ["both", { url: "https://data.test/a.csv", rows: texts }, "one-source"],
        ["neither", {}, "no-source"],
    ])("refuses %s of url and rows", async (_, source, code) => {
        const args = { rows: STAGES, output: "t.csv", steps: [{ op: "join", on, ...source }] };
        const parsed = prepareDataTool.input.parse(args);
        const fetch = fakeFetcher({});
        expect(await prepareData(root, parsed, fetch)).toMatchObject({ ok: false, code });
        expect(fetch.calls).toEqual([]);
    });
});

/** The bounds the README announces, written again here: a change of one is a change of contract. */
const MAX_GIVEN_ROWS = 500;
const MAX_GIVEN_COLUMNS = 30;
const MAX_GIVEN_TEXT = 2_000;
const MAX_GIVEN_CHARS = 200_000;

describe("the bounds of the rows given", () => {
    const accepts = (rows: unknown): boolean =>
        prepareDataTool.input.safeParse({ rows, steps: [], output: "t.csv" }).success;
    const wide = (columns: number): Record<string, number> =>
        Object.fromEntries(Array.from({ length: columns }, (_, i) => [`c${String(i)}`, i]));
    const long = (count: number): Array<{ a: string }> =>
        Array.from({ length: count }, () => ({ a: "x".repeat(MAX_GIVEN_TEXT) }));

    it("accepts each bound and refuses one more", () => {
        const many = (n: number): object[] => Array.from({ length: n }, (_, i) => ({ i }));
        expect(accepts(many(MAX_GIVEN_ROWS))).toBe(true);
        expect(accepts(many(MAX_GIVEN_ROWS + 1))).toBe(false);
        expect(accepts([wide(MAX_GIVEN_COLUMNS)])).toBe(true);
        expect(accepts([wide(MAX_GIVEN_COLUMNS), { other: 1 }])).toBe(false);
        expect(accepts([{ a: "x".repeat(MAX_GIVEN_TEXT + 1) }])).toBe(false);
        expect(accepts(long(MAX_GIVEN_CHARS / MAX_GIVEN_TEXT))).toBe(true);
        expect(accepts(long(MAX_GIVEN_CHARS / MAX_GIVEN_TEXT + 1))).toBe(false);
    });

    it("refuses no row, an empty row, a nested value and a name a card could not read", () => {
        expect(accepts([])).toBe(false);
        expect(accepts([{}])).toBe(false);
        expect(accepts([{ a: { b: 1 } }])).toBe(false);
        for (const name of ["constructor", "prototype", "toString", "a.b", "a\u202eb", ""])
            expect(accepts([{ ok: 1, [name]: 1 }]), name).toBe(false);
    });

    it("never keeps a prototype key a client sent", () => {
        const rows: unknown = JSON.parse('[{"a": 1, "__proto__": {"polluted": 1}}]');
        const args = { rows, steps: [], output: "t.csv" };
        expect(Object.keys(rows as object[]).length).toBe(1);
        // Whether the schema drops the key or refuses the call, no column carries it.
        const parsed = prepareDataTool.input.safeParse(args);
        const columns = parsed.success ? Object.keys(parsed.data.rows?.[0] ?? {}) : [];
        expect(columns).not.toContain("__proto__");
    });
});

describe("prepare_data, photos given in a row", () => {
    const PHOTO = {
        src: "https://p.example.org/1.jpg",
        credit: "Ann",
        page: "https://p.example.org/1",
    };
    const parse = (photos: unknown): boolean =>
        prepareDataTool.input.safeParse({
            rows: [{ day: "J1", photos }],
            steps: [],
            output: "s.geojson",
        }).success;

    it("takes photos with an https address, and nothing else in a list", () => {
        expect(parse([PHOTO, { src: PHOTO.src }])).toBe(true);
        expect(parse([])).toBe(false);
        expect(parse(["a", "b"])).toBe(false);
        expect(parse([{ src: "http://p.example.org/1.jpg" }])).toBe(false);
        expect(parse([{ src: "javascript:alert(1)" }])).toBe(false);
        expect(parse([{ ...PHOTO, page: "javascript:alert(1)" }])).toBe(false);
        expect(parse([{ ...PHOTO, credit: "<b>x</b>" }])).toBe(false);
        expect(parse([{ ...PHOTO, exif: "x" }])).toBe(false);
        expect(parse(Array.from({ length: 11 }, () => PHOTO))).toBe(false);
    });

    it("counts their characters with the texts", () => {
        const long = { src: `https://p.example.org/${"a".repeat(1_900)}` };
        const rows = Array.from({ length: 11 }, () => ({
            photos: Array(10).fill(long) as unknown,
        }));
        const input = { rows, steps: [], output: "s.geojson" };
        expect(prepareDataTool.input.safeParse(input).success).toBe(false);
    });

    it.each(["s.csv", "s.fgb"])(
        "refuses to write them to %s, which holds no list",
        async (output) => {
            const rows = [{ lat: 48.4, lon: -2, photos: [PHOTO] }];
            const out = await prepareData(root, { rows, steps: [POINTS], output }, fakeFetcher({}));
            expect(out).toMatchObject({ ok: false, code: "photos-need-geojson" });
        }
    );
});
