// @vitest-environment node
/*!
 * GeoLeaf COG Plugin — Tests: hostile bytes, through the real library.
 *
 * Nothing here replaces geotiff: each case serves the loader the bytes a hostile host would, and
 * asks for a typed refusal within the test's time. The same suite reads well-formed images in
 * each bounded codec, so a bound that refuses real files turns red too.
 */
import { deflateSync } from "node:zlib";
import { getDecoder } from "geotiff";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getCogInfo, loadViewportRasters } from "../cog-loader.js";
import { assertBlocksFit, boundFieldReads, CogRefusedError, countImages } from "../cog-guards.js";
import { inflateBounded, lzwBounded, packBitsBounded } from "../cog-bounded-decoders.js";
import { lzwEncode, packBitsEncode, tiffHost, tiffOf } from "./_helpers/tiff-bytes.js";

const URL_OK = "https://example.com/image.tif";
const MB = 1024 * 1024;

function serve(file: Uint8Array): () => number {
    const host = tiffHost(file);
    vi.stubGlobal("fetch", host.fetch);
    return host.requests;
}

/** The refusal code of a rejected read, or what came instead. */
async function refusalOf(read: Promise<unknown>): Promise<unknown> {
    try {
        return await read;
    } catch (error) {
        return error instanceof CogRefusedError ? error.code : error;
    }
}

/** Pixels with runs and noise, so that every codec has both to do. */
function pixels(count: number): Uint8Array {
    const data = new Uint8Array(count);
    let seed = 7;
    for (let i = 0; i < count; i++) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        data[i] = i % 97 < 60 ? (i >> 6) & 0xff : seed & 0xff;
    }
    return data;
}

afterEach(() => vi.unstubAllGlobals());

describe("a chain of images that loops", () => {
    // One image whose « next image » is itself: a count that follows the chain never ends.
    const looping = tiffOf({
        width: 16,
        height: 16,
        compression: 1,
        strip: new Uint8Array(256),
        next: "self",
    });

    it("is a file of a few hundred bytes", () => {
        expect(looping.length).toBeLessThan(600);
    });

    it("is refused when the rasters are asked for, after a handful of requests", async () => {
        const requests = serve(looping);
        expect(await refusalOf(loadViewportRasters(URL_OK))).toBe("image-cycle");
        expect(requests()).toBeLessThan(10);
    });

    it("is refused when the metadata is asked for", async () => {
        serve(looping);
        expect(await refusalOf(getCogInfo(URL_OK))).toBe("image-cycle");
    });

    it("a chain that never loops and never ends is cut too", async () => {
        const requestIFD = vi.fn(async (index: number) => ({ nextIFDByteOffset: 1000 + index }));
        const endless = { firstIFDOffset: 8, requestIFD } as unknown as Parameters<
            typeof countImages
        >[0];
        expect(await refusalOf(countImages(endless))).toBe("too-many-images");
        expect(requestIFD).toHaveBeenCalledTimes(128);
    });
});

describe("a block that inflates far past its pixels", () => {
    const bomb = deflateSync(new Uint8Array(8 * MB));

    it("is refused on its announced size when the image is too small to hold it", async () => {
        serve(tiffOf({ width: 16, height: 16, compression: 8, strip: bomb }));
        expect(await refusalOf(loadViewportRasters(URL_OK))).toBe("block-too-large");
    });

    it("Deflate: is cut while inflating when its announced size passes", async () => {
        serve(tiffOf({ width: 64, height: 64, compression: 8, strip: bomb }));
        expect(await refusalOf(loadViewportRasters(URL_OK))).toBe("decoded-too-large");
    });

    it("LZW: is cut while decoding", async () => {
        const strip = lzwEncode(new Uint8Array(8 * MB));
        expect(strip.length).toBeLessThan(2 * 64 * 64 + 4096);
        serve(tiffOf({ width: 64, height: 64, compression: 5, strip }));
        expect(await refusalOf(loadViewportRasters(URL_OK))).toBe("decoded-too-large");
    });

    it("PackBits: is cut while decoding", async () => {
        const strip = packBitsEncode(new Uint8Array(MB / 2));
        serve(tiffOf({ width: 64, height: 64, compression: 32773, strip }));
        expect(await refusalOf(loadViewportRasters(URL_OK))).toBe("decoded-too-large");
    });

    it("the blocks of one read cannot add up past maxBytes", async () => {
        // Sixteen blocks, each one plausible for its pixels, announced for one read.
        const image = {
            fileDirectory: {
                hasTag: (tag: string) => tag === "TileByteCounts",
                loadValue: async () => new Uint32Array(16).fill(100_000),
            },
            getWidth: () => 256,
            getHeight: () => 256,
            getSamplesPerPixel: () => 4,
            getTileWidth: () => 256,
            getTileHeight: () => 256,
            getBytesPerPixel: () => 4,
        } as unknown as Parameters<typeof assertBlocksFit>[0];

        await expect(assertBlocksFit(image, 2 * MB)).resolves.toBeUndefined();
        expect(await refusalOf(assertBlocksFit(image, MB))).toBe("too-large");
    });
});

