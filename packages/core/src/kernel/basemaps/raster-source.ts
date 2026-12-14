/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Resolves the source a raster LAYER declares (`data.raster`) into what the map adapter draws,
 * with the resolvers the basemaps already use — the WMTS capabilities parser, the WMS URL
 * builder, the `{s}` expansion and the image corners — and never a copy of them.
 *
 * It lives beside those resolvers, in the kernel, because they are the kernel's: the
 * `raster-layer` capability reads it through the `kernel/basemaps` barrel. Nothing here touches
 * the basemap state, which stays alone of its kind: a raster layer is a layer.
 */
import { Log } from "../../utils/log/index.js";
import { normalizeTilesArray } from "./providers.js";
import { buildWmsUrl, resolveWmtsTilesUrl } from "./wmts-resolver.js";
import { buildImageSourceSpec } from "./image-source.js";
import type { BasemapDefinition } from "./basemaps-types.js";
import type {
    RasterBlendMode,
    RasterImageCorners,
    RasterLayerSpec,
    RasterSourceConfig,
} from "../../contracts/raster-layer.contract.js";

/** The values of `raster-layer-blend` in the pinned style specification. */
const BLEND_MODES: ReadonlySet<string> = new Set<RasterBlendMode>([
    "normal",
    "multiply",
    "color",
    "luminosity",
    "plus-lighter",
    "screen",
    "overlay",
    "difference",
    "exclusion",
    "soft-light",
    "hard-light",
    "darken",
    "lighten",
    "color-dodge",
    "color-burn",
    "hue",
    "saturation",
]);

/**
 * The declared blend mode, when the engine knows it. An unknown value would make the engine
 * refuse the whole layer: it is dropped with a warning, and the layer draws over.
 */
function _blendOf(cfg: RasterSourceConfig): RasterBlendMode | undefined {
    if (cfg.blend === undefined) return undefined;
    if (typeof cfg.blend === "string" && BLEND_MODES.has(cfg.blend)) return cfg.blend;
    Log.warn(`[GeoLeaf.RasterLayer] Unknown blend mode "${String(cfg.blend)}", ignored.`);
    return undefined;
}

/** The rank, opacity, blend, zoom range and credit every kind carries the same way. */
function _common(
    cfg: RasterSourceConfig,
    zIndex: number
): Pick<RasterLayerSpec, "zIndex" | "opacity" | "blend" | "minZoom" | "maxZoom" | "attribution"> {
    const opacity = typeof cfg.opacity === "number" ? Math.max(0, Math.min(1, cfg.opacity)) : 1;
    const blend = _blendOf(cfg);
    return {
        zIndex,
        opacity,
        ...(blend !== undefined && { blend }),
        ...(typeof cfg.minZoom === "number" && { minZoom: cfg.minZoom }),
        ...(typeof cfg.maxZoom === "number" && { maxZoom: cfg.maxZoom }),
        ...(typeof cfg.attribution === "string" && { attribution: cfg.attribution }),
    };
}

/** The tile URLs of an `xyz` source: its template over its subdomains, or its explicit list. */
function _xyzTiles(cfg: RasterSourceConfig): string[] | null {
    const tiles = normalizeTilesArray({
        ...(cfg.url !== undefined && { url: cfg.url }),
        ...(cfg.tiles !== undefined && { tiles: cfg.tiles }),
        ...(cfg.subdomains !== undefined && { subdomains: cfg.subdomains }),
    } as BasemapDefinition);
    return tiles.length > 0 ? tiles : null;
}

/** The GetMap template of a `wms` source, filled tile by tile by MapLibre. */
function _wmsTiles(cfg: RasterSourceConfig): string[] | null {
    const url = buildWmsUrl({
        wms: {
            url: cfg.url ?? "",
            layers: cfg.layers ?? "",
            ...(cfg.version !== undefined && { version: cfg.version }),
            ...(cfg.crs !== undefined && { crs: cfg.crs }),
            ...(cfg.format !== undefined && { format: cfg.format }),
            ...(cfg.transparent !== undefined && { transparent: cfg.transparent }),
            ...(cfg.styles !== undefined && { styles: cfg.styles }),
            ...(cfg.tileSize !== undefined && { tileSize: cfg.tileSize }),
        },
    } as BasemapDefinition);
    return url ? [url] : null;
}

