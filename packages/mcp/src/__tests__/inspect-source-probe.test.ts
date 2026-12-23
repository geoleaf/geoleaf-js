import type { lookup as dnsLookup } from "node:dns";

import { describe, expect, it } from "vitest";

import { type Exchange, type FetchReply, guardedFetcher } from "../net/guarded-fetch.js";
import { sniffFormat } from "../net/sniff.js";
import { readTiffHeader } from "../net/tiff.js";
import { PROBE_ORIGIN, corsAlong, inspectSource } from "../tools/inspect-source.js";
import { prepareData } from "../tools/prepare-data.js";
import { fakeFetcher } from "./helpers.js";

const noDns = (() => {
    throw new Error("no resolution in these tests");
}) as unknown as typeof dnsLookup;

describe("the CORS probe", () => {
    it("sends an origin no page has, and reads it sent back as open to every page", async () => {
        const url = "https://api.test/communes";
        const fetch = fakeFetcher({
            [url]: { body: "a,b\n1,2\n", headers: { "access-control-allow-origin": PROBE_ORIGIN } },
        });
        const out = await inspectSource(url, fetch);
        expect(fetch.calls[0]?.headers?.["Origin"]).toBe("https://probe.geoleaf.invalid");
        expect(out).toMatchObject({
            ok: true,
            data: { cors: { readable: true, reflects: true } },
        });
    });

    it("keeps an origin named that is not the probe's restricted", () => {
        const reply = {
            status: 200,
            headers: { "access-control-allow-origin": "https://geo.example" },
            body: new Uint8Array(),
            truncated: false,
            finalUrl: "https://x.test/",
        };
        expect(corsAlong(reply)).toEqual({
            readable: "restricted",
            allowOrigin: "https://geo.example",
        });
    });

    it("names the redirection that loses the header, and the address to write instead", () => {
        const base: FetchReply = {
            status: 200,
            headers: { "access-control-allow-origin": "*" },
            body: new Uint8Array(),
            truncated: false,
            finalUrl: "https://static.test/file.csv",
        };
        const one = corsAlong({
            ...base,
            hops: [{ address: "https://www.test/fr/r/1", status: 301, allowOrigin: null }],
        });
        expect(one).toMatchObject({
            readable: false,
            lostAt: "https://www.test/fr/r/1",
            lostStatus: 301,
            useInstead: "https://static.test/file.csv",
            last: { readable: true },
        });
        const two = corsAlong({
            ...base,
            hops: [
                { address: "https://www.test/fr/r/1", status: 301, allowOrigin: null },
                { address: "https://www.test/api/r/1", status: 302, allowOrigin: "*" },
            ],
        });
        expect(two).toMatchObject({ useInstead: "https://www.test/api/r/1" });
        const open = corsAlong({
            ...base,
            hops: [{ address: "https://www.test/api/r/1", status: 302, allowOrigin: "*" }],
        });
        expect(open).toEqual({ readable: true, allowOrigin: "*" });
    });

    it("keeps each redirection's status and header in the reply", async () => {
        const reply = (status: number, headers: Record<string, string> = {}) => ({
            status,
            headers,
            body: new Uint8Array(),
            truncated: false,
        });
        const exchange: Exchange = async (url) =>
            url.pathname === "/fr/r/1"
                ? reply(301, { location: "/api/r/1" })
                : url.pathname === "/api/r/1"
                  ? reply(302, {
                        location: "https://static.test/f.csv",
                        "access-control-allow-origin": "*",
                    })
                  : reply(200, { "access-control-allow-origin": "*" });
        const got = await guardedFetcher(
            noDns,
            exchange
        )({
            url: "https://www.test/fr/r/1",
            maxBytes: 10,
        });
        expect(got.hops).toEqual([
            { address: "https://www.test/fr/r/1", status: 301, allowOrigin: null },
            { address: "https://www.test/api/r/1", status: 302, allowOrigin: "*" },
        ]);
        expect(got.finalUrl).toBe("https://static.test/f.csv");
    });
});

