/**
 * The answer of a Valhalla engine: one line per leg, named after the stop it reaches, held to the
 * box its summary states. The engine is a third party: a line that does not decode is refused.
 */

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { readJsonTable } from "../data/api-json.js";
import { PrepareError } from "../data/data-table.js";
import { prepareData } from "../tools/prepare-data.js";
import { fakeFetcher, tempRoot } from "./helpers.js";

type Position = readonly [lon: number, lat: number];

/** An encoded polyline, written the way the engine writes it. */
function encoded(line: readonly Position[], decimals = 6): string {
    let [lat, lon] = [0, 0];
    const one = (delta: number): string => {
        let v = delta < 0 ? -delta * 2 - 1 : delta * 2;
        let out = "";
        for (; v >= 32; v = Math.floor(v / 32)) out += String.fromCharCode((v % 32) + 32 + 63);
        return out + String.fromCharCode(v + 63);
    };
    return line
        .map(([x, y]) => {
            const [nextLat, nextLon] = [y, x].map((d) => Math.round(d * 10 ** decimals));
            const text = one((nextLat ?? 0) - lat) + one((nextLon ?? 0) - lon);
            [lat, lon] = [nextLat ?? 0, nextLon ?? 0];
            return text;
        })
        .join("");
}

const A: Position = [-2.0475, 48.4489];
const B: Position = [-2.3176, 48.6838];
const C: Position = [-2.4626, 48.6268];

const leg = (from: Position, to: Position, decimals = 6): Record<string, unknown> => ({
    shape: encoded([from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], to], decimals),
    summary: {
        length: 48.906,
        time: 3659.98,
        min_lon: Math.min(from[0], to[0]),
        max_lon: Math.max(from[0], to[0]),
        min_lat: Math.min(from[1], to[1]),
        max_lat: Math.max(from[1], to[1]),
    },
});
const at = ([lon, lat]: Position, more: object = {}): object => ({
    type: "break",
    lat,
    lon,
    ...more,
});

const route = (trip: object = {}): Record<string, unknown> => ({
    trip: {
        locations: [
            at(A),
            { ...at([-2.2, 48.5]), type: "via", name: "a place passed by" },
            at(B, { name: "2027-06-01" }),
            at(C, { name: "2027-06-02" }),
        ],
        legs: [leg(A, B), leg(B, C)],
        units: "kilometers",
        ...trip,
    },
});

const read = (doc: unknown) => readJsonTable(JSON.stringify(doc));
const refusal = (doc: unknown): string => {
    try {
        read(doc);
    } catch (err) {
        if (err instanceof PrepareError) return err.code;
        throw err;
    }
    return "read";
};

describe("a route of Valhalla", () => {
    it("is one line per leg, named after the stop it reaches, in units a card shows", () => {
        const { table, shape } = read(route());
        expect(shape).toBe("route");
        expect(table.rows.map((row) => Object.fromEntries(row.cells))).toEqual([
            { name: "2027-06-01", from: null, leg: 1, km: 48.9, minutes: 61 },
            { name: "2027-06-02", from: "2027-06-01", leg: 2, km: 48.9, minutes: 61 },
        ]);
        expect(table.rows[0]?.geometry).toEqual({
            type: "LineString",
            coordinates: [A, [expect.closeTo(-2.18255, 5), expect.closeTo(48.56635, 5)], B],
        });
    });

    it("takes a stop whose kind is no text for a place passed by", () => {
        const odd = { ...at([-2.2, 48.5]), type: { toString: 1, valueOf: 1 }, name: "odd" };
        const { table } = read(route({ locations: [at(A), odd, at(B, { name: "b" }), at(C)] }));
        expect(table.rows.map((row) => row.cells.get("name"))).toEqual(["b", "2"]);
    });

    it("names a leg by its rank when its stop has no name, and converts miles", () => {
        const { table } = read(route({ locations: [at(A), at(B), at(C)], units: "miles" }));
        expect(table.rows.map((row) => row.cells.get("name"))).toEqual(["1", "2"]);
        expect(table.rows[0]?.cells.get("km")).toBe(78.7);
    });

    it("refuses a line of five decimals, that would land ten times too close to the origin", () => {
        expect(refusal(route({ legs: [leg(A, B, 5)] }))).toBe("bad-route");
    });

    it.each([
        ["cut short", encoded([A, B]).slice(0, -1)],
        ["of one position", encoded([A])],
        ["empty", ""],
        ["of foreign characters", "é é"],
        ["of continuations without end", "~".repeat(200)],
    ])("refuses a line %s", (_, shape) => {
        expect(refusal(route({ legs: [{ ...leg(A, B), shape }] }))).toBe("bad-route");
    });

    it("refuses a leg without the box that vouches for its line", () => {
        expect(refusal(route({ legs: [{ ...leg(A, B), summary: {} }] }))).toBe("bad-route");
    });
});

