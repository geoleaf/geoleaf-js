/*!
 * @geoleaf/mcp — what a GeoTIFF header says, read from its first bytes
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A GeoTIFF tells in its first image directory how large it is, where it lies and in which system,
 * and whether it is cut in tiles; a cloud-optimised one (COG) adds reduced copies, the overviews,
 * and puts every directory before the pixels — so a map reads it by byte ranges. All of that is in
 * the bytes `inspect_source` already holds: this reads them and nothing more.
 *
 * Every offset in the file is the third party's. A directory or a value outside the bytes held is
 * not followed, a directory chain is followed at most {@link MAX_IFDS} times and never twice
 * through the same offset, and a directory holding more than {@link MAX_ENTRIES} entries is
 * refused: a header that lies costs a few reads, never a loop or an allocation of its choosing.
 */

/** Directories followed along the chain, the first included. */
const MAX_IFDS = 32;

/** Entries read in one directory; a real one holds a few dozen. */
const MAX_ENTRIES = 512;

/** Values read from one tag: the tie points, the GeoKeys. */
const MAX_VALUES = 4096;

const TAG = {
    subfileType: 254,
    width: 256,
    height: 257,
    tileWidth: 322,
    tileHeight: 323,
    pixelScale: 33550,
    tiepoint: 33922,
    geoKeys: 34735,
} as const;

/** Byte size of a TIFF field type, by its number; 0 for a type not read. */
const TYPE_SIZE: Readonly<Record<number, number>> = {
    1: 1,
    2: 1,
    3: 2,
    4: 4,
    5: 8,
    6: 1,
    7: 1,
    8: 2,
    9: 4,
    10: 8,
    11: 4,
    12: 8,
    16: 8,
    17: 8,
    18: 8,
};

/** What the header says. */
interface TiffHeader {
    readonly byteOrder: "little" | "big";
    readonly bigTiff: boolean;
    readonly width: number | null;
    readonly height: number | null;
    readonly tiled: boolean;
    /** Reduced copies found among the directories held. */
    readonly overviews: number;
    /** True when a later directory lies beyond the bytes held: the count may be short. */
    readonly directoriesBeyondHead: boolean;
    /** Marked COG by its writer, or tiled with overviews and every directory up front. */
    readonly cog: boolean;
    /** `EPSG:n` from the GeoKeys, when given. */
    readonly crs: string | null;
    /** `[x, y]` size of a pixel, in the units of {@link crs}. */
    readonly pixelSize: readonly [number, number] | null;
    /** `[west, south, east, north]`, in the units of {@link crs}. */
    readonly bounds: readonly [number, number, number, number] | null;
}

/** A reader over the bytes held, which answers `null` past their end. */
class Bytes {
    private readonly view: DataView;

    constructor(
        readonly bytes: Uint8Array,
        private readonly little: boolean
    ) {
        this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    }

    holds(at: number, size: number): boolean {
        return Number.isSafeInteger(at) && at >= 0 && at + size <= this.bytes.byteLength;
    }

    /** An unsigned whole number of 1, 2, 4 or 8 bytes; `null` outside the bytes held. */
    uint(at: number, size: number): number | null {
        if (!this.holds(at, size)) return null;
        if (size === 1) return this.view.getUint8(at);
        if (size === 2) return this.view.getUint16(at, this.little);
        if (size === 4) return this.view.getUint32(at, this.little);
        const big = this.view.getBigUint64(at, this.little);
        return big <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(big) : null;
    }

    double(at: number): number | null {
        return this.holds(at, 8) ? this.view.getFloat64(at, this.little) : null;
    }
}

/** One directory entry: its type, its count, and where its values start. */
interface Entry {
    readonly type: number;
    readonly count: number;
    readonly at: number;
}

/** The entries of the directory at `at`, keyed by tag, and the offset of the next one. */
function directoryAt(
    b: Bytes,
    at: number,
    isBig: boolean
): { entries: Map<number, Entry>; next: number } | null {
    const count = b.uint(at, isBig ? 8 : 2);
    if (count === null || count > MAX_ENTRIES) return null;
    const first = at + (isBig ? 8 : 2);
    const width = isBig ? 20 : 12;
    const inline = isBig ? 8 : 4;
    const entries = new Map<number, Entry>();
    for (let i = 0; i < count; i++) {
        const e = first + i * width;
        const tag = b.uint(e, 2);
        const type = b.uint(e + 2, 2);
        const n = b.uint(e + 4, isBig ? 8 : 4);
        if (tag === null || type === null || n === null) return null;
        const size = (TYPE_SIZE[type] ?? 0) * n;
        const valueAt = e + (isBig ? 12 : 8);
        const offset = size <= inline ? valueAt : b.uint(valueAt, isBig ? 8 : 4);
        if (offset !== null) entries.set(tag, { type, count: n, at: offset });
    }
    const next = b.uint(first + count * width, isBig ? 8 : 4);
    return next === null ? null : { entries, next };
}

