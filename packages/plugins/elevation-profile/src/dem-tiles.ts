/*!
 * @geoleaf-plugins/elevation-profile — Elevation tiles, fetched
 *
 * Which tiles a line needs, at which zoom, and how they are read. The plugin fetches them itself:
 * the engine's own query answers only for the tiles on screen, at the screen's zoom.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import {
    decodeDem,
    heightAt,
    MAX_TILE_SIZE,
    tileKey,
    tilePoint,
    type DemEncoding,
    type DemTile,
    type Pixels,
} from "./dem-decode.js";
import type { ElevationFailure, ElevationOutcome, Position } from "./elevation-outcome.js";
import { announcedImageSize } from "./tile-image-size.js";

/** Elevation tiles, checked and ready to be asked. */
export interface DemTiles {
    /** Address template, with `{z}`, `{x}` and `{y}`. */
    readonly url: string;
    readonly encoding: DemEncoding;
    /** Deepest zoom the host serves. */
    readonly maxZoom: number;
}

/**
 * Most tiles one line may take. A tile weighs 60 to 180 KB on the two public hosts measured: the
 * whole plan stays a few megabytes.
 */
const MAX_TILES = 24;

/** Coarsest zoom accepted: a pixel there is already half a kilometre wide. */
const MIN_ZOOM = 8;

/**
 * Deepest zoom read, whatever the host serves. Measured on a mountain path with two elevation
 * models, zooms 13, 14 and 15 differ by less than a metre, and each takes up to four times the
 * tiles of the one before.
 */
const DEEPEST_ZOOM = 13;

/** Tiles kept decoded, the least recently read leaving first. A 512 px one holds 1 MB. */
const CACHE_TILES = 32;

/**
 * Most bytes one tile may weigh. Ten times the heaviest measured: a host that sends more is not
 * serving an elevation tile.
 */
const MAX_TILE_BYTES = 2 * 1024 * 1024;

/** Bytes of an image read to learn the size it announces. */
const SIZE_PROBE_BYTES = 64 * 1024;

/** Time one tile is given, body included, in milliseconds. */
const TILE_TIMEOUT_MS = 10_000;

/**
 * Half a pixel of a 256 px tile, in TILES: how far outside its own tile a position may have to
 * read. The size of a tile is only known once one has arrived, so the narrowest in use counts.
 */
const EDGE = 1 / 512;

/** A tile of a plan. */
interface TileRef {
    readonly x: number;
    readonly y: number;
}

/** The tiles a line needs at one zoom, or `null` past the most allowed. */
function tilesAt(positions: readonly Position[], zoom: number): Map<string, TileRef> | null {
    const n = 2 ** zoom;
    const needed = new Map<string, TileRef>();
    for (const position of positions) {
        const { x, y } = tilePoint(position, zoom);
        for (const tx of new Set([Math.floor(x - EDGE), Math.floor(x + EDGE)])) {
            for (const ty of new Set([Math.floor(y - EDGE), Math.floor(y + EDGE)])) {
                if (ty < 0 || ty >= n) continue;
                needed.set(tileKey(tx, ty, zoom), { x: ((tx % n) + n) % n, y: ty });
            }
        }
        if (needed.size > MAX_TILES) return null;
    }
    return needed;
}

/**
 * The deepest zoom worth reading at which a line takes no more than `MAX_TILES` tiles.
 *
 * @param positions The points of the line.
 * @param maxZoom Deepest zoom the host serves.
 * @returns The zoom and its tiles, or `null` when even the coarsest zoom takes too many.
 */
export function planTiles(
    positions: readonly Position[],
    maxZoom: number
): { readonly zoom: number; readonly tiles: ReadonlyMap<string, TileRef> } | null {
    const deepest = Math.min(maxZoom, DEEPEST_ZOOM);
    for (let zoom = deepest; zoom >= Math.min(MIN_ZOOM, deepest); zoom--) {
        const tiles = tilesAt(positions, zoom);
        if (tiles) return { zoom, tiles };
    }
    return null;
}

