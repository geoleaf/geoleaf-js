/*!
 * Test helpers — real TIFF bytes, and a host that serves their byte ranges.
 */

/** What one image of a test TIFF is made of. */
export interface TestImage {
    readonly width: number;
    readonly height: number;
    /** TIFF compression tag: 1 none, 5 LZW, 8 Deflate, 32773 PackBits. */
    readonly compression: number;
    /** The one strip of the image, already compressed. */
    readonly strip: Uint8Array;
    /** Where the next image is said to be: `"self"` makes the chain loop. Default: none. */
    readonly next?: "self";
    /** Side of a square block, the image being tiled. Default: one strip. */
    readonly tile?: number;
    /** Rows of the strip, as written in the file. Default: the height. */
    readonly rowsPerStrip?: number;
    /** A field whose values are elsewhere in the file, and how many it announces. */
    readonly field?: readonly [tag: number, count: number];
    /** Version of LERC, and the compression added on top: 0 none, 1 Deflate, 2 Zstandard. */
    readonly lercParameters?: readonly [version: number, added: number];
}

const SHORT = 3;
const LONG = 4;
const DOUBLE = 12;
/** StripByteCounts, which the image already has. */
const BYTE_COUNTS = 279;

/**
 * Builds a little-endian, single-strip, 8-bit greyscale GeoTIFF covering the whole globe.
 */
export function tiffOf(image: TestImage): Uint8Array {
    const entries: Array<[tag: number, type: number, count: number, value: number]> = [];
    const doubles: Array<[index: number, values: number[]]> = [];
    const ifdAt = 8;
    const entryCount =
        (image.tile === undefined ? 11 : 12) +
        (image.lercParameters === undefined ? 0 : 1) +
        (image.field === undefined || image.field[0] === BYTE_COUNTS ? 0 : 1);
    const ifdSize = 2 + entryCount * 12 + 4;
    const scaleAt = ifdAt + ifdSize;
    const tiepointAt = scaleAt + 3 * 8;
    const stripAt = tiepointAt + 6 * 8;

    entries.push([256, LONG, 1, image.width]);
    entries.push([257, LONG, 1, image.height]);
    entries.push([258, SHORT, 1, 8]);
    entries.push([259, SHORT, 1, image.compression]);
    entries.push([262, SHORT, 1, 1]);
    if (image.tile === undefined) {
        entries.push([273, LONG, 1, stripAt]);
        entries.push([277, SHORT, 1, 1]);
        entries.push([278, LONG, 1, image.rowsPerStrip ?? image.height]);
        entries.push([279, LONG, 1, image.strip.length]);
    } else {
        entries.push([277, SHORT, 1, 1]);
        entries.push([322, LONG, 1, image.tile]);
        entries.push([323, LONG, 1, image.tile]);
        entries.push([324, LONG, 1, stripAt]);
        entries.push([325, LONG, 1, image.strip.length]);
    }
    entries.push([33550, DOUBLE, 3, scaleAt]);
    doubles.push([scaleAt, [360 / image.width, 180 / image.height, 0]]);
    entries.push([33922, DOUBLE, 6, tiepointAt]);
    doubles.push([tiepointAt, [0, 0, 0, -180, 90, 0]]);

    if (image.lercParameters) {
        const [version, added] = image.lercParameters;
        entries.push([50674, SHORT, 2, version + added * 65536]);
    }

    if (image.field) {
        const [tag, count] = image.field;
        const own = entries.find(([known]) => known === tag);
        if (own) own[2] = count;
        else entries.push([tag, DOUBLE, count, stripAt]);
    }

    const file = new Uint8Array(stripAt + image.strip.length);
    const view = new DataView(file.buffer);
    file.set([0x49, 0x49]);
    view.setUint16(2, 42, true);
    view.setUint32(4, ifdAt, true);
    view.setUint16(ifdAt, entries.length, true);
    entries.forEach(([tag, type, count, value], i) => {
        const at = ifdAt + 2 + i * 12;
        view.setUint16(at, tag, true);
        view.setUint16(at + 2, type, true);
        view.setUint32(at + 4, count, true);
        if (type === SHORT && count === 1) view.setUint16(at + 8, value, true);
        else view.setUint32(at + 8, value, true);
    });
    view.setUint32(ifdAt + 2 + entries.length * 12, image.next === "self" ? ifdAt : 0, true);
    for (const [at, values] of doubles) {
        values.forEach((value, i) => view.setFloat64(at + i * 8, value, true));
    }
    file.set(image.strip, stripAt);
    return file;
}

