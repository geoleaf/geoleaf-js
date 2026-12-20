/**
 * Reading elevation tiles: decoding, the pixel grid, the plan, and what each failure is called.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { decodeDem, heightAt, tileKey, tilePoint, type Pixels } from "../dem-decode.js";
import { createTileReader, planTiles } from "../dem-tiles.js";
import type { Position } from "../elevation-outcome.js";
import {
    flat,
    mapbox,
    never,
    removePage,
    stubFetch,
    terrarium,
    toPixels,
} from "./_helpers/tiles.js";

const DEM = {
    url: "https://dem.example.com/{z}/{x}/{y}.png",
    encoding: "terrarium",
    maxZoom: 12,
} as const;
const HERE: Position = [6.89, 45.97];
const on = (): AbortSignal => new AbortController().signal;

/** A reader whose images are what `pixels` says, whatever the blob. */
const reading = (pixels: () => Pixels, timeoutMs?: number) =>
    createTileReader({
        readPixels: () => Promise.resolve(pixels()),
        ...(timeoutMs !== undefined && { timeoutMs }),
    });

afterEach(removePage);

describe("decodeDem", () => {
    it("rend la même altitude dans les deux encodages", () => {
        for (const metres of [-420, 0, 1871.5, 8848]) {
            const a = decodeDem(
                toPixels(2, () => terrarium(metres)),
                "terrarium"
            )!;
            const b = decodeDem(
                toPixels(2, () => mapbox(metres)),
                "mapbox"
            )!;
            expect(a.heights[3]).toBeCloseTo(metres, 2);
            expect(b.heights[3]).toBeCloseTo(metres, 1);
        }
    });

    it("une tuile de bruit ne donne que des altitudes possibles, ou des trous", () => {
        let seed = 11;
        const byte = (): number => (seed = (seed * 16807) % 2147483647) % 256;
        const { heights } = decodeDem(
            toPixels(256, () => [byte(), byte(), byte()]),
            "terrarium"
        )!;
        const read = heights.filter((h) => !Number.isNaN(h));
        // One value in seven falls between the bounds by chance; the six others are holes.
        expect(read.length).toBeLessThan(heights.length / 6);
        expect(Math.max(...read)).toBeLessThanOrEqual(9000);
        expect(Math.min(...read)).toBeGreaterThanOrEqual(-500);
    });

    it("un pixel transparent est un trou, pas le fond de l'océan", () => {
        const pixels = flat(100, 2);
        pixels.data[3] = 0;
        expect([...decodeDem(pixels, "terrarium")!.heights]).toEqual([NaN, 100, 100, 100]);
    });

    it("refuse une image qui n'est pas carrée, ou démesurée", () => {
        expect(decodeDem({ ...flat(0, 2), height: 1 }, "terrarium")).toBeNull();
        const data = new Uint8ClampedArray(0);
        expect(decodeDem({ width: 4096, height: 4096, data }, "terrarium")).toBeNull();
    });
});

describe("heightAt", () => {
    /** Two tiles side by side whose altitude grows by one metre per pixel, eastward. */
    const ramp = (size: number) =>
        new Map(
            [0, 1].map((tx) => [
                tileKey(tx, 0, 1),
                decodeDem(
                    toPixels(size, (i) => terrarium(tx * size + (i % size))),
                    "terrarium"
                )!,
            ])
        );
    /** Longitude of an abscissa, in pixels of the whole grid. */
    const lonOf = (px: number, size: number): number => (px / (size * 2)) * 360 - 180;

    it.each([256, 512])("interpole entre les centres des pixels, tuile de %i px", (size) => {
        const tiles = ramp(size);
        expect(heightAt([lonOf(10.5, size), 40], 1, size, tiles)).toBeCloseTo(10, 3);
        expect(heightAt([lonOf(11, size), 40], 1, size, tiles)).toBeCloseTo(10.5, 3);
    });

    it("passe d'une tuile à l'autre sans marche", () => {
        expect(heightAt([lonOf(256, 256), 40], 1, 256, ramp(256))).toBeCloseTo(255.5, 3);
    });

    it("un voisin troué laisse répondre les autres ; le pixel touché, non", () => {
        const tiles = ramp(256);
        tiles.get("0/0")!.heights.fill(20);
        tiles.get("0/0")!.heights.forEach((_, i, all) => {
            if (i % 256 === 11) all[i] = NaN;
        });
        expect(heightAt([lonOf(10.9, 256), 40], 1, 256, tiles)).toBeCloseTo(20, 3);
        expect(heightAt([lonOf(11.5, 256), 40], 1, 256, tiles)).toBeNaN();
    });
});