/**
 * Reads the pixels of an image.
 *
 * The size the image announces is read first, from its bytes: an image that announces more than
 * the widest tile accepted, or whose format does not say, is never handed to the decoder.
 *
 * 🛑 The two `"none"` options are what keeps the altitudes true: a colour-managed or premultiplied
 * pixel looks the same and reads tens of metres off. And never an `<img>`: without CORS its canvas
 * refuses to be read, with no word of why.
 *
 * @throws {Error} When the image announces no size, or one no tile has.
 */
async function readPixels(blob: Blob): Promise<Pixels> {
    const head = new Uint8Array(await blob.slice(0, SIZE_PROBE_BYTES).arrayBuffer());
    const announced = announcedImageSize(head);
    if (!announced || Math.max(announced.width, announced.height) > MAX_TILE_SIZE) {
        throw new Error("not an elevation tile");
    }
    const bitmap = await createImageBitmap(blob, {
        colorSpaceConversion: "none",
        premultiplyAlpha: "none",
    });
    try {
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) throw new Error("no 2D context");
        context.drawImage(bitmap, 0, 0);
        return context.getImageData(0, 0, bitmap.width, bitmap.height);
    } finally {
        bitmap.close();
    }
}

/**
 * The body of a response as a blob, `null` once it has carried more than a tile weighs: the rest
 * is then let go of, unread.
 */
async function readTileBody(response: Response): Promise<Blob | null> {
    if (Number(response.headers.get("content-length") ?? 0) > MAX_TILE_BYTES) {
        void response.body?.cancel().catch(() => undefined);
        return null;
    }
    if (!response.body) {
        const blob = await response.blob();
        return blob.size > MAX_TILE_BYTES ? null : blob;
    }
    const reader = response.body.getReader();
    const parts: Uint8Array<ArrayBuffer>[] = [];
    let carried = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        carried += value.byteLength;
        if (carried > MAX_TILE_BYTES) {
            void reader.cancel().catch(() => undefined);
            return null;
        }
        parts.push(new Uint8Array(value));
    }
    return new Blob(parts, { type: response.headers.get("content-type") ?? "" });
}

/** A tile asked: its altitudes, `null` when the host has none there, or a failure. */
type TileOutcome =
    | { readonly ok: true; readonly tile: DemTile | null }
    | { readonly ok: false; readonly reason: ElevationFailure };

/** What a reader is given: what it borrows from the page (replaced in tests), and its limits. */
interface TileReaderOptions {
    readonly readPixels?: (blob: Blob) => Promise<Pixels>;
    readonly timeoutMs?: number;
    /**
     * Most tiles this reader may fetch over its life; none by default. A line that would pass it
     * is answered `too-long`, before anything is asked.
     */
    readonly tileBudget?: number;
}

/** Reads altitudes out of elevation tiles, keeping the last tiles decoded. */
export interface TileReader {
    /**
     * Altitudes of the positions.
     *
     * @param dem The tiles to read.
     * @param positions The points.
     * @param signal Gives up, requests included.
     * @returns One altitude per position, `NaN` where the tiles have none, or why there are none.
     */
    sample(
        dem: DemTiles,
        positions: readonly Position[],
        signal: AbortSignal
    ): Promise<ElevationOutcome>;
}

/**
 * Creates a reader with its own cache.
 *
 * @param options What it borrows from the page, and its limits.
 * @returns The reader.
 */
