// @vitest-environment node
/*!
 * GeoLeaf COG Plugin — Tests: blocks that carry their own dimensions, through the real library.
 *
 * JPEG, WebP, LERC and Zstandard: for each, a block that asks for far more than its pixels is
 * refused before the memory is taken, and a well-formed image still reads.
 */
import { deflateSync, zstdCompressSync } from "node:zlib";
import { getDecoder } from "geotiff";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadViewportRasters } from "../cog-loader.js";
import { CogRefusedError } from "../cog-guards.js";
import { zstdBounded } from "../cog-bounded-decoders.js";
import { guardedDecoders } from "../cog-guarded-decoders.js";
import { lerc1Of, lerc2Of, tiffHost, tiffOf } from "./_helpers/tiff-bytes.js";
import * as pictures from "./_helpers/pictures.js";

const URL_OK = "https://example.com/image.tif";
const MB = 1024 * 1024;
const ZSTD = 50000;
const LERC = 34887;
const WEBP = 50001;
const JPEG = 7;

type TestImage = Parameters<typeof tiffOf>[0];

/** Reads a 64 × 64 image whose one strip is given. */
function read(
    compression: number,
    strip: Uint8Array,
    more: Partial<TestImage> = {}
): ReturnType<typeof loadViewportRasters> {
    const file = tiffOf({ width: 64, height: 64, compression, strip, ...more });
    vi.stubGlobal("fetch", tiffHost(file).fetch);
    return loadViewportRasters(URL_OK);
}

/** The refusal code of a rejected read, or what came instead. */
async function refusalOf(work: Promise<unknown>): Promise<unknown> {
    try {
        return await work;
    } catch (error) {
        return error instanceof CogRefusedError ? error.code : error;
    }
}

/** Decodes one block of an image whose blocks are `width` × `height`. */
async function decodeBlock(
    compression: number,
    data: Uint8Array,
    [width, height]: readonly [width: number, height: number],
    tags: Record<string, unknown> = {}
): Promise<Uint8Array> {
    const image = { getTileHeight: () => height } as Parameters<typeof guardedDecoders>[0];
    const parameters = {
        tileWidth: width,
        tileHeight: height,
        bitsPerSample: [8],
        predictor: 1,
        planarConfiguration: 1,
        ...tags,
    };
    const decoder = guardedDecoders(image).bindParameters(compression, parameters);
    return new Uint8Array(await decoder.decode(data.slice().buffer));
}

const ramp = Uint8Array.from(
    { length: 64 * 64 },
    (_, i) => ((i % 64) * 2 + Math.floor(i / 64) * 2) % 256
);
const concat = (...parts: Uint8Array[]): Uint8Array => new Uint8Array(Buffer.concat(parts));

afterEach(() => vi.unstubAllGlobals());

describe("Zstandard", () => {
    it("a frame that inflates past the block is refused", async () => {
        const bomb = new Uint8Array(zstdCompressSync(new Uint8Array(64 * MB)));
        expect(bomb.length).toBeLessThan(8192);
        expect(await refusalOf(read(ZSTD, bomb))).toBe("decoded-too-large");
    });

    it("the byte past the limit is refused, the limit is not", async () => {
        const stream = new Uint8Array(zstdCompressSync(ramp));
        expect(new Uint8Array(await zstdBounded(stream.buffer, ramp.length))).toEqual(ramp);
        expect(await refusalOf(zstdBounded(stream.buffer, ramp.length - 1))).toBe(
            "decoded-too-large"
        );
    });

    it("a well-formed image reads, pixel for pixel", async () => {
        const result = await read(ZSTD, new Uint8Array(zstdCompressSync(ramp)));
        expect(Array.from(result.rasters[0] ?? [])).toEqual(Array.from(ramp));
    });
});

