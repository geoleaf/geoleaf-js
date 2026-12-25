/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The tiles of a raster layer prepared for offline use: a layer whose `data.raster` block sets
 * `offline: true` has its tiles enumerated over `offlineBounds`, from `cacheMinZoom` to
 * `cacheMaxZoom`, as an offline basemap has.
 *
 * Each tile's address is formed the way the map forms it — same template for the same tile,
 * `{y}` flipped for a TMS source, `{bbox-epsg-3857}` and `{quadkey}` filled in — because the
 * cache answers an address, and a tile cached under any other one is never read back.
 */

import type { TilePreparationTrace } from "../../../contracts/sync.contract.js";
import type { RasterSourceConfig } from "../../../contracts/raster-layer.contract.js";
import { resolveRasterLayerSpec } from "../../../kernel/basemaps/index.js";
import { Log } from "../../../utils/log/index.js";
import { CacheCalculator } from "./calculator.js";
import { errorMessage } from "../../../utils/errors/error-message.js";

/** A tile to prepare, in the enumerator's resource shape. */
interface RasterTileResource {
    url: string;
    type: string;
    x: number;
    y: number;
    z: number;
    [key: string]: unknown;
}

/** Half the Web Mercator circumference, in metres — the constant the map's own bbox uses. */
const _HALF_CIRCUMFERENCE = Math.PI * 6378137;

function _epsg3857(px: number, py: number, z: number): [number, number] {
    const resolution = (2 * _HALF_CIRCUMFERENCE) / 256 / Math.pow(2, z);
    return [px * resolution - _HALF_CIRCUMFERENCE, py * resolution - _HALF_CIRCUMFERENCE];
}

function _bbox(x: number, y: number, z: number): string {
    const flipped = Math.pow(2, z) - y - 1;
    const min = _epsg3857(x * 256, flipped * 256, z);
    const max = _epsg3857((x + 1) * 256, (flipped + 1) * 256, z);
    return `${min[0]},${min[1]},${max[0]},${max[1]}`;
}

function _quadkey(x: number, y: number, z: number): string {
    let key = "";
    for (let i = z; i > 0; i--) {
        const mask = 1 << (i - 1);
        key += String((x & mask ? 1 : 0) + (y & mask ? 2 : 0));
    }
    return key;
}

/**
 * The address the map asks for one tile of a raster source.
 *
 * @param templates - The source's tile templates; the tile picks one by `(x + y)`, as the map does.
 * @param x - Tile column.
 * @param y - Tile row, in the XYZ scheme.
 * @param z - Zoom level.
 * @param scheme - `"tms"` flips the row written into `{y}`.
 * @returns The tile's address.
 *
 * @example
 * ```ts
 * rasterTileUrl(["https://t.example.org/{z}/{x}/{y}.png"], 1, 2, 3, "xyz");
 * // → "https://t.example.org/3/1/2.png"
 * ```
 */
function rasterTileUrl(
    templates: readonly string[],
    x: number,
    y: number,
    z: number,
    scheme: "xyz" | "tms"
): string {
    const template = templates[(x + y) % templates.length] ?? "";
    return template
        .replace(/{prefix}/g, (x % 16).toString(16) + (y % 16).toString(16))
        .replace(/{z}/g, String(z))
        .replace(/{x}/g, String(x))
        .replace(/{y}/g, String(scheme === "tms" ? Math.pow(2, z) - y - 1 : y))
        .replace(/{ratio}/g, "")
        .replace(/{quadkey}/g, _quadkey(x, y, z))
        .replace(/{bbox-epsg-3857}/g, _bbox(x, y, z));
}

function _offlineRaster(layerConfig: unknown): RasterSourceConfig | null {
    const raster = (layerConfig as { data?: { raster?: unknown } } | null)?.data?.raster;
    if (!raster || typeof raster !== "object") return null;
    const r = raster as RasterSourceConfig;
    return r.offline === true && r.offlineBounds ? r : null;
}

/**
 * The tiles to prepare for a raster layer that declares `offline: true`.
 *
 * @param layerConfig - A layer's config, as the profile declares it.
 * @param layerId - The layer's id, naming it in the preparation trace.
 * @param trace - Where the zooms left out and a stop at the total cap are recorded.
 * @returns One resource per tile; none for a layer that is not a raster layer, does not declare
 *   `offline: true`, draws a single image, or whose source does not resolve.
 */
export async function enumerateRasterLayerTiles(
    layerConfig: unknown,
    layerId: string | undefined,
    trace?: TilePreparationTrace
): Promise<RasterTileResource[]> {
    const raster = _offlineRaster(layerConfig);
    if (!raster?.offlineBounds) return [];
    const offlineBounds = raster.offlineBounds;
    let spec;
    try {
        spec = await resolveRasterLayerSpec(raster, 0);
    } catch (error) {
        Log.warn(
            `[RasterLayerTiles] Layer ${layerId}: source not resolved — ${errorMessage(error)}`
        );
        return [];
    }
    if (spec?.source !== "tiles") return [];
    const { tiles, scheme } = spec;
    // The calculator bounds and caps the enumeration; the address is formed here, as the map does.
    const coords = await CacheCalculator.enumerateTiles(
        {
            ...(layerId !== undefined && { id: layerId }),
            url: "{z}/{x}/{y}",
            offlineBounds,
            ...(raster.minZoom !== undefined && { minZoom: raster.minZoom }),
            ...(raster.maxZoom !== undefined && { maxZoom: raster.maxZoom }),
            ...(raster.cacheMinZoom !== undefined && { cacheMinZoom: raster.cacheMinZoom }),
            ...(raster.cacheMaxZoom !== undefined && { cacheMaxZoom: raster.cacheMaxZoom }),
        },
        "",
        trace
    );
    return coords.map((c) => ({ ...c, url: rasterTileUrl(tiles, c.x, c.y, c.z, scheme) }));
}