export function createTileReader(options: TileReaderOptions = {}): TileReader {
    const decode = options.readPixels ?? readPixels;
    const timeoutMs = options.timeoutMs ?? TILE_TIMEOUT_MS;
    let budget = options.tileBudget ?? Infinity;
    const cache = new Map<string, DemTile>();

    function keep(key: string, tile: DemTile): void {
        cache.delete(key);
        cache.set(key, tile);
        const oldest = cache.keys().next();
        if (cache.size > CACHE_TILES && !oldest.done) cache.delete(oldest.value);
    }

    const cacheKey = (url: string, dem: DemTiles): string => `${dem.encoding} ${url}`;

    async function load(url: string, dem: DemTiles, signal: AbortSignal): Promise<TileOutcome> {
        const key = cacheKey(url, dem);
        const kept = cache.get(key);
        if (kept) {
            keep(key, kept);
            return { ok: true, tile: kept };
        }
        const answer = await fetchTile(url, signal, timeoutMs);
        if (!answer.ok || !answer.blob) {
            return answer.ok ? { ok: true, tile: null } : answer;
        }
        let tile: DemTile | null = null;
        try {
            tile = decodeDem(await decode(answer.blob), dem.encoding);
        } catch {
            // Not an image, or one the browser cannot read: a hole, like a tile that is not there.
        }
        if (tile) keep(key, tile);
        return { ok: true, tile };
    }

    return {
        async sample(dem, positions, signal) {
            if (signal.aborted) return { ok: false, reason: "aborted" };
            const plan = planTiles(positions, dem.maxZoom);
            if (!plan) return { ok: false, reason: "too-long" };
            const wanted = [...plan.tiles].map(
                ([key, { x, y }]) => [key, fillTemplate(dem.url, plan.zoom, x, y)] as const
            );
            const toFetch = wanted.filter(([, url]) => !cache.has(cacheKey(url, dem))).length;
            if (toFetch > budget) return { ok: false, reason: "too-long" };
            budget -= toFetch;

            // One failed tile settles the answer: the others are then given up with it.
            const group = new AbortController();
            const giveUp = (): void => group.abort();
            signal.addEventListener("abort", giveUp, { once: true });
            const tiles = new Map<string, DemTile>();
            let failure: ElevationFailure | null = null;
            await Promise.all(
                wanted.map(async ([key, url]) => {
                    const outcome = await load(url, dem, group.signal);
                    if (!outcome.ok) {
                        failure ??= outcome.reason;
                        group.abort();
                    } else if (outcome.tile) {
                        tiles.set(key, outcome.tile);
                    }
                })
            );
            signal.removeEventListener("abort", giveUp);
            if (signal.aborted) return { ok: false, reason: "aborted" };
            if (failure) return { ok: false, reason: failure };

            const size = tiles.values().next().value?.size ?? 0;
            return {
                ok: true,
                elevations: Float64Array.from(positions, (p) =>
                    heightAt(p, plan.zoom, size, tiles)
                ),
            };
        },
    };
}

/** Writes the address of one tile. */
export function fillTemplate(url: string, z: number, x: number, y: number): string {
    return url
        .replaceAll("{z}", String(z))
        .replaceAll("{x}", String(x))
        .replaceAll("{y}", String(y));
}

/** The image of a tile, `null` when the host has none there, or why it did not come. */
async function fetchTile(
    url: string,
    signal: AbortSignal,
    timeoutMs: number
): Promise<
    { ok: true; blob: Blob | null } | { ok: false; reason: "network" | "timeout" | "aborted" }
> {
    if (signal.aborted) return { ok: false, reason: "aborted" };
    const request = new AbortController();
    const abort = (): void => request.abort();
    signal.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(abort, timeoutMs);
    try {
        const response = await fetch(url, { signal: request.signal, credentials: "omit" });
        if (response.ok) {
            // A body heavier than any tile is a host gone wrong, not a hole in its coverage.
            const blob = await readTileBody(response);
            return blob ? { ok: true, blob } : { ok: false, reason: "network" };
        }
        // A refusal for this address is how a host says « no tile here »; being busy is not.
        const absent = response.status >= 400 && response.status < 500 && response.status !== 429;
        return absent ? { ok: true, blob: null } : { ok: false, reason: "network" };
    } catch {
        if (signal.aborted) return { ok: false, reason: "aborted" };
        return { ok: false, reason: request.signal.aborted ? "timeout" : "network" };
    } finally {
        clearTimeout(timer);
        signal.removeEventListener("abort", abort);
    }
}
