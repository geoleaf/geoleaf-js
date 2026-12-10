/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf GeoJSON Module - Aggregator — main module delegating to sub-modules.
 *
 * Architecture:
 * - geojson/shared.js        : Shared state, constants, STYLE_OPERATORS
 * - geojson/style-resolver.js: styleRules evaluation
 * - geojson/layers/   : Layer management (show/hide/toggle/remove)
 * - geojson/loader/          : Loading (loadUrl, loadFromActiveProfile)
 * - geojson/popup-tooltip.js : Unified popups and tooltips
 */

import { Log } from "../../utils/log/index.js";
import { GeoJSONShared as SharedModule } from "./shared.ts";
import {
    _resolveGeometryFilteredIds,
    _applyFeatureVisibilityForLayer,
    getFeatures as _getFeatures,
    canIdentifyFeatures,
} from "./geojson-filter.js";
import { dispatchGeoLeafEvent } from "../events/event-bus.js";
import {
    evaluateStyleCondition,
    getFeatureProperty,
    getGeometryType,
    isPointGeometry,
    isLineGeometry,
    isPolygonGeometry,
    validateFeature,
    validateFeatureCollection,
    extractCoordinates,
    calculateBounds,
} from "./geojson-utils.ts";
import { getGeoLeaf } from "../../utils/general/geoleaf-global.js";
import { bindZoomRangeSync } from "./layers/zoom-range-sync.js";
import { WorkerManager } from "./worker-manager.js";
import type {
    GeoJSONAdapter,
    GeoJSONInitOptions,
    GeoJSONLayerDef,
    GeoJSONLayerEntry,
    GeoJSONNativeMap,
    GeoJSONSharedState,
} from "./core-types.js";
import type { GeoJSONFeature } from "./geojson-types.js";
import type { LayerDataDiff } from "../../contracts/map-adapter.contract.js";
import type {
    CoreLayerManagerLike,
    CoreLoaderLike,
    TaxonomySymbolResolver,
} from "./loader/loader-types.js";
import { injectSymbolIds } from "./loader/symbol-injector.js";
import { rebindFeatureInteractionEvents } from "./feature-interaction.js";

/** Minimal Utils surface read during init() for map resolution / option merging. */
interface InitUtils {
    ensureMap?: (map: unknown) => GeoJSONAdapter | null;
    mergeOptions?: (
        current: Record<string, unknown>,
        incoming: Record<string, unknown>
    ) => Record<string, unknown>;
    [key: string]: unknown;
}

// ──────────────────────────────────────────
//   LAZY GETTERS FOR SUB-MODULES
// ──────────────────────────────────────────

/**
 * Applies a unit mutation: the change goes to the engine as a DIFF when the layer can be
 * addressed by id, and as a whole-collection re-feed when it cannot.
 *
 * `features` is the array the caller has ALREADY mutated in place — the store's own array,
 * not a copy. That is the point of the whole path: `addFeature` on a layer of 100 000 costs
 * one `push` and a diff of one, instead of a fresh array of 100 001 and a full
 * re-serialisation to the worker.
 *
 * 🛑 **The fallback lives HERE, not in the adapter, and that is what makes it observable.**
 * Re-feeding needs the whole collection, which this layer holds and the adapter deliberately
 * does not. Keeping the decision on this side means a unit test with a fake adapter can
 * assert *which* of the two paths ran — and a fallback nobody can see fire is a fallback
 * that quietly becomes the only path, which is how a diff optimisation dies without a
 * single test turning red.
 *
 * 🛑 **A free function, NOT a member of `GeoJSONCore` — and that is not a style choice.**
 * `globals.geojson.ts` mounts that object wholesale as `GeoLeaf.GeoJSON`, so a member here
 * would be public API: typed, documented, frozen by the semver ratchet and owed to
 * integrators forever, for a seam whose only two callers are in this directory. The boot
 * golden master caught the first attempt, which is what it is for.
 *
 * @param layerId - Layer whose features changed.
 * @param diff - The change, expressed as what moved.
 * @param features - The layer's features AFTER the mutation.
 */