describe("error statuses", () => {
    it("says a 410 means a service that moved, and a 403 a client refused", async () => {
        const gone = "https://old.test/api";
        const shut = "https://shut.test/file.zip";
        const fetch = fakeFetcher({ [gone]: { status: 410 }, [shut]: { status: 403 } });
        expect(await inspectSource(gone, fetch)).toMatchObject({
            ok: false,
            code: "gone",
            reason: expect.stringMatching(/moved/),
        });
        expect(await inspectSource(shut, fetch)).toMatchObject({ ok: false, code: "forbidden" });
        expect(
            await prepareData("/nowhere", { url: gone, steps: [], output: "x.csv" }, fetch)
        ).toMatchObject({ ok: false, code: "gone" });
    });
});

describe("a GeoJSON not in WGS 84", () => {
    const collection = (crs: unknown, x: number, y: number) =>
        JSON.stringify({
            type: "FeatureCollection",
            ...(crs === undefined ? {} : { crs }),
            features: [
                {
                    type: "Feature",
                    properties: {},
                    geometry: { type: "Point", coordinates: [x, y] },
                },
            ],
        });
    const content = async (body: string) => {
        const url = "https://wfs.test/atmo.json";
        const out = (await inspectSource(url, fakeFetcher({ [url]: { body } }))) as {
            data?: { content?: Record<string, unknown> };
        };
        return out.data?.content ?? {};
    };

    it("flags coordinates past ±180 / ±90", async () => {
        expect(await content(collection(undefined, 238516.9, 6196607.2))).toMatchObject({
            crs: "not WGS 84",
            crsNote: expect.stringMatching(/srsName=EPSG:4326/),
        });
    });

    it("flags a crs member naming another system, and not CRS84", async () => {
        const named = (name: string) => ({ type: "name", properties: { name } });
        expect(await content(collection(named("urn:ogc:def:crs:EPSG::3857"), 1, 1))).toMatchObject({
            crs: "not WGS 84",
        });
        expect(
            await content(collection(named("urn:ogc:def:crs:OGC:1.3:CRS84"), 55.4, -21))
        ).not.toHaveProperty("crs");
        expect(await content(collection(undefined, 55.4, -21))).not.toHaveProperty("crs");
    });
});

/** One TIFF tag: its number, its field type (3 short, 4 long, 12 double), its values. */
type Tag = [tag: number, type: number, values: number[]];

const SIZE: Record<number, number> = { 3: 2, 4: 4, 12: 8, 16: 8 };

/**
 * A TIFF of directories only, as its writer lays them out: header, then each directory, then the
 * values too large to sit in their entry. `next` overrides the offset each directory points on.
 */
function tiff(
    dirs: Tag[][],
    opts: { little?: boolean; big?: boolean; next?: (i: number, at: number[]) => number } = {}
): Uint8Array {
    const little = opts.little ?? true;
    const big = opts.big ?? false;
    const buf = new ArrayBuffer(1 << 16);
    const v = new DataView(buf);
    const u = (at: number, size: number, value: number) => {
        if (size === 2) v.setUint16(at, value, little);
        else if (size === 4) v.setUint32(at, value, little);
        else v.setBigUint64(at, BigInt(value), little);
    };
    const put = (at: number, type: number, value: number) =>
        type === 12 ? v.setFloat64(at, value, little) : u(at, SIZE[type] ?? 4, value);
    new Uint8Array(buf).set(little ? [0x49, 0x49] : [0x4d, 0x4d]);
    u(2, 2, big ? 43 : 42);
    const [countSize, entrySize, inline, offSize] = big ? [8, 20, 8, 8] : [2, 12, 4, 4];
    if (big) {
        u(4, 2, 8);
        u(6, 2, 0);
    }
    const starts: number[] = [];
    let at = big ? 16 : 8;
    for (const dir of dirs) {
        starts.push(at);
        at += countSize + dir.length * entrySize + offSize;
    }
    let extra = at;
    u(big ? 8 : 4, offSize, starts[0] ?? 0);
    dirs.forEach((dir, i) => {
        const start = starts[i] ?? 0;
        u(start, countSize, dir.length);
        dir.forEach(([tag, type, values], k) => {
            const e = start + countSize + k * entrySize;
            u(e, 2, tag);
            u(e + 2, 2, type);
            u(e + 4, big ? 8 : 4, values.length);
            const size = (SIZE[type] ?? 4) * values.length;
            const valueAt = e + (big ? 12 : 8);
            let target = valueAt;
            if (size > inline) {
                u(valueAt, offSize, extra);
                target = extra;
                extra += size;
            }
            values.forEach((value, n) => put(target + n * (SIZE[type] ?? 4), type, value));
        });
        const next = opts.next ? opts.next(i, starts) : (starts[i + 1] ?? 0);
        u(start + countSize + dir.length * entrySize, offSize, next);
    });
    return new Uint8Array(buf, 0, extra);
}

