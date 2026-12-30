/*!
 * GeoLeaf COG Plugin — Decoders that cannot be made to inflate
 *
 * A TIFF block announces its compressed size; nothing announces what it inflates to. The size a
 * block SHOULD decode to is known, though: its width, its height and its sample sizes. The four
 * byte-oriented codecs of the format (Deflate, LZW, PackBits, Zstandard) are therefore decoded
 * here into a buffer of exactly that size, and a block that asks for one byte more is refused.
 * @internal Not part of the public API.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { addDecoder, BaseDecoder, type GeoTIFFImage } from "geotiff";
import Lerc from "lerc";
import { CogRefusedError } from "./cog-guards.js";
import { decodeZstd } from "./cog-zstd.js";

/** What a decoder is built with: the geometry of one block of the image. */
export interface BlockParameters {
    readonly tileWidth: number;
    readonly tileHeight: number;
    readonly bitsPerSample: number | ArrayLike<number>;
}

/**
 * Bytes one decoded block may hold: every sample of every pixel. An image stored one band per
 * block decodes to less, never to more. Each row ends on a whole byte.
 */
export function decodedBlockBytes(parameters: BlockParameters): number {
    const bits = parameters.bitsPerSample;
    const perPixel =
        typeof bits === "number" ? bits : Array.from(bits).reduce((sum, value) => sum + value, 0);
    return parameters.tileHeight * Math.ceil((parameters.tileWidth * perPixel) / 8);
}

/** The refusal of a block that asks for more than `limit` bytes. */
export function overflow(limit: number): CogRefusedError {
    return new CogRefusedError(
        "decoded-too-large",
        `a compressed block inflates past the ${limit} bytes its dimensions allow.`
    );
}

/**
 * Inflates a zlib stream into at most `limit` bytes.
 *
 * @throws {CogRefusedError} `decoded-too-large` as soon as the output passes `limit`.
 */
export async function inflateBounded(input: ArrayBufferLike, limit: number): Promise<ArrayBuffer> {
    const source = new Blob([new Uint8Array(input as ArrayBuffer)]).stream();
    const reader = source.pipeThrough(new DecompressionStream("deflate")).getReader();
    const out = new Uint8Array(limit);
    let filled = 0;
    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            if (filled + value.length > limit) {
                void reader.cancel().catch(() => undefined);
                throw overflow(limit);
            }
            out.set(value, filled);
            filled += value.length;
        }
    } catch (error) {
        // Bytes left after the end of the stream fail the read, once the block is whole: a
        // complete block is kept, as the unbounded decoder kept it.
        if (error instanceof CogRefusedError || filled < limit) throw error;
    }
    return out.buffer.slice(0, filled);
}

const LZW_CLEAR = 256;
const LZW_END = 257;
const LZW_FIRST_FREE = 258;
const LZW_TABLE = 4096;
const LZW_MIN_BITS = 9;
const LZW_MAX_BITS = 12;

/**
 * Decodes TIFF LZW (most significant bit first, code width raised one code early) into at most
 * `limit` bytes.
 *
 * @throws {CogRefusedError} `decoded-too-large` as soon as the output passes `limit`.
 * @throws {Error} On a code the table does not hold.
 */
export function lzwBounded(input: ArrayBufferLike, limit: number): ArrayBuffer {
    const bytes = new Uint8Array(input as ArrayBuffer);
    const prefix = new Uint16Array(LZW_TABLE);
    const last = new Uint8Array(LZW_TABLE);
    const first = new Uint8Array(LZW_TABLE);
    const lengthOf = new Uint32Array(LZW_TABLE);
    for (let i = 0; i < 256; i++) {
        last[i] = i;
        first[i] = i;
        lengthOf[i] = 1;
    }
    const out = new Uint8Array(limit);
    let filled = 0;
    let free = LZW_FIRST_FREE;
    let width = LZW_MIN_BITS;
    let bitAt = 0;
    let old = -1;

    const next = (): number => {
        if (bitAt + width > bytes.length * 8) return LZW_END;
        let code = 0;
        for (let i = 0; i < width; i++, bitAt++) {
            code = (code << 1) | (((bytes[bitAt >> 3] ?? 0) >> (7 - (bitAt & 7))) & 1);
        }
        return code;
    };
    const emit = (code: number, extra: number): void => {
        const length = (lengthOf[code] ?? 0) + (extra >= 0 ? 1 : 0);
        if (filled + length > limit) throw overflow(limit);
        let at = filled + (lengthOf[code] ?? 0);
        if (extra >= 0) out[at] = extra;
        for (let c = code; at > filled; c = prefix[c] ?? 0) out[--at] = last[c] ?? 0;
        filled += length;
    };
    const add = (from: number, byte: number): void => {
        if (free >= LZW_TABLE) return;
        prefix[free] = from;
        last[free] = byte;
        first[free] = first[from] ?? 0;
        lengthOf[free] = (lengthOf[from] ?? 0) + 1;
        free++;
    };

    for (let code = next(); code !== LZW_END; code = next()) {
        if (code === LZW_CLEAR) {
            free = LZW_FIRST_FREE;
            width = LZW_MIN_BITS;
            old = -1;
            continue;
        }
        if (code < free) {
            emit(code, -1);
            if (old >= 0) add(old, first[code] ?? 0);
        } else {
            if (old < 0 || code > free) throw new Error("[GeoLeaf COG] Corrupt LZW block.");
            emit(old, first[old] ?? 0);
            add(old, first[old] ?? 0);
        }
        old = code;
        if (free + 1 >= 1 << width) {
            // A full table takes no more entries until the next clear code.
            if (width < LZW_MAX_BITS) width++;
            else old = -1;
        }
    }
    return out.buffer.slice(0, filled);
}