/** The tile template of a `wmts` source, read from its GetCapabilities document. */
async function _wmtsTiles(cfg: RasterSourceConfig, signal?: AbortSignal): Promise<string[] | null> {
    const url = await resolveWmtsTilesUrl(
        {
            wmts: {
                getCapabilitiesUrl: cfg.getCapabilitiesUrl ?? "",
                ...(cfg.layer !== undefined && { layer: cfg.layer }),
                ...(cfg.tileMatrixSet !== undefined && { tileMatrixSet: cfg.tileMatrixSet }),
                ...(cfg.format !== undefined && { format: cfg.format }),
            },
        } as BasemapDefinition,
        signal
    );
    return url ? [url] : null;
}

/**
 * Schemes reserved to the protocols a plugin registers with the engine (`addProtocol`): an
 * image drawn in the page — a decoded GeoTIFF — is handed to the engine under one of them,
 * because the shipped CSP refuses `data:` and `blob:` to the engine's `fetch`. The address is
 * read by the engine, never set in the DOM; any other scheme stays refused.
 */
const _ENGINE_PROTOCOL = /^(geoleaf-[a-z][a-z0-9-]*:)\/\//;

/** `[scheme]` when `url` names a GeoLeaf engine protocol, none otherwise. */
function engineProtocolOf(url: string | undefined): string[] {
    const match = typeof url === "string" ? _ENGINE_PROTOCOL.exec(url) : null;
    return match?.[1] ? [match[1]] : [];
}

/** The tile URLs of a tiled kind — `null` when its resolver refused. */
function _tilesOf(cfg: RasterSourceConfig, signal?: AbortSignal): Promise<string[] | null> {
    if (cfg.kind === "xyz") return Promise.resolve(_xyzTiles(cfg));
    if (cfg.kind === "wms") return Promise.resolve(_wmsTiles(cfg));
    return _wmtsTiles(cfg, signal);
}

/**
 * Resolves a declared raster source into the spec the adapter draws.
 *
 * A WMTS source fetches its GetCapabilities document — through the basemaps' resolver and its
 * cache. Every other kind resolves without a request. Every URL is validated by the resolver it
 * goes through.
 *
 * @param cfg - The layer's `data.raster` block.
 * @param zIndex - The layer's rank.
 * @param signal - Cancels the GetCapabilities request of a WMTS source.
 * @returns The spec, or `null` when the source does not resolve — an unknown kind, a missing or
 *   unsafe URL, a WMTS document that names no usable tile URL. The reason is logged.
 * @example
 * ```ts
 * const spec = await resolveRasterLayerSpec(
 *     { kind: "wms", url: "https://example.org/wms", layers: "zones", opacity: 0.7 },
 *     15
 * );
 * // spec?.source === "tiles", one GetMap template carrying {bbox-epsg-3857}
 * ```
 */
export async function resolveRasterLayerSpec(
    cfg: RasterSourceConfig,
    zIndex: number,
    signal?: AbortSignal
): Promise<RasterLayerSpec | null> {
    if (cfg.kind === "image") {
        const built = buildImageSourceSpec(
            {
                imageSource: { url: cfg.url ?? "", coordinates: cfg.coordinates },
            } as BasemapDefinition,
            "",
            "",
            engineProtocolOf(cfg.url)
        );
        if (!built) return null;
        const source = built.sourceSpec as { url: string; coordinates: RasterImageCorners };
        return {
            ..._common(cfg, zIndex),
            source: "image",
            url: source.url,
            coordinates: source.coordinates,
        };
    }
    if (cfg.kind !== "xyz" && cfg.kind !== "wms" && cfg.kind !== "wmts") {
        Log.warn(`[GeoLeaf.RasterLayer] Unknown raster kind "${String(cfg.kind)}".`);
        return null;
    }
    const tiles = await _tilesOf(cfg, signal);
    if (!tiles) return null;
    return {
        ..._common(cfg, zIndex),
        source: "tiles",
        tiles,
        tileSize: typeof cfg.tileSize === "number" ? cfg.tileSize : 256,
        scheme: cfg.scheme === "tms" ? "tms" : "xyz",
    };
}