describe("JPEG", () => {
    /** The frame header of a picture, moved to other dimensions. */
    const resized = (picture: Uint8Array, side: number): Uint8Array => {
        const copy = picture.slice();
        const at = copy.findIndex(
            (byte, i) => byte === 0xff && ((copy[i + 1] ?? 0) & 0xfd) === 0xc0
        );
        new DataView(copy.buffer).setUint32(at + 5, side * 65536 + side);
        return copy;
    };

    it.each([
        ["a real picture of 1024 pixels in a block of 64", pictures.JPEG_1024],
        ["a header rewritten to 65,535 pixels", resized(pictures.JPEG_64, 65535)],
        ["a frame hidden after the first scan", concat(pictures.JPEG_64, pictures.JPEG_1024)],
    ])("%s is refused", async (_name, strip) => {
        expect(await refusalOf(read(JPEG, strip))).toBe("decoded-too-large");
    });

    it("a frame in the shared tables is refused", async () => {
        const tags = { JPEGTables: pictures.JPEG_1024 };
        expect(await refusalOf(decodeBlock(JPEG, pictures.JPEG_64, [64, 64], tags))).toBe(
            "decoded-too-large"
        );
    });

    it("two bytes of a comment are not taken for a frame", async () => {
        const comment = Uint8Array.from([0xff, 0xfe, 0, 6, 0xff, 0xc0, 0xff, 0xff]);
        const [start, rest] = [pictures.JPEG_64.slice(0, 2), pictures.JPEG_64.slice(2)];
        const commented = await decodeBlock(JPEG, concat(start, comment, rest), [64, 64]);
        expect(commented).toEqual(await decodeBlock(JPEG, pictures.JPEG_64, [64, 64]));
    });

    it("a picture padded to whole coding units is kept", async () => {
        expect(await decodeBlock(JPEG, pictures.JPEG_64, [60, 50])).toHaveLength(64 * 64);
        expect(await refusalOf(decodeBlock(JPEG, pictures.JPEG_64, [48, 48]))).toBe(
            "decoded-too-large"
        );
    });

    it.each([
        ["baseline", pictures.JPEG_64],
        ["progressive", pictures.JPEG_PROGRESSIVE_64],
    ])("a well-formed %s image reads as the library reads it", async (_name, strip) => {
        const parameters = {
            tileWidth: 64,
            tileHeight: 64,
            bitsPerSample: [8],
            predictor: 1,
            planarConfiguration: 1,
        };
        const expected = await (await getDecoder(JPEG, parameters)).decode(strip.slice().buffer);
        const result = await read(JPEG, strip);
        expect(Array.from(result.rasters[0] ?? [])).toEqual(Array.from(new Uint8Array(expected)));
        // And it is the picture: a lossy ramp stays near the ramp.
        const furthest = ramp.reduce(
            (most, value, i) => Math.max(most, Math.abs(value - (result.rasters[0]?.[i] ?? 0))),
            0
        );
        expect(furthest).toBeLessThan(24);
    });
});

describe("WebP", () => {
    /** Stands for the browser's decoder, absent here, and tells whether it was asked. */
    const browser = (): ReturnType<typeof vi.fn> => {
        const decode = vi.fn(async () => {
            throw new Error("asked");
        });
        vi.stubGlobal("createImageBitmap", decode);
        vi.stubGlobal("OffscreenCanvas", class {});
        return decode;
    };

    it.each([
        ["lossy", pictures.WEBP_LOSSY_64],
        ["lossless", pictures.WEBP_LOSSLESS_64],
        ["extended", pictures.WEBP_EXTENDED_64],
    ])("%s: the dimensions of the header are held to the block", async (_name, picture) => {
        const decode = browser();
        for (const size of [
            [63, 64],
            [64, 63],
        ] as const) {
            expect(await refusalOf(decodeBlock(WEBP, picture, size))).toBe("decoded-too-large");
        }
        expect(decode).not.toHaveBeenCalled();
        await expect(decodeBlock(WEBP, picture, [64, 64])).rejects.toThrow("asked");
    });

    it("the browser is asked for a picture that fits, and only then", async () => {
        const decode = browser();
        expect(await refusalOf(read(WEBP, pictures.WEBP_LOSSY_64))).toMatchObject({
            message: expect.stringContaining("asked"),
        });
        expect(decode).toHaveBeenCalledTimes(1);
        const small = { width: 32, height: 32 };
        expect(await refusalOf(read(WEBP, pictures.WEBP_LOSSY_64, small))).toBe(
            "decoded-too-large"
        );
        expect(decode).toHaveBeenCalledTimes(1);
    });

    it("another image format does not reach the browser", async () => {
        const decode = browser();
        expect(await refusalOf(read(WEBP, pictures.JPEG_1024))).toMatchObject({
            message: expect.stringContaining("Corrupt WebP block"),
        });
        expect(decode).not.toHaveBeenCalled();
    });
});

