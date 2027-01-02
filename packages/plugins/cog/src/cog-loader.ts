/*!
 * GeoLeaf COG Plugin — COG Loader
 * Reads COG headers and fetches raster data via geotiff.js range requests.
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import { fromUrl, GeoTIFF, GeoTIFFImage } from "geotiff";
import type { CogInfo, CogLoadOptions, CogRasterData } from "./types.js";
import { assertBlocksFit, boundFieldReads, countImages } from "./cog-guards.js";
import { installBoundedDecoders } from "./cog-bounded-decoders.js";
import { guardedDecoders } from "./cog-guarded-decoders.js";

// ─── Constants ────────────────────────────────────────────────────────────────

const DEFAULT_MAX_BYTES = 50 * 1024 * 1024; // 50 MB

// ─── URL validation ───────────────────────────────────────────────────────────

/**
 * Validates that the given URL is an absolute http/https URL.
 * Throws a TypeError if invalid.
 */
function validateCogUrl(url: string): void {
    let parsed: URL;
    try {
        parsed = new URL(url);
    } catch {
        throw new TypeError(`[GeoLeaf COG] Invalid URL: "${url}"`);
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new TypeError(`[GeoLeaf COG] URL must use http or https protocol: "${url}"`);
    }
}

// ─── Geotiff.js helpers ───────────────────────────────────────────────────────

/**
 * Opens a COG file from a remote URL using geotiff.js.
 * The caller is responsible for aborting via the signal.
 */
async function openCog(url: string, signal?: AbortSignal): Promise<GeoTIFF> {
    validateCogUrl(url);
    installBoundedDecoders();
    // The signal goes down to the request itself: an abandoned read holds no connection.
    return orAborted(fromUrl(url, { allowFullFile: false }, signal), signal);
}

/** The work, or a rejection as soon as the signal aborts — whatever step the work is at. */
function orAborted<T>(work: Promise<T>, signal?: AbortSignal): Promise<T> {
    if (!signal) return work;
    return Promise.race([
        work,
        new Promise<never>((_, reject) => {
            const abort = (): void => reject(new DOMException("COG fetch aborted", "AbortError"));
            if (signal.aborted) abort();
            else signal.addEventListener("abort", abort, { once: true });
        }),
    ]);
}

/**
 * geotiff >= 3: reads the EPSG code from the image's parsed geo keys.
 * `image.fileDirectory` is now an `ImageFileDirectory` (Map-backed) with no raw
 * `GeoKeyDirectory` property — the keys are exposed via `getGeoKeys()`.
 * ProjectedCSTypeGeoKey is preferred over GeographicTypeGeoKey. Never throws.
 */
function epsgFromGeoKeys(image: GeoTIFFImage): number | null {
    try {
        const withGeoKeys = image as unknown as {
            getGeoKeys?: () => Record<string, unknown> | null | undefined;
        };
        if (typeof withGeoKeys.getGeoKeys !== "function") return null;
        const keys = withGeoKeys.getGeoKeys();
        const code = keys?.["ProjectedCSTypeGeoKey"] ?? keys?.["GeographicTypeGeoKey"];
        return typeof code === "number" && code > 0 ? code : null;
    } catch {
        return null;
    }
}

/**
 * Legacy fallback: reads the EPSG code from the raw `GeoKeyDirectory` array
 * (geotiff < 3, or unit-test mocks that expose a plain `fileDirectory`). Never throws.
 */
function epsgFromRawDirectory(image: GeoTIFFImage): number | null {
    try {
        const fileDir = image.fileDirectory as unknown as Record<string, unknown>;
        const geoKeys = fileDir["GeoKeyDirectory"] as number[] | undefined;
        if (!geoKeys || geoKeys.length < 4) return null;
        // GeoKeyDirectory layout: header(4) + keys(4 each)
        // Key 3072 = ProjectedCSTypeGeoKey, Key 2048 = GeographicTypeGeoKey
        const keyCount = geoKeys[3] ?? 0;
        for (let i = 0; i < keyCount; i++) {
            const offset = 4 + i * 4;
            if (geoKeys[offset] === 3072 || geoKeys[offset] === 2048) {
                const valueOffset = geoKeys[offset + 3] ?? 0;
                return valueOffset > 0 ? valueOffset : null;
            }
        }
        return null;
    } catch {
        return null;
    }
}