describe("planTiles", () => {
    /** Points every kilometre or so, due east from here. */
    const east = (km: number): Position[] =>
        Array.from({ length: Math.ceil(km) + 1 }, (_, i) => [HERE[0] + i / 77.4, HERE[1]]);

    it("lit un circuit au zoom le plus fin utile, et descend pour une longue ligne", () => {
        expect(planTiles(east(3), 15)!.zoom).toBe(13);
        expect(planTiles(east(3), 10)!.zoom).toBe(10);
        const long = planTiles(east(400), 15)!;
        expect(long.zoom).toBeLessThan(13);
        expect(long.tiles.size).toBeLessThanOrEqual(24);
    });

    it("refuse au plancher une ligne de 5 000 km", () => {
        expect(planTiles(east(2000), 15)!.zoom).toBe(8);
        expect(planTiles(east(5000), 15)).toBeNull();
    });

    it("demande aussi la tuile voisine d'un point posé sur un bord", () => {
        const edge = (2126 / 4096) * 360 - 180;
        expect(
            [...planTiles([[edge, 45.97]], 12)!.tiles.keys()].map((k) => k.split("/")[0])
        ).toEqual(["2125", "2126"]);
    });

    it("ramène sur le globe une longitude au-delà de 180°", () => {
        expect(tilePoint([181, 0], 3).x).toBeGreaterThan(8);
        expect([...planTiles([[181, 10]], 3)!.tiles.values()].every(({ x }) => x < 8)).toBe(true);
    });
});

describe("le lecteur de tuiles", () => {
    it("ne demande que des adresses de tuiles, sans cookie", async () => {
        const init: RequestInit[] = [];
        const asked = stubFetch((_url, i) => {
            init.push(i);
            return new Response("x");
        });
        const outcome = await reading(() => flat(1234)).sample(DEM, [HERE], on());

        expect(outcome.ok && outcome.elevations[0]).toBeCloseTo(1234, 6);
        expect(asked).toEqual(["https://dem.example.com/12/2126/1457.png"]);
        expect(init[0]!.credentials).toBe("omit");
    });

    it("une tuile lue se relit du cache, qui reste borné", async () => {
        const asked = stubFetch(() => new Response("x"));
        const reader = reading(() => flat(1, 2));
        await reader.sample(DEM, [HERE], on());
        await reader.sample(DEM, [HERE], on());
        expect(asked).toHaveLength(1);

        for (let i = 1; i <= 40; i++) await reader.sample(DEM, [[HERE[0] + i, HERE[1]]], on());
        const before = asked.length;
        await reader.sample(DEM, [HERE], on());
        expect(asked).toHaveLength(before + 1);
    });

    it.each([
        ["absente", () => new Response(null, { status: 404 })],
        ["interdite", () => new Response(null, { status: 403 })],
    ])("une tuile %s est un trou", async (_name, answer) => {
        stubFetch(answer);
        const outcome = await reading(() => flat(1)).sample(DEM, [HERE], on());
        expect(outcome).toEqual({ ok: true, elevations: Float64Array.of(NaN) });
    });

    it("une image illisible est un trou", async () => {
        stubFetch(() => new Response("x"));
        const reader = createTileReader({ readPixels: () => Promise.reject(new Error("bad")) });
        expect(await reader.sample(DEM, [HERE], on())).toEqual({
            ok: true,
            elevations: Float64Array.of(NaN),
        });
    });

    it.each([
        ["hôte en panne", () => new Response(null, { status: 503 })],
        ["quota atteint", () => new Response(null, { status: 429 })],
        ["réseau coupé", () => Promise.reject(new TypeError("Failed to fetch"))],
    ])("%s : `network`", async (_name, answer) => {
        stubFetch(answer);
        const outcome = await reading(() => flat(1)).sample(DEM, [HERE], on());
        expect(outcome).toEqual({ ok: false, reason: "network" });
    });

    it("trop lent : `timeout`", async () => {
        stubFetch((_url, init) => never(init));
        const outcome = await reading(() => flat(1), 5).sample(DEM, [HERE], on());
        expect(outcome).toEqual({ ok: false, reason: "timeout" });
    });

    it("abandonné en route : `aborted`, et la requête s'arrête", async () => {
        const heard = vi.fn();
        stubFetch((_url, init) => {
            init.signal!.addEventListener("abort", heard);
            return never(init);
        });
        const caller = new AbortController();
        const pending = reading(() => flat(1)).sample(DEM, [HERE], caller.signal);
        await new Promise((done) => setTimeout(done));
        caller.abort();

        expect(await pending).toEqual({ ok: false, reason: "aborted" });
        expect(heard).toHaveBeenCalledOnce();
    });

    it("abandonné d'avance, ou trop long : rien ne part", async () => {
        const asked = stubFetch(() => new Response("x"));
        const reader = reading(() => flat(1));
        const across = Array.from({ length: 360 }, (_, i): Position => [i - 180, 0]);
        expect(await reader.sample(DEM, [HERE], AbortSignal.abort())).toEqual({
            ok: false,
            reason: "aborted",
        });
        expect(await reader.sample(DEM, across, on())).toEqual({ ok: false, reason: "too-long" });
        expect(asked).toEqual([]);
    });

    it("une tuile en échec arrête les autres et nomme sa raison", async () => {
        const aborted = vi.fn();
        stubFetch((url, init) => {
            if (url.endsWith("/2126/1457.png")) throw new TypeError("Failed to fetch");
            init.signal!.addEventListener("abort", aborted);
            return never(init);
        });
        const outcome = await reading(() => flat(1)).sample(DEM, [HERE, [7.5, 45.97]], on());
        expect(outcome).toEqual({ ok: false, reason: "network" });
        expect(aborted).toHaveBeenCalledOnce();
    });
});
