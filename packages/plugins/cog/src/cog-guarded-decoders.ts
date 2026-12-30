/*!
 * GeoLeaf COG Plugin — Library decoders that read a block only after its header was checked
 *
 * JPEG, WebP and LERC blocks carry their own dimensions, and the library allocates what they
 * say. Those three keep the library's decoder; what comes first is a reading of the header, and
 * a refusal when it asks for more pixels than the block has.
 * @internal Not part of the public API.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { getDecoder, type GeoTIFFImage } from "geotiff";
import {
    decodedBlockBytes,
    inflateBounded,
    overflow,
    zstdBounded,
    type BlockParameters,
} from "./cog-bounded-decoders.js";

/** The pool of workers `readRasters` takes, of which only `bindParameters` is ever called. */
type DecoderPool = NonNullable<NonNullable<Parameters<GeoTIFFImage["readRasters"]>[0]>["pool"]>;

type LibraryParameters = Parameters<typeof getDecoder>[1];

/** What the library hands a decoder, with the tags two of the codecs add. */
type CodecParameters = LibraryParameters &
    BlockParameters & {
        readonly JPEGTables?: ArrayLike<number>;
        readonly LercParameters?: ArrayLike<number>;
    };

function corrupt(format: string): Error {
    return new Error(`[GeoLeaf COG] Corrupt ${format} block.`);
}

/** Reads a header; one cut short, where the view has no such byte, is a corrupt block. */
function readHeader<T>(format: string, read: () => T): T {
    try {
        return read();
    } catch (error) {
        throw error instanceof RangeError ? corrupt(format) : error;
    }
}

/** Refuses dimensions that go past those of the block. */
function assertWithin(width: number, height: number, block: BlockParameters): void {
    if (width <= block.tileWidth && height <= block.tileHeight) return;
    throw overflow(decodedBlockBytes(block));
}

// ─── JPEG ─────────────────────────────────────────────────────────────────────

/** Encoders pad a picture to whole coding units, of 16 pixels at most in common use. */
const JPEG_UNIT = 16;
const JPEG_MAX_COMPONENTS = 4;
const JPEG_MAX_SAMPLING = 4;

const isFrameMarker = (marker: number): boolean => marker >= 0xffc0 && marker <= 0xffc2;
const isDataMarker = (marker: number): boolean =>
    (marker >= 0xffe0 && marker <= 0xffef) || marker === 0xfffe;

/** Bytes the quantisation tables of one segment take, read as the library reads them. */
function skipQuantisation(data: Uint8Array, at: number, end: number): number {
    let next = at;
    while (next < end) next += (data[next] ?? 0) >> 4 === 0 ? 65 : 129;
    return next;
}

/** Bytes the Huffman tables of one segment take, read as the library reads them. */
function skipHuffman(data: Uint8Array, at: number, length: number): number {
    let next = at;
    for (let read = 2; read < length;) {
        let values = 0;
        for (let i = 1; i <= 16; i++) values += data[next + i] ?? 0;
        next += 17 + values;
        read += 17 + values;
    }
    return next;
}

/** Two bytes, most significant first; past the end, zeros, as the library reads them. */
function wordAt(data: Uint8Array, at: number): number {
    return ((data[at] ?? 0) << 8) | (data[at + 1] ?? 0);
}

/** An unknown marker: the library steps back when the byte before it opened a real one. */
function resumeAt(data: Uint8Array, at: number): number {
    const code = data[at - 2] ?? 0;
    if (data[at - 3] === 0xff && code >= 0xc0 && code <= 0xfe) return at - 3;
    throw corrupt("JPEG");
}

/** Where the library reads on after a segment, `at` being the offset that follows its marker. */
function afterSegment(data: Uint8Array, marker: number, at: number): number {
    const length = wordAt(data, at);
    if (isFrameMarker(marker)) return at + 8 + 3 * (data[at + 7] ?? 0);
    if (isDataMarker(marker)) return at + Math.max(2, length);
    switch (marker) {
        case 0xffdb:
            return skipQuantisation(data, at + 2, at + length);
        case 0xffc4:
            return skipHuffman(data, at + 2, length);
        case 0xffdd:
            return at + 4;
        case 0xffff:
            return data[at] === 0xff ? at : at - 1;
        case 0xff00:
            return at;
        default:
            return resumeAt(data, at);
    }
}

/**
 * Where the frames of a JPEG stream start: the offset that follows each frame marker.
 *
 * Up to the first scan, the segments are walked as the library walks them, so that two bytes of
 * a table or of a comment are not taken for a frame. From the first scan on, every such pair
 * counts: a scan never holds one, and where the library resumes after it depends on its bits.
 */
function jpegFrames(data: Uint8Array): number[] {
    const frames: number[] = [];
    if (wordAt(data, 0) !== 0xffd8) throw corrupt("JPEG");
    let at = 2;
    while (at < data.length) {
        const marker = wordAt(data, at);
        at += 2;
        if (marker === 0xffd9) return frames;
        if (marker === 0xffda) break;
        if (isFrameMarker(marker)) frames.push(at);
        at = afterSegment(data, marker, at);
    }
    for (; at + 1 < data.length; at++) {
        if (isFrameMarker(wordAt(data, at))) frames.push(at + 2);
    }
    return frames;
}

