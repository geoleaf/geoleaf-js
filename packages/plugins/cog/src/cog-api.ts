/*!
 * GeoLeaf COG Plugin — API implementation
 * © 2026 Mattieu Pottier — MIT License
 *
 * The COG pipeline behind `GeoLeaf.COG.*`. Split out of `public-api.ts` (backlog B.12):
 * that file held the module counter, the viewport probe and the whole
 * overview→decode→canvas→inject pipeline, so the facade WAS the implementation.
 * `public-api.ts` now re-exports from here and carries no logic (INV-FACADE).
 * https://geoleaf.dev
 */

import { getCogInfo, loadViewportRasters, selectOverview } from "./cog-loader.js";
import {
    canvasToImageUrl,
    injectImageSource,
    rastersToCanvas,
    releaseImages,
    removeImageSource,
} from "./cog-renderer.js";
import { createHostImageLayer, hostLayerFactory, removeHostLayer } from "./host-layer.js";
import type { GeoLeafHost } from "@geoleaf/host-runtime";
import type { CogInfo, CogLayerHandle, CogLayerOptions, CogLoadOptions, MapLike } from "./types.js";

// ─── Helpers ────────────────────────────────────────────────────────────────────

let _layerCounter = 0;

/** Generates a unique layer id for each COG layer instance. */
function generateLayerId(): string {
    return `cog-layer-${Date.now()}-${++_layerCounter}`;
}

/** Returns the visible viewport width in pixels, or 512 in non-browser environments. */
function resolveViewportWidth(): number {
    return typeof globalThis.window !== "undefined" ? (globalThis.window.innerWidth ?? 512) : 512;
}

/**
 * Runs the full COG rendering pipeline: overview selection → raster decode → canvas → layer.
 * Shared by addLayer() and handle.update().
 */
async function executeCogPipeline(
    url: string,
    map: MapLike,
    layerId: string,
    opts: CogLayerOptions,
    cachedInfo: CogInfo
): Promise<void> {
    const loadOpts: CogLoadOptions = {
        ...(opts.signal !== undefined && { signal: opts.signal }),
        ...(opts.maxBytes !== undefined && { maxBytes: opts.maxBytes }),
    };
    const overviewIdx =
        opts.overview === "auto" || opts.overview === undefined
            ? selectOverview(cachedInfo, resolveViewportWidth())
            : opts.overview;
    const rasterData = await loadViewportRasters(url, loadOpts, overviewIdx);
    // The explicit option wins; otherwise the value the file declares (GDAL_NODATA).
    const nodata = opts.nodata ?? cachedInfo.nodata;
    const canvas = rastersToCanvas(rasterData, {
        ...opts,
        ...(nodata !== null && { nodata }),
    });
    const dataUrl = await canvasToImageUrl(canvas, layerId);
    const create = hostLayerFactory(map);
    if (create) await createHostImageLayer(create, layerId, dataUrl, rasterData.bounds, opts);
    else injectImageSource(map, layerId, dataUrl, rasterData.bounds, opts);
}

/** Removes a COG layer, from the GeoLeaf layers when the core holds it, else from the map. */
function removeCogLayer(map: MapLike, layerId: string): void {
    if (!removeHostLayer(layerId)) {
        removeImageSource(map, layerId);
        return;
    }
    releaseImages(layerId);
}

// ─── addLayer ─────────────────────────────────────────────────────────────────

/**
 * Loads a Cloud Optimized GeoTIFF, decodes pixels, and shows the result on a map as a
 * georeferenced image.
 *
 * On the map the GeoLeaf core drives, with a core that holds image layers (`raster-layer`
 * capability, core ≥ 3.27.0), the image becomes a layer of the map: ranked by `opts.zIndex`
 * among the data layers, listed in the layer manager under `opts.label`, kept across a basemap
 * switch. On any other map it is added on top of the map's layers.
 *
 * @param url - Absolute http/https URL pointing to the COG file.
 * @param map - MapLibre `Map` instance.
 * @param opts - Layer options (id, opacity, overview, bands, colorMap, nodata, and on the
 *   GeoLeaf map zIndex and label). Without
 *   `nodata`, the value declared by the file is used; pixels at that value stay transparent.
 * @returns A handle exposing `.id`, `.remove()`, and `.update()`.
 */
export async function addLayer(
    url: string,
    map: MapLike,
    opts: CogLayerOptions = {}
): Promise<CogLayerHandle> {
    const layerId = opts.id ?? generateLayerId();
    const loadOpts: CogLoadOptions = {
        ...(opts.signal !== undefined && { signal: opts.signal }),
        ...(opts.maxBytes !== undefined && { maxBytes: opts.maxBytes }),
    };

    // 1. Fetch COG metadata — cached so update() does not re-fetch file headers
    const info = await getCogInfo(url, loadOpts);

    // 2–6. Overview selection → raster decode → canvas → image URL → MapLibre inject
    await executeCogPipeline(url, map, layerId, opts, info);

    return {
        id: layerId,

        remove(): void {
            removeCogLayer(map, layerId);
        },

        async update(newOpts: Partial<CogLayerOptions>): Promise<void> {
            const mergedOpts: CogLayerOptions = { ...opts, ...newOpts, id: layerId };
            removeCogLayer(map, layerId);
            await executeCogPipeline(url, map, layerId, mergedOpts, info);
        },
    };
}

// ─── Declared layers ──────────────────────────────────────────────────────────

/**
 * Loads a COG layer a profile declares — `{ "id", "plugin": "cog", "data": { "url" } }`, with
 * its `label` and `zIndex` — on the GeoLeaf map. The loader the core's profile and theme loaders
 * call for a `plugin: "cog"` layer (`GeoLeaf.plugins.registerLayerLoader`).
 *
 * @param def - The layer definition, as the profile declares it.
 * @returns The created layer id.
 * @throws {TypeError} When the definition names no absolute http(s) `data.url`.
 * @throws {Error} When no GeoLeaf map exists yet.
 */
export async function loadDeclaredLayer(def: Record<string, unknown>): Promise<string> {
    const data = def["data"] as { url?: unknown } | undefined;
    const url = typeof data?.url === "string" ? data.url : "";
    const host = (globalThis as { GeoLeaf?: GeoLeafHost }).GeoLeaf;
    const map = host?.Core?.getMap?.()?.getNativeMap?.();
    if (!map) throw new Error(`[GeoLeaf COG] No map to load layer "${String(def["id"])}" on.`);
    const handle = await addLayer(url, map as MapLike, {
        ...(typeof def["id"] === "string" && { id: def["id"] }),
        ...(typeof def["label"] === "string" && { label: def["label"] }),
        ...(typeof def["zIndex"] === "number" && { zIndex: def["zIndex"] }),
    });
    return handle.id;
}

// ─── removeLayer ──────────────────────────────────────────────────────────────

/**
 * Removes a COG layer: from the GeoLeaf layers when the core holds it, otherwise its source
 * and layer from the map.
 *
 * @param map - MapLibre `Map` instance.
 * @param layerId - The layer id returned by `addLayer()`.
 */
export function removeLayer(map: MapLike, layerId: string): void {
    removeCogLayer(map, layerId);
}

// ─── getInfo ──────────────────────────────────────────────────────────────────

/**
 * Fetches metadata from a COG file without loading any pixel data.
 *
 * @param url - Absolute http/https URL pointing to the COG file.
 * @param opts - Load options (signal, maxBytes).
 * @returns Resolved `CogInfo` object.
 */
export async function getInfo(url: string, opts: CogLoadOptions = {}): Promise<CogInfo> {
    return getCogInfo(url, opts);
}