export function applyLayerDiff(
    layerId: string,
    diff: LayerDataDiff,
    features: GeoJSONFeature[]
): void {
    const state = getState();
    if (!state) return;
    const entry = state.layers?.get(layerId);
    if (entry) {
        entry.features = features;
        // A diff mutates the array in place: the search index cannot see it change.
        entry._searchIndex = undefined;
        const fc = entry.geojson as { type?: unknown; features?: unknown } | null | undefined;
        // Republish the envelope only when it no longer wraps this very array —
        // `getLayerData()` reads it, and rebuilding it per mutation would allocate an object
        // per keystroke for no reader's benefit.
        if (!fc || fc.type !== "FeatureCollection" || fc.features !== features) {
            entry.geojson = { type: "FeatureCollection", features };
        }
    }
    const adapter = state.adapter;
    const diffed =
        !!entry && _isDiffable(entry, layerId) && adapter?.applyDataDiff?.(layerId, diff) === true;
    if (diffed) _followSubLayers(state, layerId);
    if (diffed) return;
    adapter?.updateLayerData?.(layerId, { type: "FeatureCollection", features });
    _followSubLayers(state, layerId);
}

/**
 * Brings the kernel up to date with the sub-layers a write may have ADDED to a layer.
 *
 * The adapter completes a layer's sub-layers when it receives a geometry it could not draw.
 * Two things on this side were read once, at the layer's load, and would otherwise describe
 * the layer as it was: the sub-layer list its entry keeps, and the gestures bound on it — a
 * sub-layer drawn and never heard is the defect a layer created empty had.
 *
 * Compared by count: a write only ever adds, and a layer whose list did not grow pays one
 * registry read.
 */
function _followSubLayers(state: GeoJSONSharedState, layerId: string): void {
    const entry = state.layers?.get(layerId);
    const adapter = state.adapter;
    const known = entry?._maplibreSubLayerIds;
    const now = adapter?.getLayerRegistry?.()?.getSubLayerIds(layerId);
    if (!entry || !known || !now || now.length === known.length) return;
    entry._maplibreSubLayerIds = [...now];
    rebindFeatureInteractionEvents(layerId, entry._maplibreSubLayerIds);
}

/**
 * Names the icon of each point of a collection about to be written to a layer that draws
 * icons (`showIconsOnMap`) — the step a first load runs on its data, replayed on a write.
 *
 * 🛑 The icon sub-layer draws the features that carry a `symbolId`, and only the loader
 * injected it: a collection written afterwards reached the source bare, so a layer created
 * empty and filled later never showed an icon, and a layer loaded with its icons lost them at
 * the first whole-collection write. Idempotent — a collection that already went through the
 * loader's preparation resolves to the same ids.
 *
 * ⚠️ Like the first load, it writes `properties.symbolId` INTO the features it is given.
 * No-op without the taxonomy capability, whose resolver it reads when called, not at import.
 */
function _tagIcons(state: GeoJSONSharedState, layerId: string, data: unknown): void {
    const def = state.layers?.get(layerId)?.config as { showIconsOnMap?: unknown } | undefined;
    if (!def?.showIconsOnMap) return;
    const fc = data as { features?: unknown[] } | null | undefined;
    if (!fc || !Array.isArray(fc.features)) return;
    const taxonomy = getGeoLeaf()?.Taxonomy as
        { resolvePoiIcon?: TaxonomySymbolResolver } | undefined;
    injectSymbolIds(fc, layerId, taxonomy?.resolvePoiIcon);
}

/**
 * Names the icon of features about to be ADDED to a layer that draws icons — the unit
 * mutations' side of what `GeoJSONCore.updateLayerData` does for a whole collection.
 *
 * `addFeature` and `mergeFeatures` reach the engine as a diff, by a road that never passes
 * through the whole-collection write: the features they added drew bare discs on an icon
 * layer. Only the features passed in are resolved — never the whole store, which a mutation
 * per keystroke would otherwise walk each time.
 *
 * A free function, not a member of `GeoJSONCore`, for the reason `applyLayerDiff` gives: that
 * object is mounted wholesale as `GeoLeaf.GeoJSON`.
 *
 * @param layerId - The layer the features are added to.
 * @param features - The features being added; `properties.symbolId` is written into them.
 */