/**
 * Checks the frame of a JPEG block, and that its shared tables hold none.
 *
 * @throws {CogRefusedError} `decoded-too-large` when the frame is larger than the block, has
 *   more components than a picture, or is not alone.
 */
function assertJpegFits(
    block: Uint8Array,
    tables: ArrayLike<number> | undefined,
    parameters: BlockParameters
): void {
    const refusal = overflow(decodedBlockBytes(parameters));
    if (tables && jpegFrames(Uint8Array.from(tables)).length > 0) throw refusal;
    const frames = jpegFrames(block);
    if (frames.length > 1) throw refusal;
    for (const at of frames) {
        const padded = (size: number): number => Math.ceil(size / JPEG_UNIT) * JPEG_UNIT;
        assertWithin(wordAt(block, at + 5), wordAt(block, at + 3), {
            ...parameters,
            tileWidth: padded(parameters.tileWidth),
            tileHeight: padded(parameters.tileHeight),
        });
        const components = block[at + 7] ?? 0;
        if (components > JPEG_MAX_COMPONENTS) throw refusal;
        for (let i = 0; i < components; i++) {
            const sampling = block[at + 9 + 3 * i] ?? 0;
            if (Math.max(sampling >> 4, sampling & 15) > JPEG_MAX_SAMPLING) throw refusal;
        }
    }
}

// ─── WebP ─────────────────────────────────────────────────────────────────────

const ascii = (data: Uint8Array, at: number, length: number): string =>
    String.fromCharCode(...data.subarray(at, at + length));

/** The width and the height a WebP file announces, whichever of its three headers it has. */
function webpSize(data: Uint8Array): [width: number, height: number] {
    if (ascii(data, 0, 4) !== "RIFF" || ascii(data, 8, 4) !== "WEBP") {
        throw corrupt("WebP");
    }
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    switch (ascii(data, 12, 4)) {
        case "VP8 ":
            return [view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff];
        case "VP8L": {
            const bits = view.getUint32(21, true);
            return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
        }
        case "VP8X":
            return [
                (view.getUint32(24, true) & 0xffffff) + 1,
                (view.getUint32(26, true) >>> 8) + 1,
            ];
        default:
            throw corrupt("WebP");
    }
}

/**
 * Checks that a WebP block is one, and no larger than its block: the browser decodes it, and
 * would decode any image format it knows. A larger picture and another format are both refused.
 */
function assertWebpFits(block: Uint8Array, parameters: BlockParameters): void {
    const [width, height] = readHeader("WebP", () => webpSize(block));
    assertWithin(width, height, parameters);
}

// ─── LERC ─────────────────────────────────────────────────────────────────────

const LERC1 = "CntZImage";
const LERC2 = "Lerc2 ";
/** Bytes per sample of each type a Lerc2 header may name. */
const LERC_SAMPLE_BYTES = [1, 1, 2, 2, 4, 4, 4, 8];
/** Largest side of a Lerc2 tile, and largest code table: the limits of the reference decoder. */
const LERC_MAX_TILE = 32;
const LERC_MAX_CODES = 32768;

/** Where a signature is found again past the start, or the end of the data. */
function nextSignature(data: Uint8Array, signature: string): number {
    for (let at = data.indexOf(signature.charCodeAt(0), 1); at > 0;) {
        if (ascii(data, at, signature.length) === signature) return at;
        at = data.indexOf(signature.charCodeAt(0), at + 1);
    }
    return data.length;
}

/** What follows the header of a Lerc2 image: where, and the bytes of its range of values. */
interface Lerc2Body {
    readonly at: number;
    readonly version: number;
    /** Bytes of one end of the range of values, written from version 4 on. */
    readonly range: number;
}

/** Whether the pixels of a Lerc2 image may be Huffman codes: 8-bit samples, kept exactly. */
function mayHoldCodes(view: DataView, { at, version }: Lerc2Body): boolean {
    const isConstant = view.getFloat64(at - 8, true) === view.getFloat64(at - 16, true);
    const isByte = view.getInt32(at - 28, true) <= 1;
    const isLossless = Math.abs(view.getFloat64(at - 24, true) - 0.5) < 0.00001;
    return version > 1 && isByte && isLossless && !isConstant;
}

/** Refuses a table of Huffman codes larger than any encoder writes: each code is an object. */
function assertLercCodes(view: DataView, body: Lerc2Body): void {
    if (!mayHoldCodes(view, body)) return;
    const maskBytes = view.getUint32(body.at, true);
    const at = body.at + 4 + maskBytes + (body.version >= 4 ? 2 * body.range : 0);
    if (at + 18 > view.byteLength) return;
    const isOneSweep = view.getUint8(at) !== 0;
    if (isOneSweep || view.getUint8(at + 1) === 0) return;
    const codes = view.getInt32(at + 14, true) - view.getInt32(at + 10, true);
    if (codes > LERC_MAX_CODES) throw corrupt("LERC");
}

