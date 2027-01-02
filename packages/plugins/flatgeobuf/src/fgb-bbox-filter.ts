/*!
 * GeoLeaf FlatGeobuf Plugin — Bbox-filtered Loader
 *
 * Loads features spatially filtered by a bounding box via FlatGeobuf's
 * built-in R-tree index and HTTP Range requests.
 *
 * Optionally provides auto-refresh: re-fetches when the map viewport changes.
 *
 * Security:
 *   - URL validated before any network request.
 *   - maxFeatures limit enforced (default 100 000).
 *   - maxBytes ceiling enforced on the sum of the ranges read (default 50 MB).
 *   - The ranges go through this plugin's own client: header judged on the bytes the library
 *     parses, and a host that ignores `Range` refused.
 *   - Each feature walked before it is unfolded: vertices, nesting and repeats are limited.
 *   - AbortSignal propagated.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { HttpReader } from "flatgeobuf/lib/mjs/http-reader.js";
import type { Feature } from "geojson";
import type { FgbBbox, FgbBboxOptions, FgbLoadResult } from "./types.js";
import { validateLoadPreconditions, collectFeatures } from "./internal.js";
import { DEFAULT_MAX_BYTES, GuardedRangeClient } from "./fgb-guards.js";
import { guardedFromFeature } from "./fgb-feature-guard.js";

/** Default auto-refresh debounce in ms. */
const DEFAULT_DEBOUNCE_MS = 300;

/**
 * Validates that a bbox has finite, non-NaN coordinates.
 * @internal
 */
function _validateBbox(bbox: FgbBbox): boolean {
    return (
        Number.isFinite(bbox.minX) &&
        Number.isFinite(bbox.minY) &&
        Number.isFinite(bbox.maxX) &&
        Number.isFinite(bbox.maxY) &&
        bbox.minX <= bbox.maxX &&
        bbox.minY <= bbox.maxY
    );
}

/**
 * Loads features from a FlatGeobuf file filtered by a bounding box.
 *
 * FlatGeobuf uses an R-tree spatial index and HTTP Range requests to fetch
 * only the features that intersect the bbox — no need to download the entire file.
 *
 * @param url - Remote URL of the .fgb file.
 * @param bbox - Bounding box filter.
 * @param options - Load options (maxFeatures, maxBytes, signal, onHeader).
 * @returns The filtered FeatureCollection.
 * @throws Error if the URL or bbox is invalid, or the fetch fails.
 * @throws {FgbRefusedError} If the header is one no reader survives, the ranges add up to more
 *   than `maxBytes`, the host does not serve byte ranges, or a geometry is malformed or unfolds
 *   past the vertices a load may hold.
 */
export async function loadFgbBbox(
    url: string,
    bbox: FgbBbox,
    options: FgbBboxOptions = {}
): Promise<FgbLoadResult> {
    const safeUrl = validateLoadPreconditions(url, options.signal);

    if (!_validateBbox(bbox)) {
        throw new Error(
            `[GeoLeaf.FlatGeobuf] Invalid bbox: [${bbox.minX}, ${bbox.minY}, ${bbox.maxX}, ${bbox.maxY}]`
        );
    }

    // The library walks the R-tree and asks for byte ranges; the ranges themselves are served by
    // this plugin's client, which counts them and judges the header.
    const fgbRect = { minX: bbox.minX, minY: bbox.minY, maxX: bbox.maxX, maxY: bbox.maxY };
    const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
    const client = new GuardedRangeClient(safeUrl, maxBytes, options.signal);
    const reader = await HttpReader.openSource(client);
    const header: Record<string, unknown> = { ...reader.header };

    return collectFeatures(selectFeatures(reader, fgbRect, maxBytes), options, () => header);
}

/** The features of a bbox, as GeoJSON. */
async function* selectFeatures(
    reader: HttpReader,
    rect: FgbBbox,
    maxBytes: number
): AsyncGenerator<Feature> {
    const fromFeature = guardedFromFeature(maxBytes);
    for await (const hit of reader.selectBbox(rect)) {
        yield fromFeature(hit.id, hit.feature, reader.header) as Feature;
    }
}

// ─── Auto-refresh ─────────────────────────────────────────────────────────────

/** Minimal map interface for auto-refresh. */
interface MapLike {
    on(event: string, fn: () => void): void;
    off(event: string, fn: () => void): void;
    getBounds?(): {
        getWest(): number;
        getSouth(): number;
        getEast(): number;
        getNorth(): number;
    } | null;
}

/**
 * Creates a simple debounce wrapper, with the means to drop a call still pending.
 * @internal
 */
function _debounce(fn: () => void, ms: number): { call: () => void; cancel: () => void } {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const cancel = (): void => {
        if (timer) clearTimeout(timer);
        timer = null;
    };
    return {
        call: () => {
            cancel();
            timer = setTimeout(fn, ms);
        },
        cancel,
    };
}

/**
 * Registers a `moveend` listener on the map to re-fetch FGB features
 * when the viewport changes. Returns a cleanup function.
 *
 * @param map - MapLibre map instance.
 * @param _url - Unused. The URL is captured by `reloadFn`, so this listener never needs to know
 *   which file it refreshes; the parameter stays for call-shape compatibility.
 * @param options - Bbox load options; `debounceMs` throttles the refresh.
 * @param reloadFn - Callback invoked with the new bbox on each viewport change.
 * @returns Cleanup function: removes the listener and drops a refresh still waiting on the
 *   debounce, so nothing fires once it has been called.
 */
export function setupAutoRefresh(
    map: MapLike,
    _url: string,
    options: FgbBboxOptions,
    reloadFn: (bbox: FgbBbox) => void
): () => void {
    const ms = options.debounceMs ?? DEFAULT_DEBOUNCE_MS;

    const debounced = _debounce(() => {
        const bounds = map.getBounds?.();
        if (!bounds) return;
        reloadFn({
            minX: bounds.getWest(),
            minY: bounds.getSouth(),
            maxX: bounds.getEast(),
            maxY: bounds.getNorth(),
        });
    }, ms);

    map.on("moveend", debounced.call);
    return () => {
        debounced.cancel();
        map.off("moveend", debounced.call);
    };
}