export function tagLayerIcons(layerId: string, features: readonly unknown[]): void {
    const state = getState();
    if (state) _tagIcons(state, layerId, { features: features as unknown[] });
}

/**
 * Answers "can this layer's features be addressed one by one?", computing it at most
 * once per collection.
 *
 * 🛑 **LAZY, and the laziness is the economy.** The predicate is O(N). Running it on
 * every whole-collection write would tax the paths that never diff — boot, profile
 * loads, filter re-feeds, OGC refreshes — for an answer most layers never consult;
 * measured at ~6 % of the core suite's wall time when it was eager, which under a
 * parallel CI load was enough to push the three slowest boot tests past their budget.
 * Writing a collection now merely INVALIDATES the answer (`undefined` = not yet asked),
 * and the first unit mutation on that layer pays for it, once.
 *
 * ⚠️ A layer that cannot be identified is NAMED, once per collection, rather than
 * quietly degraded: missing or duplicate `properties.id` costs it GPU filtering AND
 * partial updates at the same time, and both failures are invisible from outside — the
 * map keeps working, more slowly, forever. Warning here rather than at write time also
 * means it fires only when it has a consequence.
 */
function _isDiffable(entry: GeoJSONLayerEntry, layerId: string): boolean {
    const cached = entry._diffable;
    if (typeof cached === "boolean") return cached;
    const now = canIdentifyFeatures(entry.features || []);
    entry._diffable = now;
    if (!now) {
        Log.warn(
            `[GeoJSON] Layer "${layerId}": features lack a unique properties.id — GPU filtering ` +
                "and partial source updates both fall back to full re-feeds."
        );
    }
    return now;
}

const getState = (): GeoJSONSharedState => SharedModule.state;

const getLayerManager = (): CoreLayerManagerLike | undefined =>
    getGeoLeaf()?._GeoJSONLayerManager as CoreLayerManagerLike | undefined;

const getLoader = (): CoreLoaderLike | undefined =>
    getGeoLeaf()?._GeoJSONLoader as CoreLoaderLike | undefined;

function _validateZoomOnFit(options: GeoJSONInitOptions, g: GeoLeafGlobal | undefined): void {
    if (
        typeof options.maxZoomOnFit !== "number" ||
        options.maxZoomOnFit < 1 ||
        options.maxZoomOnFit > 20
    ) {
        Log.warn("[GeoLeaf.GeoJSON] options.maxZoomOnFit must be a number between 1 and 20.");
        const constants = g?.CONSTANTS as { GEOJSON_MAX_ZOOM_ON_FIT?: number } | undefined;
        options.maxZoomOnFit = constants ? (constants.GEOJSON_MAX_ZOOM_ON_FIT ?? 18) : 18;
    }
}

function _mergeInitOptions(
    current: Record<string, unknown>,
    incoming: Record<string, unknown>,
    g: GeoLeafGlobal | undefined
): Record<string, unknown> {
    const utils = g?.Utils as InitUtils | undefined;
    return utils?.mergeOptions
        ? utils.mergeOptions(current, incoming)
        : Object.assign({}, current, incoming);
}