/**
 * Extracts the EPSG code from a GeoTIFF image. Tries the geotiff >= 3 parsed geo
 * keys first, then the legacy raw-array layout. Returns null if not determinable.
 */
function extractEpsg(image: GeoTIFFImage): number | null {
    return epsgFromGeoKeys(image) ?? epsgFromRawDirectory(image);
}

// ─── Georeferencing ───────────────────────────────────────────────────────────

type Bbox = [number, number, number, number];

/** Geographic systems in degrees, drawn as WGS 84 (their datum shift is below a pixel here). */
const DEGREE_EPSG: ReadonlySet<number> = new Set([4326, 4979, 4258, 4269]);

/** Web Mercator, under its current code and the two it replaced. */
const WEB_MERCATOR_EPSG: ReadonlySet<number> = new Set([3857, 3785, 900913]);

/** Half the Web Mercator world width, in metres (π × the WGS 84 semi-major axis). */
const MERCATOR_HALF_WORLD = Math.PI * 6378137;

/** True when the box can be read as `[west, south, east, north]` in degrees. */
function isDegreeBox(bbox: Bbox): boolean {
    const [west, south, east, north] = bbox;
    return west >= -180 && east <= 180 && south >= -90 && north <= 90;
}

/** Converts a Web Mercator box in metres to WGS 84 degrees. */
function mercatorBoxToDegrees(bbox: Bbox): Bbox {
    const lng = (x: number): number => (x / MERCATOR_HALF_WORLD) * 180;
    const lat = (y: number): number =>
        (Math.atan(Math.sinh((y / MERCATOR_HALF_WORLD) * Math.PI)) * 180) / Math.PI;
    return [lng(bbox[0]), lat(bbox[1]), lng(bbox[2]), lat(bbox[3])];
}

/**
 * Returns the box in WGS 84 degrees, or null when the coordinate system is not one the plugin
 * can place: a geographic system in degrees is kept, Web Mercator is converted, and a file
 * that names no system is kept only when its box fits the range of degrees.
 */
function toDegreeBounds(bbox: Bbox, epsg: number | null): Bbox | null {
    if (epsg === null) return isDegreeBox(bbox) ? bbox : null;
    if (DEGREE_EPSG.has(epsg)) return bbox;
    if (WEB_MERCATOR_EPSG.has(epsg)) return mercatorBoxToDegrees(bbox);
    return null;
}

