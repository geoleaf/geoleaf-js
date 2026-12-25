/*!
 * GeoLeaf COG Plugin — API implementation
 * © 2026 Mattieu Pottier — MIT License
 *
 * The COG pipeline behind `GeoLeaf.COG.*`. Split out of `public-api.ts`:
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
 * among the data layers, listed in the layer manager under `opts.label`, credited in the map's
 * attribution by `opts.attribution` and `opts.licence`, kept across a basemap switch. On any other map it is added on top of the map's layers.
 *
 * @param url - Absolute http/https URL pointing to the COG file.
 * @param map - MapLibre `Map` instance.
 * @param opts - Layer options (id, opacity, overview, bands, colorMap, nodata, and on the
 *   GeoLeaf map zIndex, label, attribution and licence). Without
 *   `nodata`, the value declared by the file is used; pixels at that value stay transparent.
 * @returns A handle exposing `.id`, `.remove()`, and `.update()`. The promise rejects when the
 *   file is in a coordinate system other than a geographic one in degrees or Web Mercator
 *   (EPSG:3857): the image is refused, with a message naming the system, rather than drawn at
 *   the wrong place.
 */
export async function addLayer(
    url: string,
    map: MapLike,
    opts: CogLayerOptions = {}
): Promise<CogLayerHandle> {
    // 1. Fetch COG metadata — kept, so update() does not call getCogInfo() again
    const info = await getCogInfo(url, {
        ...(opts.signal !== undefined && { signal: opts.signal }),
        ...(opts.maxBytes !== undefined && { maxBytes: opts.maxBytes }),
    });
    return mountLayer({ url, info }, map, opts);
}

/** Draws the layer of a file whose header is read, and hands back what drives it. */
async function mountLayer(
    { url, info }: { url: string; info: CogInfo },
    map: MapLike,
    opts: CogLayerOptions
): Promise<CogLayerHandle> {
    const layerId = opts.id ?? generateLayerId();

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

/** Number of entries a colour table holds: one per normalised pixel value. */
const COLOR_MAP_SIZE = 256;

/** Tells whether `entry` is one `[r, g, b, a]` colour, each channel an integer from 0 to 255. */
function isColorMapEntry(entry: unknown): entry is [number, number, number, number] {
    return (
        Array.isArray(entry) &&
        entry.length === 4 &&
        entry.every((c) => typeof c === "number" && Number.isInteger(c) && c >= 0 && c <= 255)
    );
}

/**
 * Reads the `colorMap` a declared layer carries. Absent, the layer has none; present, it is
 * either the table the renderer expects or a refusal naming the layer and the first fault.
 */
function readDeclaredColorMap(
    def: Record<string, unknown>
): CogLayerOptions["colorMap"] | undefined {
    const raw = def["colorMap"];
    if (raw === undefined) return undefined;
    const where = `[GeoLeaf COG] Layer "${String(def["id"])}": colorMap`;
    if (!Array.isArray(raw) || raw.length !== COLOR_MAP_SIZE) {
        throw new TypeError(`${where} must be an array of ${COLOR_MAP_SIZE} [r, g, b, a] entries.`);
    }
    const faulty = raw.findIndex((entry) => !isColorMapEntry(entry));
    if (faulty !== -1) {
        throw new TypeError(`${where}[${faulty}] must be four integers from 0 to 255.`);
    }
    return raw as Array<[number, number, number, number]>;
}

/** How long a declared layer waits for the header of its file, in milliseconds. */
const HEADER_DEADLINE_MS = 10_000;

/** How long a server that let a header expire is held for silent, in milliseconds. */
const SILENCE_MS = 60_000;

/** Servers that let a header expire, by origin, and until when they are held for silent. */
const _silentUntil = new Map<string, number>();

/**
 * Reads the header of a declared layer's file, or gives up: a server that takes the connection
 * and never answers is no failure to `fetch()`, and the map would wait for the layer in silence.
 * The request is then cancelled, and the server is not waited for again for a minute: its other
 * layers, or the same one asked for by the next theme, fail at once.
 */
async function readHeaderInTime(url: string, layerId: string): Promise<CogInfo> {
    const late = (): Error => new Error(`[GeoLeaf COG] Layer "${layerId}": no answer in time.`);
    const origin = URL.canParse(url) ? new URL(url).origin : "";
    if ((_silentUntil.get(origin) ?? 0) > Date.now()) throw late();
    const request = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
            _silentUntil.set(origin, Date.now() + SILENCE_MS);
            // Refused before the request is cancelled, so that the first word is this one.
            reject(late());
            request.abort();
        }, HEADER_DEADLINE_MS);
    });
    try {
        return await Promise.race([getCogInfo(url, { signal: request.signal }), deadline]);
    } finally {
        clearTimeout(timer);
    }
}

/**
 * Loads a COG layer a profile declares — `{ "id", "plugin": "cog", "data": { "url" } }`, with
 * its `label`, `zIndex`, `colorMap` and its credit (`data.attribution`, `data.licence`) — on the
 * GeoLeaf map. The loader the core's profile and
 * theme loaders call for a `plugin: "cog"` layer (`GeoLeaf.plugins.registerLayerLoader`).
 *
 * `colorMap` is the same 256-entry table `addLayer()` takes, applied to a single-band file. A
 * profile is an input nobody vouches for: a table of another shape refuses the layer instead of
 * painting it in colours nobody chose.
 *
 * @param def - The layer definition, as the profile declares it.
 * @returns The created layer id.
 * @throws {TypeError} When the definition names no absolute http(s) `data.url`, or declares a
 *   `colorMap` that is not 256 entries of four integers from 0 to 255.
 * @throws {Error} When no GeoLeaf map exists yet, or when the header of the file does not come
 *   within ten seconds — at once for a minute after that, the server being held for silent. The
 *   core then says the layer could not be loaded, as for any other.
 */
export async function loadDeclaredLayer(def: Record<string, unknown>): Promise<string> {
    const data = def["data"] as
        { url?: unknown; attribution?: unknown; licence?: unknown } | undefined;
    const url = typeof data?.url === "string" ? data.url : "";
    const host = (globalThis as { GeoLeaf?: GeoLeafHost }).GeoLeaf;
    const map = host?.Core?.getMap?.()?.getNativeMap?.();
    if (!map) throw new Error(`[GeoLeaf COG] No map to load layer "${String(def["id"])}" on.`);
    const colorMap = readDeclaredColorMap(def);
    const info = await readHeaderInTime(url, String(def["id"]));
    const opts: CogLayerOptions = {
        ...(typeof def["id"] === "string" && { id: def["id"] }),
        ...(typeof def["label"] === "string" && { label: def["label"] }),
        ...(typeof def["zIndex"] === "number" && { zIndex: def["zIndex"] }),
        ...(colorMap && { colorMap }),
        ...(typeof data?.attribution === "string" && { attribution: data.attribution }),
        ...(typeof data?.licence === "string" && { licence: data.licence }),
    };
    const handle = await mountLayer({ url, info }, map as MapLike, opts);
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