const GeoJSONModule = {
    /** Getters for direct state access (compatibility) */
    get _map() {
        return getState() ? getState().map : null;
    },
    get _layers() {
        return getState() ? getState().layers : new Map<string, GeoJSONLayerEntry>();
    },
    get _options() {
        return getState() ? getState().options : {};
    },
    get DEFAULT_STYLES() {
        return SharedModule.DEFAULT_STYLES;
    },

    STYLE_OPERATORS: SharedModule.STYLE_OPERATORS,
    evaluateStyleCondition,
    getFeatureProperty,
    getGeometryType,
    isPointGeometry,
    isLineGeometry,
    isPolygonGeometry,
    validateFeature,
    validateFeatureCollection,
    extractCoordinates,
    calculateBounds,

    /**
     * Validates options passed to init()
     * @param {Object} options
     * @private
     */
    _validateOptions(options: GeoJSONInitOptions): GeoJSONInitOptions {
        const map = options.map as
            { getNativeMap?: unknown; addLayer?: unknown } | null | undefined;
        if (map && typeof map.getNativeMap !== "function" && typeof map.addLayer !== "function") {
            Log.warn(
                "[GeoLeaf.GeoJSON] options.map does not appear to be a valid map or adapter instance."
            );
        }
        if (options.defaultStyle && typeof options.defaultStyle !== "object") {
            Log.warn("[GeoLeaf.GeoJSON] options.defaultStyle must be an object.");
            delete options.defaultStyle;
        }
        if (options.onEachFeature && typeof options.onEachFeature !== "function") {
            Log.warn("[GeoLeaf.GeoJSON] options.onEachFeature must be a function.");
            delete options.onEachFeature;
        }
        if (options.pointToLayer && typeof options.pointToLayer !== "function") {
            Log.warn("[GeoLeaf.GeoJSON] options.pointToLayer must be a function.");
            delete options.pointToLayer;
        }
        if (options.maxZoomOnFit !== undefined) _validateZoomOnFit(options, getGeoLeaf());
        return options;
    },

    /**
     * Initialise the module GeoJSON.
     *
     * @param {Object} options
     * @param {unknown} [options.map] - Map instance. Si absent, tentative via GeoLeaf.Core.getMap().
     * @param {Object} [options.defaultStyle]
     * @param {Object} [options.defaultPointStyle]
     * @param {Function} [options.onEachFeature]
     * @param {Function} [options.pointToLayer]
     * @param {boolean} [options.fitBoundsOnLoad]
     * @param {number} [options.maxZoomOnFit]
     * @returns {unknown} - The GeoJSON layer or null on failure.
     */
    init(options: GeoJSONInitOptions = {}): unknown {
        const state = getState();
        if (!state) {
            Log.error("[GeoLeaf.GeoJSON] shared.js module not loaded.");
            return null;
        }
        // Validation
        options = this._validateOptions(options);
        // ── MapLibre mode ─────────────────────────────────────────────────
        // Detect MapLibre adapter: options.map may be the adapter itself,
        // or fall back to GeoLeaf.Core.getMap() which returns the adapter.
        const core = getGeoLeaf()?.Core as { getMap?: () => unknown } | undefined;
        const mapOrAdapter =
            (options.map as { getNativeMap?: unknown } | null | undefined) ||
            (core?.getMap?.() as { getNativeMap?: unknown } | null | undefined) ||
            null;
        const adapter =
            mapOrAdapter && typeof mapOrAdapter.getNativeMap === "function"
                ? (mapOrAdapter as unknown as GeoJSONAdapter)
                : null;
        const nativeMap = adapter?.getNativeMap?.() as GeoJSONNativeMap | null | undefined;
        const isMapLibre = nativeMap && typeof nativeMap.addSource === "function";
        if (isMapLibre) {
            state.adapter = adapter;
            state.map = nativeMap;
            state.options = _mergeInitOptions(
                state.options,
                options as Record<string, unknown>,
                getGeoLeaf()
            );
            // No panes, no layer groups in MapLibre — layer ordering via registry
            state.layerGroup = null;
            state.geoJsonLayer = null;
            state.layers = new Map<string, GeoJSONLayerEntry>();
            Log.info("[GeoLeaf.GeoJSON] Module initialized (MapLibre mode)");
            // No basemap-switch rebuild listener: the adapter's transformStyle
            // preserves the GeoLeaf sources/layers across map.setStyle() natively —
            // `minzoom`/`maxzoom` travel with the serialized specs, so the native scale
            // window survives a basemap swap on its own.
            // Latitude watcher: a scale bound converts to a zoom THROUGH the latitude, so
            // the ranges posted at load time drift as the map travels north/south (S5/N-1b).
            bindZoomRangeSync(state.map);
            return null;
        }
        Log.error(
            "[GeoLeaf.GeoJSON] MapLibre adapter not found. Pass a valid map adapter in init({ map })."
        );
        return null;
    },

    // ──────────────────────────────────────────
    //   DELEGATION TO LAYER MANAGER
    // ──────────────────────────────────────────

    getLayerById(layerId: string): GeoJSONLayerEntry | null {
        const LayerManager = getLayerManager();
        return LayerManager ? LayerManager.getLayerById(layerId) : null;
    },

    /**
     * Returns a loaded layer's authored config object (the layer definition
     * stored on its runtime entry), or `null` when the layer is unknown.
     *
     * Runtime read seam for capability plugins (e.g. `@geoleaf-plugins/feature-info`)
     * that need per-layer config at click/hover time. This is config passthrough
     * (plumbing), not rendering: the kernel exposes the already-loaded config,
     * the plugin interprets it. Reads the shared state directly (same source as
     * the POI config resolution) so it works regardless of layer-manager wiring.
     *
     * @param layerId - GeoLeaf layer id.
     */
    getLayerConfig(layerId: string): GeoJSONLayerDef | null {
        return SharedModule.getLayerById(layerId)?.config ?? null;
    },

    getLayerData(layerId: string): unknown {
        const LayerManager = getLayerManager();
        return LayerManager ? LayerManager.getLayerData(layerId) : null;
    },

    /**
     * Replaces the GeoJSON data of an existing layer in real time.
     *
     * Updates both the MapLibre source (`source.setData()`) and the in-memory
     * state so that subsequent `getLayerData()` calls return the fresh data.
     *
     * Announces `geoleaf:layer:updated`, once per call, for a layer the store holds: an open
     * table and an active filter follow it, as they follow `GeoLeaf.Layers.setData`. Since
     * 3.15.0 — the write was silent before.
     *
     * On a layer that draws icons (`showIconsOnMap`), each point of the collection is given
     * the `symbolId` its taxonomy resolves, as at the first load — written into the features
     * passed in — and the images it names are registered. Since 3.16.0: a layer created empty
     * and filled through this method drew bare discs before.
     *
     * @param {string} layerId - ID of the layer to update.
     * @param {unknown} data - GeoJSON FeatureCollection (or any valid GeoJSON) to set.
     */
    updateLayerData(layerId: string, data: unknown): void {
        const state = getState();
        if (!state) return;
        _tagIcons(state, layerId, data);
        // Update MapLibre source via adapter
        const adapter = state.adapter;
        if (adapter && typeof adapter.updateLayerData === "function") {
            adapter.updateLayerData(layerId, data);
        }
        _followSubLayers(state, layerId);
        // Keep in-memory state consistent so getLayerData() returns fresh data.
        // Delegated to the shared state's own writer — see its header for why every
        // whole-collection write must pass through exactly one place. It also invalidates
        // the diff verdict and announces the write.
        SharedModule.setLayerCollection(layerId, data);
    },

    getAllLayers(): unknown[] {
        const LayerManager = getLayerManager();
        return LayerManager ? LayerManager.getAllLayers() : [];
    },

    showLayer(layerId: string): void {
        const LayerManager = getLayerManager();
        if (LayerManager) LayerManager.showLayer(layerId);
    },

    hideLayer(layerId: string): void {
        const LayerManager = getLayerManager();
        if (LayerManager) LayerManager.hideLayer(layerId);
    },

    toggleLayer(layerId: string): void {
        const LayerManager = getLayerManager();
        if (LayerManager) LayerManager.toggleLayer(layerId);
    },

    /**
     * Removes a layer from the map and from the layer store: hidden first when visible, its
     * engine sources and sub-layers destroyed, its entry deleted.
     *
     * An id the store does not hold is not an error: the call logs a warning and does nothing.
     *
     * @param {string} layerId - ID of the layer to remove.
     */
    removeLayer(layerId: string): void {
        const LayerManager = getLayerManager();
        if (LayerManager) LayerManager.removeLayer(layerId);
    },

    /**
     * Restyles an existing layer in place, without reloading its data.
     *
     * ⚠️ Takes a FLAT style, not a style document: the paint keys at the root, with the
     * document's `styleRules` alongside — `{ ...doc.style, styleRules: doc.styleRules }`. A whole
     * document passed as is leaves its paint keys nested under `style`, where nothing reads them.
     * A `classes` block is not resolved here: the style selector and the theme applier compute
     * its rules before calling this, so a caller holding a graduated style computes them too.
     *
     * The style given becomes the layer's `currentStyle`. A vector-tile layer is restyled by the
     * vector-tiles subsystem instead.
     *
     * @example
     * ```ts
     * const doc = { style: { fillColor: "#3388ff", fillOpacity: 0.4 }, styleRules: [] };
     * GeoLeaf.GeoJSON?.setLayerStyle?.("parcels", { ...doc.style, styleRules: doc.styleRules });
     * ```
     *
     * @param {string} layerId - ID of the layer to restyle.
     * @param {unknown} styleConfig - The flat style: paint keys, and `styleRules`.
     * @returns {boolean} `true` once the style is handed to the map; `false` when the layer is
     *   unknown (a warning is logged), when no map adapter can apply it, or before the GeoJSON
     *   subsystem is loaded.
     */
    setLayerStyle(layerId: string, styleConfig: unknown): boolean {
        const LayerManager = getLayerManager();
        return LayerManager ? LayerManager.setLayerStyle(layerId, styleConfig) : false;
    },

    // ──────────────────────────────────────────
    //   DELEGATION TO LOADER
    // ──────────────────────────────────────────

    loadFromActiveProfile(options: Record<string, unknown> = {}): Promise<unknown[]> {
        const Loader = getLoader();
        return Loader ? Loader.loadFromActiveProfile(options) : Promise.resolve([]);
    },

    // ──────────────────────────────────────────
    //   WORKER
    // ──────────────────────────────────────────

    /**
     * Sets the URL of the GeoJSON Web Worker script; `null` restores the default.
     *
     * The default is `geojson-worker.js` in the directory of the LAST `<script src>` of the page
     * whose URL names a `geoleaf…js` file, without that script's query string — looked up once,
     * when the bundle loads. A bundle loaded by a `<script type="module">` whose `src` names
     * `geoleaf.esm.js` thus finds its own directory — unless another such tag, from another directory, comes after
     * it in the page: a plugin's `geoleaf-*.plugin.js`, say. A bundle imported from an inline
     * `<script type="module">` has no such tag: the default then resolves against the PAGE, or
     * against a plugin's directory if one is loaded by `<script src>`. A bundler build depends
     * on the scripts it emits. This member is how those hosts point at the
     * worker at all — and how a host that serves its files under a content token (`?v=…`) with a
     * long cache lifetime keeps a new version of the library from running against a cached worker
     * from the previous one.
     *
     * - Call it once the bundle has loaded and before `GeoLeaf.boot()` to cover the first
     *   worker. A URL set later applies to the next worker built: a running worker keeps its
     *   script until it is torn down — after an idle delay, by `dispose()`, or by an error.
     * - The browser resolves the URL against the page, as `new Worker()` does, and it must be
     *   same-origin: a browser refuses a cross-origin worker script, and GeoJSON is then fetched
     *   on the main thread instead.
     * - When a worker fails — its script did not load, or it crashed — the loads in flight none
     *   of whose chunks had arrived are replayed on the main thread; a load that had received
     *   chunks is rejected. Later loads go to the main thread only if the URL that failed
     *   is still the current one: a URL set after that worker was built is tried at the next load.
     * - A valid call — a URL or `null` — also clears an earlier worker failure, which otherwise
     *   sends every later load to the main thread for the rest of the session.
     *
     * Any other value than a non-blank string or `null` throws a `TypeError` — raised by the
     * worker manager this member delegates to.
     *
     * @param url - A non-blank URL, or `null` for the default.
     *
     * @example
     * ```js
     * GeoLeaf?.GeoJSON?.setWorkerUrl("/assets/geoleaf/geojson-worker.js?v=3f9a2c");
     * ```
     */
    setWorkerUrl(url: string | null): void {
        WorkerManager.setWorkerUrl(url);
    },

    // ──────────────────────────────────────────
    //   FEATURE FILTERING
    // ──────────────────────────────────────────

    /**
     * Filters the features of every GeoJSON layer.
     * Shows only features that pass the predicate.
     *
     * The predicate runs in JS (so arbitrary logic — substring search, distance,
     * nested fields — is supported), but the resulting visible set is applied on
     * the GPU via `map.setFilter` on feature ids (no source re-tiling) for
     * non-clustered layers with unique `properties.id`; clustered / id-less
     * layers fall back to re-feeding the filtered data (RM-P1).
     *
     * Every geometry is filtered alike, lines included. `options.geometryType` narrows
     * the pass to one family (`point`, `line`, `polygon`), and a layer joins it under any
     * spelling its profile may declare (`polyline`, `multipolygon`, …). A vector-tile
     * layer keeps no feature in memory and is left unfiltered.
     *
     * @param {Function} filterFn - Fonction (feature, layerId) => boolean
     * @param {Object} [options] - Additional options
     * @returns {Object} - `{ filtered, total, visible, shownTotal, shownVisible }` — the last two
     *   count only the layers currently shown (a hidden layer is filtered all the same).
     */
    filterFeatures(
        filterFn: (feature: GeoJSONFeature, layerId: string) => boolean,
        options: { layerIds?: string | string[]; geometryType?: string } = {}
    ): {
        filtered: number;
        total: number;
        visible: number;
        shownTotal: number;
        shownVisible: number;
    } {
        const state = getState();
        if (typeof filterFn !== "function") {
            Log.warn("[GeoLeaf.GeoJSON] filterFeatures: filterFn must be a function");
            return { filtered: 0, total: 0, visible: 0, shownTotal: 0, shownVisible: 0 };
        }
        const stats = { filtered: 0, total: 0, visible: 0, shownTotal: 0, shownVisible: 0 };
        const layerIds = _resolveGeometryFilteredIds(state, options);
        layerIds.forEach((layerId) => {
            const layerData = state.layers.get(layerId);
            if (!layerData) return;
            _applyFeatureVisibilityForLayer(layerData, filterFn, layerId, stats);
        });
        Log.debug(
            `[GeoLeaf.GeoJSON] filterFeatures: ${stats.visible}/${stats.total} visible features`
        );
        dispatchGeoLeafEvent("geoleaf:filter:apply", {
            layerIds: layerIds.map(String),
            // Detail of a CustomEvent read by third-party handlers, which may probe
            // the key's presence — conditional insertion rather than an explicit
            // `undefined`.
            ...(options.geometryType !== undefined && { geometryType: options.geometryType }),
            activeCount: stats.filtered,
        });
        return stats;
    },

    /**
     * Resets the feature filter (shows all).
     *
     * @param {Object} [options] - Same options as filterFeatures
     */
    clearFeatureFilter(options: { layerIds?: string | string[]; geometryType?: string } = {}) {
        const result = this.filterFeatures(() => true, options);
        const layerIds = Array.isArray(options.layerIds)
            ? options.layerIds.map(String)
            : [...getState().layers.keys()].map(String);
        dispatchGeoLeafEvent("geoleaf:filter:reset", { layerIds });
        return result;
    },

    /**
     * Returns all loaded features.
     * Reads directly from state.layers (no separate feature cache).
     * @param {Object} [options]
     * @returns {Array<Object>} features GeoJSON enrichies de { _layerId }
     */
    getFeatures(options: { geometryTypes?: string[]; layerIds?: string[] } = {}) {
        return _getFeatures(options);
    },

    // ──────────────────────────────────────────
    //   EXPOSED INTERNAL METHODS
    // ──────────────────────────────────────────

    _updateLayerVisibilityByZoom(): void {
        const LayerManager = getLayerManager();
        if (LayerManager) LayerManager.updateLayerVisibilityByZoom();
    },

    _registerWithLayerManager(): void {
        const LayerManager = getLayerManager();
        if (LayerManager) LayerManager.registerWithLayerManager();
    },

    _detectLayerType(layer: unknown): string {
        const LayerManager = getLayerManager();
        return LayerManager ? LayerManager.detectLayerType(layer) : "mixed";
    },
};

const GeoJSONCore = GeoJSONModule;

export { GeoJSONCore };
