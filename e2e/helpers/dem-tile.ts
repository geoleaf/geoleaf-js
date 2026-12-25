/**
 * Elevation tiles, built in memory — for the specs that need a `raster-dem` source
 * answered from the same origin, so that no third party decides their verdict.
 *
 * ⚠️ FLAT MEANS NO RELIEF (`flatDemTile`). A terrain draped over it stays level and a hillshade layer reading it
 * draws no shading: such a tile proves that a source exists, is requested and is read, never
 * what the engine renders from it.
 */
import { deflateSync, crc32 } from "node:zlib";

/** A PNG chunk: length, type, data, CRC over type and data. */
function pngChunk(type: string, data: Buffer): Buffer {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
}

/** Side of the tiles, in pixels. */
const SIZE = 256;

/**
 * A 256 px elevation tile whose altitude depends on the column alone.
 *
 * @param metres The altitude of a column, in METRES.
 * @returns The PNG, ready for `route.fulfill({ contentType: "image/png", body })`.
 */
function demTile(metres: (column: number) => number): Buffer {
    const header = Buffer.alloc(13);
    header.writeUInt32BE(SIZE, 0);
    header.writeUInt32BE(SIZE, 4);
    header.set([8, 2, 0, 0, 0], 8); // 8-bit, truecolour, no interlace
    const row = Buffer.alloc(1 + SIZE * 3);
    for (let x = 0; x < SIZE; x++) {
        // Terrarium: red × 256 + green + blue / 256 − 32768.
        const value = Math.round((metres(x) + 32768) * 256);
        row.set([(value >> 16) & 255, (value >> 8) & 255, value & 255], 1 + x * 3);
    }
    const pixels = Buffer.concat(Array.from({ length: SIZE }, () => row));
    return Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        pngChunk("IHDR", header),
        pngChunk("IDAT", deflateSync(pixels)),
        pngChunk("IEND", Buffer.alloc(0)),
    ]);
}

/**
 * A flat 256 px elevation tile.
 *
 * @param metres Its altitude, in METRES — sea level by default.
 * @returns The PNG, ready for `route.fulfill({ contentType: "image/png", body })`.
 */
export function flatDemTile(metres = 0): Buffer {
    return demTile(() => metres);
}

/**
 * A 256 px elevation tile that climbs then comes back down, west to east — the same altitude on
 * its two edges, so that a line crossing several of them meets no step.
 *
 * @returns The PNG, ready for `route.fulfill({ contentType: "image/png", body })`.
 */
export function hillDemTile(): Buffer {
    return demTile((x) => 500 + (SIZE / 2 - Math.abs(x - SIZE / 2)) * 2);
}
