/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description Reads the features of a layer the profile declares, without showing it.
 *
 * A plugin that computes over two layers (a spatial join, a count) only saw the layers the map
 * had loaded: a layer of a theme not opened yet gave it nothing. This reads such a layer's
 * collection from where the profile says it is, and hands the features over — no source, no
 * style, no entry in the layer panel.
 *
 * What it reads, and what it refuses by name ({@link LayerNotReadableError}):
 *
 * - **Read**: a GeoJSON collection from the layer's data file, from a remote address
 *   (`data.dataUrl`), or carried inline by the profile. The per-source mapping (`data.mapping`)
 *   and the conversion to GeoJSON are applied as when the layer is shown.
 * - **Refused**: a layer loaded by a plugin, walked from an OGC API, drawn from vector tiles or
 *   a raster, or read from the device's store.
 * - **Not applied**: the layer's attribute join. The features are the source's own.
 *
 * Bounds: the byte ceiling of every remote read, 30 s at most, and the caller's `AbortSignal`.
 *
 * 🛑 **The raw answer is kept for the layer's first display.** When a theme then shows the
 * layer, the loader takes it ({@link takeDeclaredRead}) instead of asking the network again —
 * once: the entry leaves with that display. It is kept five minutes at most: past that age the
 * source may have moved, and the layer is fetched when shown. A few answers are kept at most;
 * past that count, the oldest goes.
 */

import {
    LayerNotReadableError,
    type DeclaredReadOptions,
    type DeclaredReadRefusal,
} from "../../geojson/declared-layer-seam.js";
import { fetchWithDeclaredHeaders } from "../../geojson/loader/declared-headers-fetch.js";
import { prepareDeclaredData } from "../../geojson/loader/single-layer.js";
import { readJsonWithin } from "../../geojson/response-ceiling.js";
import { asObject } from "../../../utils/general/type-guards.js";
import type { ProfileLayerConfig } from "./core.js";

/** The longest a read may take: the delay of the other bounded remote reads. */
const DECLARED_READ_TIMEOUT_MS = 30_000;

/** What the theme engine resolves for a declared layer. */
interface DeclaredLayerSource {
    layerConfig: ProfileLayerConfig;
    source: { dataUrl: string | null; inline: boolean };
    profileId: string | null;
}

/**
 * How many answers are kept at once. A layer read and never shown would otherwise hold its
 * collection for the life of the page: past this count, the oldest answer goes, and the layer
 * it belonged to is simply fetched again when it is shown.
 */
const HELD_MAX = 4;

/** How long an answer may stand in for the source, in milliseconds. */
const HELD_MAX_AGE_MS = 5 * 60_000;

/** Raw answers kept for the first display, by profile and layer, with when each was read. */
const _held = new Map<string, { raw: unknown; at: number }>();

const _key = (layerId: string, profileId: string | null): string =>
    `${profileId ?? ""}\u0000${layerId}`;

/**
 * Hands over, once, the raw answer a read kept for this layer.
 *
 * @param layerId - The layer about to be shown.
 * @param profileId - The active profile's id.
 * @returns The raw answer, or `null` when no read kept one, or when it is over five minutes old.
 * @internal
 */
export function takeDeclaredRead(layerId: string, profileId: string | null): unknown {
    const key = _key(layerId, profileId);
    const entry = _held.get(key);
    _held.delete(key);
    return entry && Date.now() - entry.at <= HELD_MAX_AGE_MS ? entry.raw : null;
}

/** Keeps an answer, and lets the oldest go past {@link HELD_MAX}. */
function _hold(key: string, raw: unknown): void {
    _held.delete(key);
    _held.set(key, { raw, at: Date.now() });
    const oldest = _held.size > HELD_MAX ? _held.keys().next().value : undefined;
    if (oldest !== undefined) _held.delete(oldest);
}

/** Whether a `data.vectorTiles` block draws the layer: declared, and not switched off. */
function _tilesArmed(vectorTiles: unknown): boolean {
    const tiles = asObject(vectorTiles);
    return !!tiles && tiles["enabled"] !== false;
}

/** Whether the layer is read from the device's store. */
function _readsStore(layerConfig: ProfileLayerConfig): boolean {
    return asObject(Reflect.get(layerConfig, "offline"))?.["enabled"] === true;
}