describe("a field that announces more values than the file could hold", () => {
    const strip = new Uint8Array(256);
    const TRANSFORMATION = 34264;
    const STRIP_BYTE_COUNTS = 279;

    it.each([
        ["read with the image", TRANSFORMATION, 300_000_000],
        ["read when the blocks are judged", STRIP_BYTE_COUNTS, 300_000_000],
    ])("is refused before it is asked for — %s", async (_name, tag, count) => {
        const host = tiffHost(
            tiffOf({ width: 16, height: 16, compression: 1, strip, field: [tag, count] })
        );
        vi.stubGlobal("fetch", host.fetch);
        expect(await refusalOf(loadViewportRasters(URL_OK))).toBe("too-large");
        expect(host.largest()).toBeLessThan(MB);
    });

    it("the metadata alone asks for no more", async () => {
        const host = tiffHost(
            tiffOf({ width: 16, height: 16, compression: 1, strip, field: [TRANSFORMATION, 3e8] })
        );
        vi.stubGlobal("fetch", host.fetch);
        expect(await refusalOf(getCogInfo(URL_OK))).toBe("too-large");
        expect(host.largest()).toBeLessThan(MB);
    });

    it("several fields are added up, and a block asked for again is not", async () => {
        const fetch = vi.fn(async () => []);
        const tiff = { source: { fetch } } as unknown as Parameters<typeof boundFieldReads>[0];
        const done = boundFieldReads(tiff, 20 * MB);
        await tiff.source.fetch([{ offset: 0, length: 12 * MB }]);
        expect(() => tiff.source.fetch([{ offset: 0, length: 12 * MB }])).toThrow(CogRefusedError);
        expect(fetch).toHaveBeenCalledTimes(1);
        done();
        await tiff.source.fetch([{ offset: 0, length: 12 * MB }]);
        expect(() => tiff.source.fetch([{ offset: 0, length: 21 * MB }])).toThrow(CogRefusedError);
    });
});

describe("maxBytes", () => {
    const tile = 1024;
    const strip = deflateSync(pixels(tile * tile));
    const file = tiffOf({ width: 16, height: 16, compression: 8, strip, tile });

    it("is the caller's, and is checked before any block is fetched", async () => {
        const requests = serve(file);
        expect(await refusalOf(loadViewportRasters(URL_OK, { maxBytes: tile * tile - 1 }))).toBe(
            "too-large"
        );
        const before = requests();
        serve(file);
        const read = await loadViewportRasters(URL_OK, { maxBytes: tile * tile });
        expect(read.rasters[0]).toHaveLength(256);
        expect(before).toBeLessThan(10);
    });

    it("counts every block the image is read from", async () => {
        const image = {
            fileDirectory: { hasTag: () => false },
            getWidth: () => 1000,
            getHeight: () => 500,
            getSamplesPerPixel: () => 3,
            getTileWidth: () => 512,
            getTileHeight: () => 512,
            getBytesPerPixel: () => 3,
        } as unknown as Parameters<typeof assertBlocksFit>[0];
        const decoded = 2 * 512 * 512 * 3;
        await expect(assertBlocksFit(image, decoded)).resolves.toBeUndefined();
        expect(await refusalOf(assertBlocksFit(image, decoded - 1))).toBe("too-large");
    });
});

describe("well-formed images still read, pixel for pixel", () => {
    const source = pixels(64 * 64);

    it("a single strip whose rows are written as « all of them »", async () => {
        const strip = deflateSync(source);
        serve(tiffOf({ width: 64, height: 64, compression: 8, strip, rowsPerStrip: 0xffffffff }));
        const result = await loadViewportRasters(URL_OK);
        expect(Array.from(result.rasters[0] ?? [])).toEqual(Array.from(source));
    });

    it.each([
        ["uncompressed", 1, source],
        ["Deflate", 8, deflateSync(source)],
        ["LZW", 5, lzwEncode(source)],
        ["PackBits", 32773, packBitsEncode(source)],
    ])("%s", async (_name, compression, strip) => {
        serve(tiffOf({ width: 64, height: 64, compression, strip }));
        const result = await loadViewportRasters(URL_OK);
        expect(result.width).toBe(64);
        expect(Array.from(result.rasters[0] ?? [])).toEqual(Array.from(source));
    });
});

describe("the bounded codecs, against the library's own", () => {
    const parameters = {
        tileWidth: 512,
        tileHeight: 512,
        predictor: 1,
        bitsPerSample: [8],
        planarConfiguration: 1,
    };
    // Long enough to fill the LZW table and clear it several times.
    const source = pixels(512 * 512);

    it("the test encoders write what the library reads back", async () => {
        const lzw = await (await getDecoder(5, parameters)).decode(lzwEncode(source).buffer);
        expect(Buffer.from(lzw).equals(Buffer.from(source))).toBe(true);
        const packed = await (
            await getDecoder(32773, parameters)
        ).decode(packBitsEncode(source).buffer);
        expect(Buffer.from(packed).equals(Buffer.from(source))).toBe(true);
    });

    it("LZW: same bytes out as the library", () => {
        const out = lzwBounded(lzwEncode(source).buffer, source.length);
        expect(Buffer.from(out).equals(Buffer.from(source))).toBe(true);
    });

    it("PackBits: same bytes out as the library", () => {
        const out = packBitsBounded(packBitsEncode(source).buffer, source.length);
        expect(Buffer.from(out).equals(Buffer.from(source))).toBe(true);
    });

    it("Deflate: same bytes out, and bytes left after the stream do not fail a whole block", async () => {
        const stream = deflateSync(source);
        const padded = new Uint8Array(stream.length + 5);
        padded.set(stream);
        for (const input of [new Uint8Array(stream), padded]) {
            const out = await inflateBounded(input.buffer, source.length);
            expect(Buffer.from(out).equals(Buffer.from(source))).toBe(true);
        }
    });

    it("each codec refuses the byte past the limit", async () => {
        const limit = source.length - 1;
        expect(() => lzwBounded(lzwEncode(source).buffer, limit)).toThrow(CogRefusedError);
        expect(() => packBitsBounded(packBitsEncode(source).buffer, limit)).toThrow(
            CogRefusedError
        );
        const deflated = new Uint8Array(deflateSync(source));
        await expect(inflateBounded(deflated.buffer, limit)).rejects.toBeInstanceOf(
            CogRefusedError
        );
    });
});
