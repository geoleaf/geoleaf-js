/*!
 * GeoLeaf FlatGeobuf Plugin — API implementation
 * © 2026 Mattieu Pottier — MIT License
 *
 * The 4 entry points behind `GeoLeaf.FlatGeobuf.*` (⚠️ said `GeoLeaf.FGB` until 27/07/2026 —
 * a name mounted nowhere; see the note in `public-api.ts`) — load, loadBbox, loadAsLayer,
 * loadBboxAsLayer — plus the auto-refresh wiring and debounce they share. Split out of
 * `public-api.ts` (backlog B.12): the header claimed each function "delegates to the core
 * loader", but the facade also held the refresh state and the layer-building logic.
 * `public-api.ts` now re-exports from here and carries no logic (INV-FACADE).
 * https://geoleaf.dev
 */
import type {
    FgbBbox,
    FgbLoadOptions,
    FgbBboxOptions,
    FgbLayerOptions,
    FgbLoadResult,
} from "./types.js";
import { loadFgb } from "./fgb-loader.js";
import { loadFgbBbox, setupAutoRefresh } from "./fgb-bbox-filter.js";

// ─── GeoLeaf core accessor ────────────────────────────────────────────────────

/**
 * Shape of the core MapLibre adapter used to render the loaded data.
 * `addGeoJSONLayer` creates a `gl-src-<id>` source + fill/line/circle sub-layers;
 * `updateLayerData` replaces an existing source's data in place (auto-refresh).
 */
interface MapAdapterLike {
    addGeoJSONLayer?(id: string, data: unknown, options?: Record<string, unknown>): void;
    updateLayerData?(id: string, data: unknown): void;
    hasLayer?(id: string): boolean;
    getNativeMap?(): unknown;
}

interface GeoLeafCore {
    getMap?(): MapAdapterLike | null;
}

interface GeoLeafNS {
    Core?: GeoLeafCore;
}

function _getGeoLeaf(): GeoLeafNS {
    return (globalThis as { GeoLeaf?: GeoLeafNS }).GeoLeaf ?? {};
}

/** Auto-increment used to generate unique layer ids when none is supplied. */
let _layerSeq = 0;

/**
 * What a layer looks like when nothing styles it — an imperative call, or a declarative layer
 * whose style file names nothing or fails to load.
 *
 * 🛑 Without it the adapter's own default applied: an opaque grey fill with no outline, which
 * covered whatever lay beneath the layer — a whole country for a polygon file. A contrasted
 * outline over a translucent fill, readable on light and dark maps alike.
 */
const FGB_DEFAULT_STYLE: Readonly<Record<string, unknown>> = {
    color: "#be185d",
    weight: 2,
    opacity: 1,
    fillColor: "#ec4899",
    fillOpacity: 0.3,
    radius: 6,
};

/** Resolves the core map adapter or throws when the map is not initialized. */
function _getAdapter(): MapAdapterLike {
    const adapter = _getGeoLeaf().Core?.getMap?.();
    if (!adapter?.addGeoJSONLayer) {
        throw new Error(
            "[GeoLeaf.FlatGeobuf] Map adapter unavailable. Ensure @geoleaf/core is loaded and the map is initialized."
        );
    }
    return adapter;
}

/**
 * Renders the loaded FeatureCollection on the map through the core adapter.
 *
 * Routes through `adapter.addGeoJSONLayer` (the live MapLibre path) rather than
 * `GeoLeaf.GeoJSON.addData`, which is a no-op in MapLibre mode. The layer is drawn
 * on the map but is NOT a layer of the core's store: no panel row, no legend entry, no
 * theme hides it. A layer a profile declares does not come through here — its features
 * are handed to the core, which loads it (`readLayerFromConfig`, `config-loader.ts`).
 *
 * @returns The layer ID (auto-generated when `options.layerId` is omitted).
 */
function _addDataToMap(result: FgbLoadResult, options: FgbLayerOptions): string {
    const adapter = _getAdapter();
    const layerId = options.layerId ?? `flatgeobuf-${(_layerSeq += 1)}`;
    // A declarative layer's style (flat keys + `styleRules`), handed by `config-loader.ts` under
    // a key of its own so nothing else of the options reaches the adapter. Not part of the
    // public `FgbLayerOptions`: an imperative call has no style file, and gets FGB_DEFAULT_STYLE.
    // A declared style is passed whole and alone — merging the default under it would add an
    // outline and a fill opacity the style file never asked for.
    const declared = (options as { __declaredStyle?: Record<string, unknown> }).__declaredStyle;
    const style = declared && Object.keys(declared).length > 0 ? declared : FGB_DEFAULT_STYLE;
    adapter.addGeoJSONLayer!(layerId, result.data, {
        ...style,
        layerName: options.layerName,
        visible: options.visible ?? true,
        cluster: options.cluster ?? false,
        geometry: options.geometry,
        zIndex: options.zIndex,
    });
    return layerId;
}

