/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Raster layer contract — the source a profile declares in `data.raster`, and the resolved spec
 * the `raster-layer` capability hands to the map adapter.
 *
 * A raster layer is an IMAGE ranked among the vector layers: it enters the adapter's layer
 * registry under its `zIndex`, like them, and never the basemap state, which stays alone of its
 * kind. The declaration mirrors the basemap blocks it shares a resolver with (`wms`, `wmts`,
 * `imageSource`), so that one resolver serves both.
 *
 * Pure types: no runtime code may live here (`check-contract-purity`).
 */

/** The four corners of a georeferenced image, `[lng, lat]`: top-left, top-right, bottom-right, bottom-left. */
export type RasterImageCorners = [
    [number, number],
    [number, number],
    [number, number],
    [number, number],
];

/**
 * How a raster layer's pixels mix with what is drawn under it — the values of MapLibre's
 * `raster-layer-blend` (engine 6.22 or later). `normal` draws over, as without the key.
 */
export type RasterBlendMode =
    | "normal"
    | "multiply"
    | "color"
    | "luminosity"
    | "plus-lighter"
    | "screen"
    | "overlay"
    | "difference"
    | "exclusion"
    | "soft-light"
    | "hard-light"
    | "darken"
    | "lighten"
    | "color-dodge"
    | "color-burn"
    | "hue"
    | "saturation";

/** Extent of the tiles prepared offline, in degrees. */
interface RasterOfflineBounds {
    north: number;
    south: number;
    east: number;
    west: number;
}

/**
 * A raster source as a profile declares it in a layer's `data.raster`. `kind` selects the
 * source; the schema (`layer-config.schema.json`) admits for each kind its own keys only.
 */
export interface RasterSourceConfig {
    /** `xyz` tile template, `wms` GetMap per tile, `wmts` resolved from GetCapabilities, `image` placed by its corners. */
    kind: "xyz" | "wms" | "wmts" | "image";
    /** `xyz`: tile URL template. `wms`: service base URL. `image`: image URL (http, https or data). */
    url?: string;
    /** `xyz`: explicit tile URLs, instead of `url`. */
    tiles?: string[];
    /** `xyz`: values of `{s}` in `url`. */
    subdomains?: string | string[];
    /** `xyz`: tile grid scheme. Default `"xyz"`. */
    scheme?: "xyz" | "tms";
    /** Tile size in pixels (`xyz`, `wms`, `wmts`). Default 256. */
    tileSize?: number;
    /** `wms`: comma-separated layer names. */
    layers?: string;
    /** `wms`: WMS version. Default `"1.3.0"`. */
    version?: string;
    /** `wms`: request CRS. Default `"EPSG:3857"`. */
    crs?: string;
    /** `wms`, `wmts`: image MIME type. Default `"image/png"`. */
    format?: string;
    /** `wms`: transparent background. Default true. */
    transparent?: boolean;
    /** `wms`: comma-separated style names. */
    styles?: string;
    /** `wmts`: URL of the GetCapabilities document. */
    getCapabilitiesUrl?: string;
    /** `wmts`: layer identifier; the first layer when omitted. */
    layer?: string;
    /** `wmts`: TileMatrixSet identifier; the first one when omitted. */
    tileMatrixSet?: string;
    /** `image`: the image corners. */
    coordinates?: RasterImageCorners;
    /** Initial opacity, 0 to 1. Default 1. */
    opacity?: number;
    /**
     * Blend mode of the layer with what lies under it, written to `raster-layer-blend`. One value
     * for the whole layer, never interpolated by zoom. Omitted, nothing is written and the layer
     * draws over (`normal`). An unknown value is ignored with a warning.
     */
    blend?: RasterBlendMode;
    /** Credit shown in the map attribution. */
    attribution?: string;
    /** Zoom under which the layer is not drawn. */
    minZoom?: number;
    /** Zoom above which the layer is not drawn. */
    maxZoom?: number;
    /** Legend image URL, or `"auto"` on a `wms` source (GetLegendGraphic). */
    legendUrl?: string;
    /** Tiled kinds: prepare the tiles offline within `offlineBounds`. */
    offline?: boolean;
    /** Extent of the tiles prepared offline. */
    offlineBounds?: RasterOfflineBounds;
    /** Lowest zoom prepared offline. */
    cacheMinZoom?: number;
    /** Highest zoom prepared offline. */
    cacheMaxZoom?: number;
}

/**
 * What the adapter draws: a source already resolved — tile URLs, or one image and its corners —
 * and the rank, opacity and zoom range of its single `raster` sub-layer.
 */
export type RasterLayerSpec = {
    /** Rank among the registered layers; the anchor comes from it, as for a vector layer. */
    zIndex: number;
    /** Initial `raster-opacity`, already bounded to 0..1. */
    opacity: number;
    /** `raster-layer-blend`, present only when the profile declares a known mode. */
    blend?: RasterBlendMode;
    minZoom?: number;
    maxZoom?: number;
    attribution?: string;
} & (
    | { source: "tiles"; tiles: string[]; tileSize: number; scheme: "xyz" | "tms" }
    | { source: "image"; url: string; coordinates: RasterImageCorners }
);