/** A `fetch` that serves the byte ranges of one file, and counts the requests it answers. */
export function tiffHost(file: Uint8Array): {
    fetch: (url: string, init?: RequestInit) => Promise<Response>;
    requests: () => number;
    /** The largest range asked for, in bytes. */
    largest: () => number;
} {
    let requests = 0;
    let largest = 0;
    return {
        requests: () => requests,
        largest: () => largest,
        fetch: async (_url, init) => {
            requests += 1;
            const range = new Headers(init?.headers).get("Range") ?? "";
            const match = /^bytes=(\d+)-(\d+)?/.exec(range);
            const begin = match ? Number(match[1]) : 0;
            if (match?.[2]) largest = Math.max(largest, Number(match[2]) + 1 - begin);
            const end = Math.min(match?.[2] ? Number(match[2]) + 1 : file.length, file.length);
            const part = file.slice(begin, end);
            return {
                ok: true,
                status: 206,
                headers: new Headers({
                    "content-range": `bytes ${begin}-${end - 1}/${file.length}`,
                    "content-type": "image/tiff",
                }),
                arrayBuffer: async () => part.buffer,
            } as unknown as Response;
        },
    };
}

/** TIFF LZW, as a writer produces it: clear code first, width raised one code early. */
export function lzwEncode(data: Uint8Array): Uint8Array {
    const out: number[] = [];
    let pending = 0;
    let pendingBits = 0;
    let width = 9;
    let free = 258;
    let table = new Map<number, number>();
    const write = (code: number): void => {
        pending = (pending << width) | code;
        pendingBits += width;
        while (pendingBits >= 8) {
            out.push((pending >> (pendingBits - 8)) & 0xff);
            pendingBits -= 8;
        }
        pending &= (1 << pendingBits) - 1;
    };
    const grow = (): void => {
        free += 1;
        if (free === 4094) {
            write(256);
            table = new Map();
            free = 258;
            width = 9;
        } else if (free >= 1 << width) {
            width += 1;
        }
    };

    write(256);
    let current = -1;
    for (const byte of data) {
        if (current < 0) {
            current = byte;
            continue;
        }
        const key = current * 256 + byte;
        const known = table.get(key);
        if (known !== undefined) {
            current = known;
            continue;
        }
        write(current);
        table.set(key, free);
        grow();
        current = byte;
    }
    if (current >= 0) {
        write(current);
        grow();
    }
    write(257);
    if (pendingBits > 0) out.push((pending << (8 - pendingBits)) & 0xff);
    return Uint8Array.from(out);
}

/** PackBits, as literal runs of at most 128 bytes and repeat runs of at most 128. */
export function packBitsEncode(data: Uint8Array): Uint8Array {
    const out: number[] = [];
    for (let i = 0; i < data.length;) {
        let run = 1;
        while (run < 128 && i + run < data.length && data[i + run] === data[i]) run++;
        if (run > 1) {
            out.push(257 - run, data[i] ?? 0);
            i += run;
            continue;
        }
        const start = i;
        while (i < data.length && i - start < 128 && data[i + 1] !== data[i]) i++;
        out.push(i - start - 1, ...data.subarray(start, i));
    }
    return Uint8Array.from(out);
}

/** What a test LERC image is made of: enough to write a valid one, or one that lies. */
export interface TestLerc {
    readonly width: number;
    readonly height: number;
    /** The one value of every sample, the image being constant. Default: 0. */
    readonly value?: number;
    readonly microBlock?: number;
    /** First and last Huffman code of the table announced, in place of a constant image. */
    readonly codes?: readonly [first: number, last: number];
}

/** A Lerc2 image of version 2, the last without a checksum. */
export function lerc2Of(image: TestLerc): Uint8Array {
    const file = new Uint8Array(58 + 4 + 20);
    const view = new DataView(file.buffer);
    file.set(new TextEncoder().encode("Lerc2 "));
    view.setInt32(6, 2, true);
    view.setUint32(10, image.height, true);
    view.setUint32(14, image.width, true);
    view.setUint32(18, image.width * image.height, true);
    view.setInt32(22, image.microBlock ?? 8, true);
    view.setInt32(26, file.length, true);
    view.setInt32(30, 1, true);
    view.setFloat64(34, 0.5, true);
    const value = image.value ?? 0;
    view.setFloat64(42, value, true);
    view.setFloat64(50, image.codes ? value + 1 : value, true);
    if (!image.codes) return file.slice(0, 62);
    // Not stored as they are, Huffman; then a table: version, size, first and last code.
    file.set([0, 1], 62);
    [2, 256, ...image.codes].forEach((number, i) => view.setInt32(64 + i * 4, number, true));
    return file;
}

/** A Lerc1 image of one block of raw floating-point samples, or one that announces `blocks`. */
export function lerc1Of(width: number, height: number, blocks = 1): Uint8Array {
    const file = new Uint8Array(66 + 1 + width * height * 4);
    const view = new DataView(file.buffer);
    file.set(new TextEncoder().encode("CntZImage "));
    view.setInt32(10, 11, true);
    view.setInt32(14, 8, true);
    view.setUint32(18, height, true);
    view.setUint32(22, width, true);
    // No mask, and its largest value is 1: every sample is valid.
    view.setFloat32(46, 1, true);
    view.setUint32(50, blocks, true);
    view.setUint32(54, blocks, true);
    view.setUint32(58, 1 + width * height * 4, true);
    for (let i = 0; i < width * height; i++) view.setFloat32(67 + i * 4, i, true);
    return file;
}
