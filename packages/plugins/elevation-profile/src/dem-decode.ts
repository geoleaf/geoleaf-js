/*!
 * @geoleaf-plugins/elevation-profile — Elevation tiles, decoded
 *
 * From the pixels of a tile to altitudes, and from a position to the pixels around it. Pure: no
 * request, no canvas.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { isPlausible, valueAt } from "./geometry-elevation.js";
import type { Position } from "./elevation-outcome.js";

/** How a tile writes an altitude in a pixel. */
export type DemEncoding = "terrarium" | "mapbox";

/** The pixels of an image, four bytes each. */
export interface Pixels {
    readonly width: number;
    readonly height: number;
    readonly data: Uint8ClampedArray;
}

/** The altitudes of a tile. */
export interface DemTile {
    /** Pixels on a side. */
    readonly size: number;
    /** Row by row, in METRES; `NaN` where the pixel holds none. */
    readonly heights: Float32Array;
}

/**
 * Widest tile accepted. The widest in use is 512; a host answering far more would cost a
 * profile its memory.
 */
export const MAX_TILE_SIZE = 1024;

/**
 * Reads the altitudes of a tile.
 *
 * ⚠️ An altitude that cannot be one — noise, a wrong encoding, a transparent pixel — is a HOLE,
 * not a value: clamped, it would draw a cliff.
 *
 * @param pixels The image.
 * @param encoding How it writes altitudes.
 * @returns The altitudes, or `null` when the image is not a usable square.
 */
export function decodeDem(pixels: Pixels, encoding: DemEncoding): DemTile | null {
    const { width: size, height, data } = pixels;
    if (size !== height || size < 1 || size > MAX_TILE_SIZE) return null;
    const heights = new Float32Array(size * size);
    for (let i = 0; i < heights.length; i++) {
        const r = valueAt(data, i * 4);
        const g = valueAt(data, i * 4 + 1);
        const b = valueAt(data, i * 4 + 2);
        const h =
            encoding === "mapbox"
                ? -10000 + (r * 65536 + g * 256 + b) * 0.1
                : r * 256 + g + b / 256 - 32768;
        heights[i] = data[i * 4 + 3] !== 0 && isPlausible(h) ? h : NaN;
    }
    return { size, heights };
}

/** Where a position falls on the tile grid of a zoom, in TILES from the north-west corner. */
export function tilePoint([lon, lat]: Position, zoom: number): { x: number; y: number } {
    const n = 2 ** zoom;
    const sin = Math.sin((Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI) / 180);
    return {
        x: ((lon + 180) / 360) * n,
        y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * n,
    };
}

/** Index of a tile in a lookup, its column brought back on the globe. */
export function tileKey(x: number, y: number, zoom: number): string {
    const n = 2 ** zoom;
    return `${((x % n) + n) % n}/${y}`;
}

/**
 * Altitude at a position, interpolated between the four pixels around it — across two tiles, or
 * four, when it lies on an edge.
 *
 * A hole among the four leaves the three others to answer, unless it is the pixel the position
 * falls in: there, the source has nothing to say.
 *
 * @param at The position.
 * @param zoom Zoom of the tiles.
 * @param size Pixels on a side of a tile.
 * @param tiles The tiles loaded, by `tileKey`.
 * @returns The altitude in METRES, or `NaN`.
 */
export function heightAt(
    at: Position,
    zoom: number,
    size: number,
    tiles: ReadonlyMap<string, DemTile>
): number {
    const point = tilePoint(at, zoom);
    // A pixel stands for its centre, half a pixel from its corner.
    const px = point.x * size - 0.5;
    const py = point.y * size - 0.5;
    const x0 = Math.floor(px);
    const y0 = Math.floor(py);
    const fx = px - x0;
    const fy = py - y0;
    if (Number.isNaN(pixelAt(Math.round(px), Math.round(py), zoom, size, tiles))) return NaN;

    let sum = 0;
    let weight = 0;
    for (const [dx, dy, w] of [
        [0, 0, (1 - fx) * (1 - fy)],
        [1, 0, fx * (1 - fy)],
        [0, 1, (1 - fx) * fy],
        [1, 1, fx * fy],
    ] as const) {
        const h = pixelAt(x0 + dx, y0 + dy, zoom, size, tiles);
        if (Number.isNaN(h)) continue;
        sum += h * w;
        weight += w;
    }
    return weight > 0 ? sum / weight : NaN;
}

/** Altitude of one pixel of the whole grid, or `NaN` without its tile. */
function pixelAt(
    px: number,
    py: number,
    zoom: number,
    size: number,
    tiles: ReadonlyMap<string, DemTile>
): number {
    const tx = Math.floor(px / size);
    const ty = Math.floor(py / size);
    const tile = tiles.get(tileKey(tx, ty, zoom));
    if (!tile || tile.size !== size) return NaN;
    return valueAt(tile.heights, (py - ty * size) * size + (px - tx * size));
}