describe("prepare_data on a routing engine", () => {
    let root: string;
    let cleanup: () => Promise<void>;
    beforeEach(async () => {
        ({ root, cleanup } = await tempRoot());
    });
    afterEach(() => cleanup());

    const ENGINE = "https://valhalla1.openstreetmap.de/route?json=1";
    const NEXT = "https://valhalla1.openstreetmap.de/route?json=2";
    const steps = [
        {
            op: "join" as const,
            on: { left: "name", right: "day" },
            rows: [
                { day: "2027-06-01", title: "Dinan" },
                { day: "2027-06-02", title: "Erquy" },
            ],
        },
    ];

    it("ties each day its text from one request, and says its name to the engine", async () => {
        const fetch = fakeFetcher({ [ENGINE]: { body: JSON.stringify(route()) } });
        const out = await prepareData(root, { url: ENGINE, steps, output: "d.geojson" }, fetch);
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: { rows: 2, steps: [{ matched: 2, unmatched: 0, unused: 0 }] },
        });
        expect(fetch.calls.map((call) => call.headers)).toEqual([{ "X-Client-Id": "geoleaf.dev" }]);
        const written = await readFile(join(root, "_prepared", "d.geojson"), "utf8");
        expect(written).toContain('"title":"Dinan"');
    });

    it("sends that header to no other host", async () => {
        const url = "https://route.test/valhalla1.openstreetmap.de";
        const fetch = fakeFetcher({ [url]: { body: JSON.stringify(route()) } });
        await prepareData(root, { url, steps: [], output: "d.geojson" }, fetch);
        expect(fetch.calls[0]?.headers).toBeUndefined();
    });

    it("says which request of a series was refused, and what the service answered", async () => {
        const body = '{"error":"Exceeded max locations: 10 <b>x</b>\u202e"}';
        const fetch = fakeFetcher({
            [ENGINE]: { body: JSON.stringify(route()) },
            [NEXT]: { status: 400, body },
        });
        const args = { url: ENGINE, more: [NEXT], steps, output: "d.geojson" };
        const out = await prepareData(root, args, fetch);
        expect(out).toMatchObject({
            ok: false,
            code: "http-status",
            reason: expect.stringContaining("dataset 2 of 2"),
            details: { dataset: 2, answer: expect.stringContaining("Exceeded max locations: 10") },
        });
        expect(JSON.stringify(out)).not.toMatch(/<b>|\u202e/);
        // The words of the service are data: never in the server's own sentence.
        expect(JSON.stringify((out as { reason?: string }).reason)).not.toContain("Exceeded");
    });

    it("leaves a page out of the refusal, and names no rank for a dataset alone", async () => {
        const fetch = fakeFetcher({ [ENGINE]: { status: 502, body: "<html>Bad gateway</html>" } });
        const out = await prepareData(root, { url: ENGINE, steps, output: "d.geojson" }, fetch);
        expect(out).toMatchObject({ ok: false, code: "http-status" });
        expect(JSON.stringify(out)).not.toMatch(/gateway|dataset/);
    });

    it("rounds a derived value to the decimals asked for", async () => {
        const rows = [{ m: 46272, per_km: 1000 }];
        const derive = { op: "derive" as const, kind: "ratio" as const, of: ["m", "per_km"] };
        const args = {
            rows,
            steps: [
                { ...derive, name: "km", decimals: 1 },
                { ...derive, name: "whole", decimals: 0 },
                { ...derive, name: "exact" },
            ],
            output: "t.csv",
        };
        const out = await prepareData(root, args, fakeFetcher({}));
        expect(out).toMatchObject({ data: { sample: [{ km: 46.3, whole: 46, exact: 46.272 }] } });
    });
});