function assertLerc2Fits(view: DataView, parameters: BlockParameters): void {
    const version = view.getInt32(6, true);
    const sizeAt = version >= 3 ? 14 : 10;
    const height = view.getUint32(sizeAt, true);
    const width = view.getUint32(sizeAt + 4, true);
    const depth = version >= 4 ? view.getUint32(sizeAt + 8, true) : 1;
    const rest = sizeAt + (version >= 4 ? 12 : 8);
    const tile = view.getInt32(rest + 4, true);
    const sampleBytes = LERC_SAMPLE_BYTES[view.getInt32(rest + 12, true)];
    if (sampleBytes === undefined || depth < 1 || tile < 1 || tile > LERC_MAX_TILE) {
        throw corrupt("LERC");
    }
    assertWithin(width, height, parameters);
    const limit = decodedBlockBytes(parameters);
    if (width * height * depth * sampleBytes > limit) throw overflow(limit);
    assertLercCodes(view, { at: rest + 40, version, range: depth * sampleBytes });
}

function assertLerc1Fits(view: DataView, parameters: BlockParameters): void {
    assertWithin(view.getUint32(22, true), view.getUint32(18, true), parameters);
    const pixelsAt = 50 + view.getUint32(42, true);
    const blocks = view.getUint32(pixelsAt, true) * view.getUint32(pixelsAt + 4, true);
    // Every block of pixels takes at least one byte.
    if (blocks > view.byteLength) throw corrupt("LERC");
}

/**
 * Checks a LERC block and gives back its first image, the only one the library's decoder keeps
 * of all those it would decode.
 *
 * @throws {CogRefusedError} `decoded-too-large` when the image is larger than the block.
 * @throws {Error} When the header is not one a LERC encoder writes.
 */
function firstLercImage(data: Uint8Array, parameters: BlockParameters): Uint8Array {
    const isFirstVersion = ascii(data, 0, LERC1.length) === LERC1;
    if (!isFirstVersion && ascii(data, 0, LERC2.length) !== LERC2) throw corrupt("LERC");
    const image = data.slice(0, nextSignature(data, isFirstVersion ? LERC1 : LERC2));
    const view = new DataView(image.buffer);
    readHeader("LERC", () =>
        isFirstVersion ? assertLerc1Fits(view, parameters) : assertLerc2Fits(view, parameters)
    );
    return image;
}

/** The compression a TIFF may add on top of LERC, by the second value of its parameters. */
const LERC_DEFLATE = 1;
const LERC_ZSTD = 2;

/** Undoes the compression added on top of LERC. Twice the pixels is more than LERC ever takes. */
async function lercBytes(
    block: ArrayBufferLike,
    parameters: CodecParameters
): Promise<ArrayBufferLike> {
    const added = parameters.LercParameters?.[1];
    const limit = 2 * decodedBlockBytes(parameters) + 4096;
    if (added === LERC_DEFLATE) return inflateBounded(block, limit);
    if (added === LERC_ZSTD) return zstdBounded(block, limit);
    return block;
}

// ─── The library's decoders, behind the checks ────────────────────────────────

const JPEG = 7;
const LERC = 34887;
const WEBP = 50001;

/** The block as the library's decoder may have it, or a refusal. */
async function checked(
    compression: number,
    block: ArrayBufferLike,
    parameters: CodecParameters
): Promise<ArrayBufferLike> {
    if (compression === JPEG) {
        assertJpegFits(new Uint8Array(block), parameters.JPEGTables, parameters);
    } else if (compression === WEBP) {
        assertWebpFits(new Uint8Array(block), parameters);
    } else if (compression === LERC) {
        const data = new Uint8Array(await lercBytes(block, parameters));
        return firstLercImage(data, parameters).buffer;
    }
    return block;
}

/** The parameters of the library's decoder: the compression added on top of LERC is undone. */
function decoderParameters(compression: number, given: CodecParameters): CodecParameters {
    const added = given.LercParameters?.[1];
    if (compression !== LERC || (added !== LERC_DEFLATE && added !== LERC_ZSTD)) return given;
    return { ...given, LercParameters: [given.LercParameters?.[0] ?? 0, 0] };
}

/**
 * The decoders of one image, in the shape `readRasters` takes a pool of workers in: it is the
 * one place where the library lets a block be seen before it is decoded.
 *
 * @param image The image about to be read: a strip has no more rows than it, whatever the file
 *   writes.
 */
export function guardedDecoders(image: GeoTIFFImage): DecoderPool {
    return {
        workerWrappers: null,
        destroy: async () => undefined,
        bindParameters(compression: number, given: CodecParameters) {
            const parameters = { ...given, tileHeight: image.getTileHeight() };
            let decoder: ReturnType<typeof getDecoder> | undefined;
            return {
                async decode(block: ArrayBufferLike): Promise<ArrayBufferLike> {
                    const safe = await checked(compression, block, parameters);
                    // Built after the first check: the JPEG decoder reads the shared tables at once.
                    decoder ??= getDecoder(compression, decoderParameters(compression, parameters));
                    return (await decoder).decode(safe);
                },
            };
        },
    };
}