/** Names the coordinate system in the refusal thrown for a file that cannot be placed. */
function unsupportedCrsError(epsg: number | null): Error {
    const named = epsg === null ? "an undeclared coordinate system" : `EPSG:${epsg}`;
    return new Error(
        `[GeoLeaf COG] Unsupported coordinate system: the file is in ${named}. ` +
            `Only EPSG:4326 and EPSG:3857 can be placed on the map.`
    );
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Reads COG metadata (bounds, dimensions, bands, overviews) without loading
 * any pixel data. Performs only a minimal range request for TIFF headers.
 *
 * `bounds` is in WGS 84 degrees for a file in a geographic system or in Web Mercator
 * (EPSG:3857, converted). For any other system it stays in the units of the file, and
 * `epsg` tells which: such a file is described here, but refused by `loadViewportRasters()`.
 *
 * The promise rejects with a `CogRefusedError` if the chain of images loops or passes the most a
 * file may hold, or if its fields announce more bytes than `maxBytes` (16 MB at least).
 */
export async function getCogInfo(url: string, opts: CogLoadOptions = {}): Promise<CogInfo> {
    return orAborted(readCogInfo(url, opts), opts.signal);
}

async function readCogInfo(url: string, opts: CogLoadOptions): Promise<CogInfo> {
    validateCogUrl(url);
    const tiff = await openCog(url, opts.signal);
    boundFieldReads(tiff, opts.maxBytes ?? DEFAULT_MAX_BYTES);
    const image = await tiff.getImage();

    const bbox = image.getBoundingBox() as Bbox;
    const width = image.getWidth();
    const height = image.getHeight();
    const bandCount = image.getSamplesPerPixel();
    const overviewCount = (await countImages(tiff)) - 1;
    const nodata = image.getGDALNoData();
    const epsg = extractEpsg(image);

    return {
        url,
        bounds: toDegreeBounds(bbox, epsg) ?? bbox,
        width,
        height,
        bandCount,
        nodata: nodata != null ? Number(nodata) : null,
        overviewCount,
        epsg,
    };
}

/**
 * Selects the best overview index based on the target pixel width.
 * Returns 0 for full resolution, or a higher index for lower-resolution overviews.
 *
 * @param info - CogInfo from getCogInfo()
 * @param targetPixelWidth - Approximate viewport/canvas width in pixels
 */
export function selectOverview(info: CogInfo, targetPixelWidth: number): number {
    if (info.overviewCount === 0) return 0;
    // Overview 0 = full resolution; overviews 1..N = progressively smaller
    // The full image width is halved at each overview level
    for (let i = info.overviewCount; i >= 1; i--) {
        const overviewWidth = info.width / Math.pow(2, i);
        if (overviewWidth > targetPixelWidth * 0.5) {
            return i;
        }
    }
    return 0;
}

/**
 * Reads the pixels of the given overview.
 *
 * `maxBytes` bounds the read three ways: the pixels the dimensions announce, the compressed
 * blocks the file announces, and what those blocks decode to.
 *
 * The returned `bounds` is in WGS 84 degrees, read on the full-resolution image: an overview
 * carries no georeferencing of its own.
 *
 * @throws {RangeError} If the dimensions announce more than `maxBytes`.
 * @throws {CogRefusedError} If the chain of images loops, its fields announce more bytes than
 *   `maxBytes` (16 MB at least), a block is announced larger than its
 *   pixels, the blocks add up past `maxBytes`, or a block inflates past its dimensions.
 * @throws {Error} When the file is in a coordinate system other than a geographic one in
 *   degrees or Web Mercator (EPSG:3857); the message names it. Thrown before any pixel is read.
 */
export async function loadViewportRasters(
    url: string,
    opts: CogLoadOptions = {},
    overviewIdx: number = 0
): Promise<CogRasterData> {
    validateCogUrl(url);
    const maxBytes = opts.maxBytes ?? DEFAULT_MAX_BYTES;

    const tiff = await openCog(url, opts.signal);
    const endOfFields = boundFieldReads(tiff, maxBytes);
    const imageCount = await countImages(tiff);
    const safeIdx = Math.min(overviewIdx, imageCount - 1);
    const image = await tiff.getImage(safeIdx);

    // An overview has neither tie points nor geo keys: both are read on the full image.
    const fullImage = safeIdx === 0 ? image : await tiff.getImage(0);
    const epsg = extractEpsg(fullImage);
    const bounds = toDegreeBounds(fullImage.getBoundingBox() as Bbox, epsg);
    if (!bounds) throw unsupportedCrsError(epsg);

    const width = image.getWidth();
    const height = image.getHeight();
    const bandCount = image.getSamplesPerPixel();

    // Byte estimate: 4 bytes per sample (float32 worst case) × pixels × bands
    const estimatedBytes = width * height * bandCount * 4;
    if (estimatedBytes > maxBytes) {
        throw new RangeError(
            `[GeoLeaf COG] Raster data exceeds maxBytes limit (${estimatedBytes} > ${maxBytes}). ` +
                `Use a higher overview index or increase maxBytes.`
        );
    }

    // The estimate above trusts the dimensions; the blocks are what is actually fetched.
    await assertBlocksFit(image, maxBytes);
    endOfFields();

    const rasters = (await image.readRasters({
        interleave: false,
        pool: guardedDecoders(image),
        ...(opts.signal && { signal: opts.signal }),
    })) as Array<
        | Int8Array
        | Uint8Array
        | Int16Array
        | Uint16Array
        | Int32Array
        | Uint32Array
        | Float32Array
        | Float64Array
    >;

    return { rasters, width, height, bounds };
}