/** Why this layer's data cannot be read as one collection, or `null`. */
function _refusal(layerConfig: ProfileLayerConfig): DeclaredReadRefusal | null {
    if (layerConfig.plugin) return "plugin";
    const data = asObject(layerConfig.data) ?? {};
    if (data["ogcApi"]) return "ogcApi";
    if (data["raster"]) return "raster";
    if (_tilesArmed(data["vectorTiles"])) return "vectorTiles";
    return _readsStore(layerConfig) ? "offline" : null;
}

/** The headers the layer declares for its source, when they are a plain map of strings. */
function _declaredHeaders(layerConfig: ProfileLayerConfig): Record<string, string> | undefined {
    const declared = asObject(asObject(layerConfig.data)?.["headers"]);
    if (!declared) return undefined;
    const pairs: [string, string][] = [];
    for (const [name, value] of Object.entries(declared)) {
        if (typeof value === "string") pairs.push([name, value]);
    }
    return Object.fromEntries(pairs);
}

/** The delay of one read: the caller's when it shortens the default, else the default. */
function _delay(options: DeclaredReadOptions): number {
    const asked = options.timeoutMs;
    return typeof asked === "number" && Number.isFinite(asked) && asked > 0
        ? Math.min(asked, DECLARED_READ_TIMEOUT_MS)
        : DECLARED_READ_TIMEOUT_MS;
}

/** Fetches and parses the collection, under the byte ceiling, the delay and the caller's signal. */
async function _fetchRaw(
    url: string,
    headers: Record<string, string> | undefined,
    options: DeclaredReadOptions
): Promise<unknown> {
    const controller = new AbortController();
    const outer = options.signal;
    const onAbort = (): void => controller.abort(outer?.reason);
    if (outer?.aborted) onAbort();
    else outer?.addEventListener("abort", onAbort, { once: true });
    const timer = setTimeout(
        () => controller.abort(new DOMException("The read took too long.", "TimeoutError")),
        _delay(options)
    );
    try {
        const response = await fetchWithDeclaredHeaders(url, headers, {
            signal: controller.signal,
        });
        if (!response.ok) throw new Error(`HTTP ${response.status} for the layer's data`);
        return await readJsonWithin(response, url);
    } finally {
        clearTimeout(timer);
        outer?.removeEventListener("abort", onAbort);
    }
}

/** A GeoJSON feature, as far as its envelope says. */
function _isFeature(value: unknown): value is GeoJSON.Feature {
    return asObject(value)?.["type"] === "Feature";
}

/**
 * Reads the features of a layer the active profile declares.
 *
 * @param layerId - The layer's id.
 * @param options - The caller's signal and delay.
 * @param resolve - Resolves the layer's declaration and source from the active profile.
 * @returns The layer's features, mapped and converted as when the layer is shown. The promise
 *   rejects with a {@link LayerNotReadableError} for a layer that is not declared or whose
 *   source is not a collection, with the signal's reason when the read is aborted, with a
 *   `TimeoutError` past the delay, and with the error of the read itself (HTTP status, size).
 * @example
 * const features = await readDeclaredLayer("sites", { signal }, resolveDeclaredSource);
 */
export async function readDeclaredLayer(
    layerId: string,
    options: DeclaredReadOptions,
    resolve: (layerId: string) => DeclaredLayerSource | null
): Promise<GeoJSON.Feature[]> {
    const found = resolve(layerId);
    if (!found) throw new LayerNotReadableError(layerId, "undeclared");
    const { layerConfig, source, profileId } = found;
    const refusal = _refusal(layerConfig);
    if (refusal) throw new LayerNotReadableError(layerId, refusal);

    let raw: unknown;
    if (source.inline) {
        raw = layerConfig.inlineData;
    } else {
        if (!source.dataUrl) throw new LayerNotReadableError(layerId, "undeclared");
        raw = await _fetchRaw(source.dataUrl, _declaredHeaders(layerConfig), options);
        // Kept for the first display: the theme that shows the layer does not ask again.
        _hold(_key(layerId, profileId), raw);
    }
    const collection = prepareDeclaredData(raw, layerConfig.data, layerId);
    return Array.isArray(collection.features) ? collection.features.filter(_isFeature) : [];
}