describe("LERC", () => {
    const flat = lerc2Of({ width: 64, height: 64 });
    const huge = lerc2Of({ width: 65535, height: 65535 });

    it("a constant image of 65,535 pixels, in 62 bytes, is refused", async () => {
        expect(huge).toHaveLength(62);
        expect(await refusalOf(read(LERC, huge, { lercParameters: [2, 0] }))).toBe(
            "decoded-too-large"
        );
    });

    it("so is it under the Deflate and the Zstandard a TIFF may add", async () => {
        const deflated = deflateSync(huge);
        const squeezed = new Uint8Array(zstdCompressSync(huge));
        expect(await refusalOf(read(LERC, deflated, { lercParameters: [2, 1] }))).toBe(
            "decoded-too-large"
        );
        expect(await refusalOf(read(LERC, squeezed, { lercParameters: [2, 2] }))).toBe(
            "decoded-too-large"
        );
    });

    it("the added compression cannot inflate without bound either", async () => {
        const zeros = new Uint8Array(4 * MB);
        for (const [added, strip] of [
            [1, deflateSync(zeros)],
            [2, new Uint8Array(zstdCompressSync(zeros))],
        ] as const) {
            expect(await refusalOf(read(LERC, strip, { lercParameters: [2, added] }))).toBe(
                "decoded-too-large"
            );
        }
    });

    it("an image chained behind the first is left out, whatever it says", async () => {
        const chained = concat(flat, huge);
        const result = await read(LERC, chained, { lercParameters: [2, 0] });
        expect(result.rasters[0]).toHaveLength(64 * 64);
    });

    const tags = { LercParameters: [2, 0] };

    it("a tile or a code table larger than any encoder writes is refused", async () => {
        const size = { width: 64, height: 64 };
        const wide = lerc2Of({ ...size, microBlock: 1 << 20, codes: [0, 256] });
        const codes = lerc2Of({ ...size, codes: [0, 0x7fffffff] });
        for (const image of [wide, codes]) {
            await expect(decodeBlock(LERC, image, [64, 64], tags)).rejects.toThrow(
                "Corrupt LERC block"
            );
        }
        // A table of the usual size goes through to the library, which finds no code in this one.
        const usual = await refusalOf(
            decodeBlock(LERC, lerc2Of({ ...size, codes: [0, 256] }), [64, 64], tags)
        );
        expect(String(usual)).not.toContain("[GeoLeaf COG]");
    });

    it("the first version of the format is held to the same", async () => {
        const decoded = await decodeBlock(LERC, lerc1Of(8, 8), [8, 8], tags);
        expect(Array.from(new Float32Array(decoded.buffer))).toEqual(
            Array.from({ length: 64 }, (_, i) => i)
        );
        expect(await refusalOf(decodeBlock(LERC, lerc1Of(8, 8), [4, 4], tags))).toBe(
            "decoded-too-large"
        );
        await expect(decodeBlock(LERC, lerc1Of(8, 8, 60000), [8, 8], tags)).rejects.toThrow(
            "Corrupt LERC block"
        );
    });

    it("a header cut short is a corrupt block", async () => {
        await expect(decodeBlock(LERC, flat.slice(0, 20), [64, 64], tags)).rejects.toThrow(
            "Corrupt LERC block"
        );
    });

    it.each([
        ["alone", 0, (data: Uint8Array) => data],
        ["under Deflate", 1, (data: Uint8Array) => deflateSync(data)],
        ["under Zstandard", 2, (data: Uint8Array) => zstdCompressSync(data)],
    ] as const)("a well-formed image reads, %s", async (_name, added, pack) => {
        const image = lerc2Of({ width: 64, height: 64, value: 77 });
        const result = await read(LERC, new Uint8Array(pack(image)), {
            lercParameters: [2, added],
        });
        expect(Array.from(result.rasters[0] ?? [])).toEqual(new Array(64 * 64).fill(77));
    });
});