/** The first directory of a 3° × 3° tile of 36 000 pixels, in EPSG:4326, cut in 1024 tiles. */
const TILE: Tag[] = [
    [256, 4, [36000]],
    [257, 4, [36000]],
    [322, 3, [1024]],
    [323, 3, [1024]],
    [33550, 12, [1 / 12000, 1 / 12000, 0]],
    [33922, 12, [0, 0, 0, -54, 6, 0]],
    [34735, 3, [1, 1, 0, 2, 1024, 0, 1, 2, 2048, 0, 1, 4326]],
];
const OVERVIEW: Tag[] = [
    [254, 4, [1]],
    [256, 4, [18000]],
    [257, 4, [18000]],
];

describe("a TIFF header", () => {
    it("is sniffed in both byte orders, classic and BigTIFF", () => {
        expect(sniffFormat(tiff([TILE]))).toBe("tiff");
        expect(sniffFormat(tiff([TILE], { little: false }))).toBe("tiff");
        expect(sniffFormat(tiff([TILE], { big: true }))).toBe("tiff");
    });

    it("says its size, system, extent, and a COG by tiles and overviews", () => {
        for (const opts of [{}, { little: false }, { big: true }]) {
            expect(readTiffHeader(tiff([TILE, OVERVIEW], opts))).toMatchObject({
                width: 36000,
                height: 36000,
                tiled: true,
                overviews: 1,
                cog: true,
                crs: "EPSG:4326",
                bounds: [-54, 3, -51, 6],
            });
        }
    });

    it("is not a COG without tiles, nor without overviews", () => {
        const strips = TILE.filter(([tag]) => tag !== 322 && tag !== 323);
        expect(readTiffHeader(tiff([strips, OVERVIEW]))).toMatchObject({
            tiled: false,
            cog: false,
        });
        expect(readTiffHeader(tiff([TILE]))).toMatchObject({ overviews: 0, cog: false });
    });

    it("stops on a directory chain that loops, or points past the bytes held", () => {
        const loop = tiff([TILE, OVERVIEW], { next: (_i, at) => at[1] ?? 0 });
        expect(readTiffHeader(loop)).toMatchObject({ overviews: 1, directoriesBeyondHead: false });
        const away = tiff([TILE], { next: () => 0x7fff_0000 });
        expect(readTiffHeader(away)).toMatchObject({
            overviews: 0,
            directoriesBeyondHead: true,
            cog: false,
        });
    });

    it("refuses a first directory out of reach or claiming too many entries", () => {
        const bytes = tiff([TILE]);
        new DataView(bytes.buffer).setUint32(4, 0x7fff_0000, true);
        expect(readTiffHeader(bytes)).toBeNull();
        // 600 entries, every one within the bytes held: past the ceiling, whatever they say.
        const crowded: Tag[] = Array.from({ length: 600 }, (_, k) => [40000 + k, 3, [1]]);
        expect(readTiffHeader(tiff([[...TILE, ...crowded]]))).toBeNull();
        expect(readTiffHeader(tiff([[...TILE, ...crowded.slice(0, 400)]]))).not.toBeNull();
        expect(readTiffHeader(new Uint8Array([0x49, 0x49, 0x2a]))).toBeNull();
    });

    it("tells inspect_source what a map can do with it", async () => {
        const url = "https://s3.test/tile.tif";
        const out = await inspectSource(
            url,
            fakeFetcher({ [url]: { body: tiff([TILE, OVERVIEW]) } })
        );
        expect(out).toMatchObject({
            ok: true,
            data: {
                format: "tiff",
                content: { cog: true, note: expect.stringMatching(/cog layer/) },
            },
        });
    });
});