// ─── load ────────────────────────────────────────────────────────────────────

/**
 * Loads a complete FlatGeobuf file from a URL and returns a GeoJSON FeatureCollection.
 *
 * @param url - Remote URL of the .fgb file.
 * @param options - Load options (maxFeatures, signal, onHeader).
 * @returns The deserialized FeatureCollection with metadata.
 */
export async function load(url: string, options?: FgbLoadOptions): Promise<FgbLoadResult> {
    return loadFgb(url, options);
}

// ─── loadBbox ────────────────────────────────────────────────────────────────

/**
 * Loads features from a FlatGeobuf file filtered by a bounding box.
 * Uses the FGB spatial index and HTTP Range requests for efficiency.
 *
 * @param url - Remote URL of the .fgb file.
 * @param bbox - Bounding box filter { minX, minY, maxX, maxY }.
 * @param options - Load options (maxFeatures, signal, onHeader).
 * @returns The filtered FeatureCollection.
 */
export async function loadBbox(
    url: string,
    bbox: FgbBbox,
    options?: FgbBboxOptions
): Promise<FgbLoadResult> {
    return loadFgbBbox(url, bbox, options);
}

// ─── loadAsLayer ──────────────────────────────────────────────────────────────

/**
 * Loads a complete FlatGeobuf file and adds it as a GeoJSON layer on the map, painted with a
 * default style — a contrasted outline over a translucent fill; the options carry no style.
 *
 * @param url - Remote URL of the .fgb file.
 * @param options - Layer options (layerId, visible, cluster, maxFeatures…).
 * @returns The created layer ID.
 */
export async function loadAsLayer(url: string, options: FgbLayerOptions = {}): Promise<string> {
    const result = await loadFgb(url, options);
    return _addDataToMap(result, options);
}

// ─── loadBboxAsLayer ──────────────────────────────────────────────────────────

/**
 * Loads FlatGeobuf features filtered by bbox and adds them as a GeoJSON layer, painted like
 * {@link loadAsLayer}'s. Optionally sets up auto-refresh to re-fetch on viewport change.
 *
 * The refresh lasts as long as the layer: once the layer has been removed from the map
 * (`removeLayer` on the map adapter), the next viewport change removes the listener instead of
 * fetching. When two refreshes overlap, only the answer to the latest one is drawn.
 *
 * @param url - Remote URL of the .fgb file.
 * @param bbox - Initial bounding box filter.
 * @param options - Layer + bbox options (autoRefresh, debounceMs…).
 * @returns The created layer ID.
 */
export async function loadBboxAsLayer(
    url: string,
    bbox: FgbBbox,
    options: FgbLayerOptions = {}
): Promise<string> {
    const result = await loadFgbBbox(url, bbox, options);
    const layerId = _addDataToMap(result, options);

    // Set up auto-refresh if requested
    if (options.autoRefresh) {
        const adapter = _getGeoLeaf().Core?.getMap?.();
        const nativeMap =
            adapter && typeof adapter.getNativeMap === "function" ? adapter.getNativeMap() : null;

        if (nativeMap && typeof (nativeMap as { on?: unknown }).on === "function") {
            // A refresh belongs to the layer it feeds. Nothing tells a plugin that a layer
            // drawn through the adapter has been removed, so each refresh asks the adapter:
            // once the layer is gone, the listener removes itself instead of fetching for a
            // source that no longer exists.
            const layerGone = (): boolean => adapter?.hasLayer?.(layerId) === false;
            // Two refreshes may answer out of order; only the latest one asked may write.
            let generation = 0;
            const stop = setupAutoRefresh(
                nativeMap as Parameters<typeof setupAutoRefresh>[0],
                url,
                options,
                (newBbox) => {
                    if (layerGone()) {
                        stop();
                        return;
                    }
                    const asked = (generation += 1);
                    // The callback must return void. The body swallows every failure
                    // on purpose, so there is nothing to await and nothing to reject.
                    void (async () => {
                        try {
                            const refreshed = await loadFgbBbox(url, newBbox, options);
                            if (asked !== generation) return;
                            if (layerGone()) {
                                stop();
                                return;
                            }
                            // In-place data replacement via the adapter (setData on the source).
                            adapter?.updateLayerData?.(layerId, refreshed.data);
                        } catch {
                            // Silently ignore auto-refresh errors (network, abort, etc.)
                        }
                    })();
                }
            );
        }
    }

    return layerId;
}