/** The `index`-th value of an entry, as a number; `null` when not held or of a type not read. */
function valueOf(b: Bytes, e: Entry | undefined, index = 0): number | null {
    if (e === undefined || index >= e.count) return null;
    const size = TYPE_SIZE[e.type] ?? 0;
    const at = e.at + index * size;
    if (e.type === 12) return b.double(at);
    return e.type === 3 || e.type === 4 || e.type === 16 || e.type === 1 ? b.uint(at, size) : null;
}

/** The EPSG code the GeoKeys name: the projected system, else the geographic one. */
function epsgOf(b: Bytes, keys: Entry | undefined): string | null {
    const n = Math.min(valueOf(b, keys, 3) ?? 0, MAX_VALUES);
    let geographic: number | null = null;
    for (let k = 0; k < n; k++) {
        const id = valueOf(b, keys, 4 + 4 * k);
        const location = valueOf(b, keys, 5 + 4 * k);
        const value = valueOf(b, keys, 7 + 4 * k);
        // Only keys whose value sits in the directory itself (location 0) are codes.
        if (location !== 0 || value === null || value === 32767) continue;
        if (id === 3072) return `EPSG:${value}`;
        if (id === 2048) geographic = value;
    }
    return geographic === null ? null : `EPSG:${geographic}`;
}

/** The writer's mark of a COG, in the text GDAL puts right after the header. */
function markedCog(bytes: Uint8Array, from: number): boolean {
    const text = new TextDecoder("latin1").decode(bytes.subarray(from, from + 512));
    return text.startsWith("GDAL_STRUCTURAL_METADATA_SIZE=") && /LAYOUT=COG/.test(text);
}

function placed(
    b: Bytes,
    entries: Map<number, Entry>,
    width: number | null,
    height: number | null
): Pick<TiffHeader, "pixelSize" | "bounds"> {
    const sx = valueOf(b, entries.get(TAG.pixelScale), 0);
    const sy = valueOf(b, entries.get(TAG.pixelScale), 1);
    const tie = entries.get(TAG.tiepoint);
    const [i, j, x, y] = [0, 1, 3, 4].map((k) => valueOf(b, tie, k));
    if (sx === null || sy === null || !(sx > 0) || !(sy > 0))
        return { pixelSize: null, bounds: null };
    if (
        [i, j, x, y].some((v) => v === null || v === undefined) ||
        width === null ||
        height === null
    )
        return { pixelSize: [sx, sy], bounds: null };
    const west = (x as number) - (i as number) * sx;
    const north = (y as number) + (j as number) * sy;
    const bounds = [west, north - height * sy, west + width * sx, north] as const;
    return { pixelSize: [sx, sy], bounds: bounds.every(Number.isFinite) ? bounds : null };
}

/**
 * The reduced copies along the directory chain after the first, within the bytes held: at most
 * {@link MAX_IFDS} directories, none visited twice. `beyond` when the chain leaves the bytes held.
 */
function overviewsAlong(
    b: Bytes,
    firstAt: number,
    after: number,
    isBig: boolean
): { overviews: number; beyond: boolean } {
    let overviews = 0;
    const seen = new Set([firstAt]);
    for (let next = after, n = 1; next !== 0 && n < MAX_IFDS; n++) {
        if (seen.has(next)) break;
        const dir = directoryAt(b, next, isBig);
        if (dir === null) return { overviews, beyond: true };
        seen.add(next);
        if (((valueOf(b, dir.entries.get(TAG.subfileType)) ?? 0) & 1) === 1) overviews++;
        next = dir.next;
    }
    return { overviews, beyond: false };
}

/**
 * Reads a TIFF header from the first bytes of a file.
 *
 * @param bytes - The bytes held, from the first.
 * @returns What the first directory says, with the overviews counted along the chain within the
 *   bytes held; `null` when the bytes are not a TIFF or its first directory is not within them.
 */
export function readTiffHeader(bytes: Uint8Array): TiffHeader | null {
    const order = String.fromCharCode(bytes[0] ?? 0, bytes[1] ?? 0);
    if (order !== "II" && order !== "MM") return null;
    const b = new Bytes(bytes, order === "II");
    const version = b.uint(2, 2);
    if (version !== 42 && version !== 43) return null;
    const isBig = version === 43;
    const firstAt = isBig ? b.uint(8, 8) : b.uint(4, 4);
    if (firstAt === null) return null;
    const first = directoryAt(b, firstAt, isBig);
    if (first === null) return null;
    const width = valueOf(b, first.entries.get(TAG.width));
    const height = valueOf(b, first.entries.get(TAG.height));
    const isTiled = first.entries.has(TAG.tileWidth) && first.entries.has(TAG.tileHeight);
    const { overviews, beyond: isBeyond } = overviewsAlong(b, firstAt, first.next, isBig);
    return {
        byteOrder: order === "II" ? "little" : "big",
        bigTiff: isBig,
        width,
        height,
        tiled: isTiled,
        overviews,
        directoriesBeyondHead: isBeyond,
        cog: markedCog(bytes, isBig ? 16 : 8) || (isTiled && overviews > 0 && !isBeyond),
        crs: epsgOf(b, first.entries.get(TAG.geoKeys)),
        ...placed(b, first.entries, width, height),
    };
}