/**
 * Decodes PackBits into at most `limit` bytes.
 *
 * @throws {CogRefusedError} `decoded-too-large` as soon as the output passes `limit`.
 */
export function packBitsBounded(input: ArrayBufferLike, limit: number): ArrayBuffer {
    const bytes = new Uint8Array(input as ArrayBuffer);
    const out = new Uint8Array(limit);
    let filled = 0;
    for (let i = 0; i < bytes.length;) {
        const header = ((bytes[i++] ?? 0) << 24) >> 24;
        const run = header < 0 ? 1 - header : header + 1;
        if (filled + run > limit) throw overflow(limit);
        if (header < 0) {
            out.fill(bytes[i++] ?? 0, filled, filled + run);
        } else {
            out.set(bytes.subarray(i, i + run), filled);
            i += run;
        }
        filled += run;
    }
    return out.buffer.slice(0, filled);
}

/**
 * Decodes Zstandard into at most `limit` bytes. Rejects as the other codecs do when the output
 * passes `limit`, and with a plain error on data that is not a Zstandard frame.
 */
export async function zstdBounded(input: ArrayBufferLike, limit: number): Promise<ArrayBufferLike> {
    const out = decodeZstd(new Uint8Array(input), limit, () => overflow(limit));
    return out.buffer.slice(0, out.length);
}

/**
 * The library's LERC decoder, less what it starts with: loading a WebAssembly Zstandard decoder,
 * which a page may forbid, even for a file that holds none. The compression added on top of LERC
 * is undone before a block gets here.
 */
class LercDecoder extends BaseDecoder {
    override decodeBlock(buffer: ArrayBufferLike): ArrayBufferLike {
        const { pixels } = Lerc.decode(buffer, {
            returnPixelInterleavedDims: this.parameters.planarConfiguration === 1,
        });
        const [first] = pixels;
        if (!first) throw new Error("[GeoLeaf COG] Corrupt LERC block.");
        return first.buffer;
    }
}

type Decode = (input: ArrayBufferLike, limit: number) => ArrayBufferLike | Promise<ArrayBufferLike>;

/** A decoder class of the library, bound to one bounded codec. */
function boundedDecoder(decode: Decode): typeof BaseDecoder {
    return class extends BaseDecoder {
        override decodeBlock(buffer: ArrayBufferLike): ArrayBufferLike | Promise<ArrayBufferLike> {
            return decode(buffer, decodedBlockBytes(this.parameters));
        }
    };
}

type Directory = GeoTIFFImage["fileDirectory"];
type BitsPerSample = InstanceType<typeof BaseDecoder>["parameters"]["bitsPerSample"];

/**
 * What a decoder needs to know of an image. The library's own reading takes the rows of a strip
 * as written, and « one strip » is commonly written as the largest number the field holds: a
 * strip has no more rows than the image.
 */
async function blockParameters(directory: Directory): Promise<{
    tileWidth: number;
    tileHeight: number;
    planarConfiguration: number;
    bitsPerSample: BitsPerSample;
    predictor: number;
}> {
    const read = async (tag: Parameters<Directory["loadValue"]>[0]): Promise<number> =>
        Number(await directory.loadValue(tag)) || 0;
    const isTiled = !directory.hasTag("StripOffsets");
    const rows = await read(isTiled ? "TileLength" : "ImageLength");
    return {
        tileWidth: await read(isTiled ? "TileWidth" : "ImageWidth"),
        tileHeight: isTiled ? rows : Math.min((await read("RowsPerStrip")) || rows, rows),
        planarConfiguration: await read("PlanarConfiguration"),
        // One size per band: a list, never read as a single number. The format's default is 1.
        bitsPerSample: (await directory.loadValue("BitsPerSample")) ?? 1,
        predictor: (await read("Predictor")) || 1,
    };
}

let installed = false;

/**
 * Replaces the library's Deflate, LZW, PackBits and Zstandard decoders by the bounded ones, and
 * its LERC decoder by one that loads nothing, once.
 * The registry is the one of the library copy bundled in this plugin: nothing outside it is touched.
 */
export function installBoundedDecoders(): void {
    if (installed) return;
    installed = true;
    addDecoder([8, 32946], async () => boundedDecoder(inflateBounded), blockParameters);
    addDecoder(5, async () => boundedDecoder(lzwBounded), blockParameters);
    addDecoder(32773, async () => boundedDecoder(packBitsBounded), blockParameters);
    addDecoder(50000, async () => boundedDecoder(zstdBounded), blockParameters);
    addDecoder(
        34887,
        async () => LercDecoder,
        async (directory) => {
            const LercParameters: unknown = await directory.loadValue("LercParameters");
            return { ...(await blockParameters(directory)), LercParameters };
        }
    );
}
