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
}

const SHORT = 3;
const LONG = 4;
const DOUBLE = 12;

/**
 * Builds a little-endian, single-strip, 8-bit greyscale GeoTIFF covering the whole globe.
 */
export function tiffOf(image: TestImage): Uint8Array {
    const entries: Array<[tag: number, type: number, count: number, value: number]> = [];
    const doubles: Array<[index: number, values: number[]]> = [];
    const ifdAt = 8;
    const entryCount = image.tile === undefined ? 11 : 12;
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
        if (type === SHORT) view.setUint16(at + 8, value, true);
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
} {
    let requests = 0;
    return {
        requests: () => requests,
        fetch: async (_url, init) => {
            requests += 1;
            const range = new Headers(init?.headers).get("Range") ?? "";
            const match = /^bytes=(\d+)-(\d+)?/.exec(range);
            const begin = match ? Number(match[1]) : 0;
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
