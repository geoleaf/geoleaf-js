/*!
 * Tests — what a feature unfolds into, and the ranges asked for at once.
 *
 * The bytes go through the real FlatGeobuf library.
 */
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { loadFgb } from "../fgb-loader.js";
import { loadFgbBbox } from "../fgb-bbox-filter.js";
import { GuardedRangeClient } from "../fgb-guards.js";
import { fileResponse, headerOnly, rangeFetch, streamOf } from "./_helpers/fgb-bytes.js";
import {
    indexOf,
    join,
    polygonWithEnds,
    sharedParts,
    withPartsCount,
} from "./_helpers/nested-geometry.js";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => mockFetch.mockReset());

const URL_OK = "https://example.com/data.fgb";
const WORLD = { minX: -180, minY: -90, maxX: 180, maxY: 90 };
const SQUARE = [0, 0, 4, 0, 4, 4, 0, 0, 1, 1, 2, 1, 2, 2, 1, 1];

/** Loads a whole file made of these features. */
function load(features: Uint8Array[], maxBytes?: number) {
    const file = join(headerOnly(BigInt(features.length), 0), ...features);
    mockFetch.mockResolvedValue(fileResponse(streamOf(file, 4096)));
    return loadFgb(URL_OK, maxBytes === undefined ? {} : { maxBytes });
}

describe("a geometry whose parts share their bytes", () => {
    it("is read while it unfolds into no more than a few times its bytes", async () => {
        const { data } = await load([sharedParts(1, 10)]);
        expect(data.features[0]?.geometry).toMatchObject({ type: "GeometryCollection" });
    });

    it("is refused far under the ceiling of a load: a few hundred bytes are not a million parts", async () => {
        const feature = sharedParts(6, 10);
        expect(feature.length).toBeLessThan(1000);
        await expect(load([feature])).rejects.toMatchObject({ code: "too-many-vertices" });
        await expect(load([sharedParts(3, 10)])).rejects.toMatchObject({
            code: "too-many-vertices",
        });
    });

    it("is refused before it unfolds, by the whole-file loader", async () => {
        await expect(load([sharedParts(7, 10)])).rejects.toMatchObject({
            code: "too-many-vertices",
        });
    });

    it("is refused before it unfolds, by the bbox loader", async () => {
        const index = indexOf([{ x: 0, offset: 0 }]);
        mockFetch.mockImplementation(
            rangeFetch(join(headerOnly(1n, 16), index, sharedParts(7, 10)))
        );
        await expect(loadFgbBbox(URL_OK, WORLD)).rejects.toMatchObject({
            code: "too-many-vertices",
        });
    });

    it("counts the features of one load together", async () => {
        const rings = polygonWithEnds([0, 0], Array<number>(2_600_000).fill(0));
        expect((await load([rings])).featureCount).toBe(1);
        await expect(load([rings, rings])).rejects.toMatchObject({ code: "too-many-vertices" });
    });

    it("is refused past eight levels, however narrow", async () => {
        expect((await load([sharedParts(8, 1)])).featureCount).toBe(1);
        await expect(load([sharedParts(9, 1)])).rejects.toMatchObject({
            code: "malformed-geometry",
        });
    });
});

describe("a geometry that does not match its own bytes", () => {
    it("is refused when it announces more parts than the file holds", async () => {
        await expect(load([withPartsCount(sharedParts(1, 1), 2_000_000)])).rejects.toMatchObject({
            code: "malformed-geometry",
        });
    });

    it("is refused when its rings go backwards or past its vertices", async () => {
        const { data } = await load([polygonWithEnds(SQUARE, [4, 8])]);
        expect(data.features[0]?.geometry).toMatchObject({
            coordinates: [{ length: 4 }, { length: 4 }],
        });
        for (const ends of [
            [8, 4, 8],
            [4, 9],
        ]) {
            await expect(load([polygonWithEnds(SQUARE, ends)])).rejects.toMatchObject({
                code: "malformed-geometry",
            });
        }
    });
});

describe("an index that names the same feature again and again", () => {
    it("is refused once the features weigh more than the load may read", async () => {
        const wide = polygonWithEnds(Array<number>(2000).fill(1), [1000]);
        // The last entry makes the reader fetch the whole feature once, and keep it at hand.
        const offsets = [...Array<number>(14).fill(0), wide.length];
        const index = indexOf(offsets.map((offset) => ({ x: 0, offset })));
        const file = join(headerOnly(15n, 16), index, wide, sharedParts(1, 1));
        mockFetch.mockImplementation(rangeFetch(file));

        expect(file.length).toBeLessThan(20_000);
        expect((await loadFgbBbox(URL_OK, WORLD, { maxBytes: 1_000_000 })).featureCount).toBe(15);
        await expect(loadFgbBbox(URL_OK, WORLD, { maxBytes: 100_000 })).rejects.toMatchObject({
            code: "too-large",
            message: expect.stringContaining("weigh") as string,
        });
    });
});

describe("the ranges a load asks for at once", () => {
    it("share one budget, taken before the requests", async () => {
        mockFetch.mockImplementation(rangeFetch(new Uint8Array(20_000)));
        const client = new GuardedRangeClient(URL_OK, 1000);
        const asked = [1, 2, 3, 4].map((i) => client.getRange(i * 1000, 900, "test"));
        const settled = await Promise.allSettled(asked);

        expect(settled.map((s) => s.status)).toEqual([
            "fulfilled",
            "rejected",
            "rejected",
            "rejected",
        ]);
        expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it("give back what the end of the file did not serve", async () => {
        mockFetch.mockImplementation(rangeFetch(new Uint8Array(1000)));
        const client = new GuardedRangeClient(URL_OK, 1000);

        expect((await client.getRange(900, 1000, "test")).byteLength).toBe(100);
        expect((await client.getRange(100, 800, "test")).byteLength).toBe(800);
    });
});
