/*!
 * GeoLeaf COG Plugin — Guards on what a file announces
 *
 * A TIFF is a chain of image directories, each naming where its blocks are and how long they
 * are. Every number in it is a claim of the file: the checks here are made before the library
 * acts on them.
 * @internal Not part of the public API, except {@link CogRefusedError}.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { GeoTIFF, GeoTIFFImage } from "geotiff";

/** Why a COG was refused. */
export type CogRefusalCode =
    "image-cycle" | "too-many-images" | "block-too-large" | "too-large" | "decoded-too-large";

/**
 * Thrown when a COG is refused on what it announces or on what it inflates to: a chain of images
 * that loops or never ends, compressed blocks larger than their pixels, more bytes than the load
 * allows.
 */
export class CogRefusedError extends Error {
    /** What was wrong. */
    readonly code: CogRefusalCode;

    constructor(code: CogRefusalCode, detail: string) {
        super(`[GeoLeaf COG] File refused (${code}): ${detail}`);
        this.name = "CogRefusedError";
        this.code = code;
    }
}

/** Least bytes the description of a file may take, whatever `maxBytes` the caller gave. */
const MIN_FIELD_BYTES = 16 * 1024 * 1024;

/**
 * Bounds what the fields of a file may make the library ask the host for.
 *
 * A field names how many values it holds, and the library asks for that many at once: the largest
 * count a file can write is a range of 32 GB, and nothing the host answers is checked before it is
 * held. The bytes of every field read are counted, before each request.
 *
 * @param tiff The file, just opened.
 * @param maxBytes Most bytes the load allows.
 * @returns To call once the sizes of the blocks are judged: blocks are no longer added up, since
 *   the library may ask for one again for each band, and only one request alone is bounded.
 */
export function boundFieldReads(tiff: GeoTIFF, maxBytes: number): () => void {
    const { source } = tiff;
    const ceiling = Math.max(maxBytes, MIN_FIELD_BYTES);
    const read = source.fetch.bind(source);
    let total = 0;
    let isCounting = true;
    source.fetch = (slices, signal) => {
        for (const { length } of slices) {
            const asked = (isCounting ? (total += length) : 0) || length;
            // Written so that a length that is no number is refused too.
            if (asked <= ceiling) continue;
            throw new CogRefusedError(
                "too-large",
                `its fields announce more than ${ceiling} bytes; raise \`maxBytes\`.`
            );
        }
        return read(slices, signal);
    };
    return () => {
        isCounting = false;
    };
}

/** Most images (full resolution, overviews, masks) one file may chain. */
const MAX_IMAGES = 128;

/**
 * Counts the images of a file by walking its chain of directories, one at a time.
 *
 * The library's own count follows the chain for as long as it goes: a directory that names
 * itself, or an earlier one, as its successor makes it read without end.
 *
 * @param tiff The opened file.
 * @returns The number of images.
 * @throws {CogRefusedError} `image-cycle` when a directory is reached twice, `too-many-images`
 *   past {@link MAX_IMAGES}.
 */
export async function countImages(tiff: GeoTIFF): Promise<number> {
    const seen = new Set<number>([tiff.firstIFDOffset]);
    for (let index = 0; index < MAX_IMAGES; index++) {
        const directory = await tiff.requestIFD(index);
        const next = directory.nextIFDByteOffset;
        if (!next) return index + 1;
        if (seen.has(next)) {
            throw new CogRefusedError("image-cycle", "an image names an earlier one as its next.");
        }
        seen.add(next);
    }
    throw new CogRefusedError("too-many-images", `more than ${MAX_IMAGES} images are chained.`);
}

/** A compressed block may be larger than its pixels by this much: twice, plus a header. */
const BLOCK_SLACK_FACTOR = 2;
const BLOCK_SLACK_BYTES = 4096;

/**
 * Checks the decoded size of the blocks an image is read from, on their dimensions alone.
 */
function assertDecodedBlocksFit(image: GeoTIFFImage, maxBytes: number): void {
    const width = image.getTileWidth();
    const height = image.getTileHeight();
    const blocks = Math.ceil(image.getWidth() / width) * Math.ceil(image.getHeight() / height);
    const perPixel = Math.max(image.getBytesPerPixel(), image.getSamplesPerPixel());
    const total = blocks * width * height * perPixel;
    // Written so that a size that is no number (a block with no width) is refused too.
    if (total <= maxBytes) return;
    throw new CogRefusedError(
        "too-large",
        `the blocks of the image decode to more than ${maxBytes} bytes; raise \`maxBytes\`.`
    );
}

/**
 * Checks the sizes an image announces for its blocks, before any is fetched.
 *
 * @param image The image about to be read.
 * @param maxBytes Most bytes the read may fetch, and most its blocks may decode to.
 * @throws {CogRefusedError} `block-too-large` when a block is announced larger than its pixels
 *   can take even uncompressed, `too-large` when the blocks add up past `maxBytes`, compressed
 *   or decoded.
 */
export async function assertBlocksFit(image: GeoTIFFImage, maxBytes: number): Promise<void> {
    assertDecodedBlocksFit(image, maxBytes);
    const directory = image.fileDirectory;
    const tag = directory.hasTag("TileByteCounts") ? "TileByteCounts" : "StripByteCounts";
    if (!directory.hasTag(tag)) return;
    const counts = (await directory.loadValue(tag)) as ArrayLike<number | bigint>;

    const blockPixels = image.getTileWidth() * image.getTileHeight();
    const perBlock =
        blockPixels * image.getBytesPerPixel() * BLOCK_SLACK_FACTOR + BLOCK_SLACK_BYTES;
    let total = 0;
    for (let i = 0; i < counts.length; i++) {
        const count = Number(counts[i]);
        if (count > perBlock) {
            throw new CogRefusedError(
                "block-too-large",
                `a block announces ${count} compressed bytes for ${blockPixels} pixels.`
            );
        }
        total += count;
        if (total > maxBytes) {
            throw new CogRefusedError(
                "too-large",
                `the image announces more than ${maxBytes} compressed bytes; raise \`maxBytes\`.`
            );
        }
    }
}
