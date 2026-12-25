/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf GeoJSON Loader - Single Layer
 * Complete loading pipeline for a single layer
 * Web Worker fetch+parse + chunked addData via requestIdleCallback.
 * Vector tiles: early-exit to the VectorTiles module when configured.
 */

import { GeoJSONShared } from "../shared.js";
import { getLog } from "../../../utils/general/di-accessors.js";
import { StorageContract } from "../../shared/index.js";
import { isOfflineEngineExpected } from "../../api/offline-engine-expected.js";
import { CapabilityRegistry } from "../../api/capability-registry.js";
import { fetchOgcApiFeatures, setupAutoRefresh } from "./ogc-api-loader.js";
import { isLoadPerfEnabled, loadPerfClock, logLoadPerfDetail } from "./load-perf-clock.js";
import type {
    DefLike,
    GeoJSONLoaderLog,
    GeoJSONState,
    LoaderDependencies,
    WorkerManagerLike,
    DataConverterLike,
    MapAdapterLike,
    OgcApiConfig,
    LayerDataConfig,
    ClusterResolversLike,
} from "./loader-types.js";
import type { GeoJSONNativeMap } from "../core-types.js";
import { applyDataMapping } from "./data-mapping.js";
import { withSymbolIds } from "./symbol-injector.js";
import { buildSingleLayerAdapterOptions } from "./adapter-options.js";
import { bindFeatureInteractionEvents, resolveLineHitTolerance } from "../feature-interaction.js";
import { notifyPrimitive } from "../../../utils/notify/notify.primitive.js";
import { getLabel } from "../../../utils/i18n/i18n.js";
import { fetchWithDeclaredHeaders } from "./declared-headers-fetch.js";
import { asObject } from "../../../utils/general/type-guards.js";
import { announcePartial, announceTruncation } from "./truncation-notice.js";
import { judgeLoadedLayer } from "../field-verdict-schedule.js";
import { enrichLayerData, warnJoinNotApplied } from "./layer-enrichment.js";
import { joinPendingLoad } from "./pending-loads.js";
import { dispatchPluginLayer } from "./plugin-layer-dispatch.js";
import { applyLoadedStyleClasses } from "./style-classes.js";
import {
    isStyleEditable,
    whenStyleReady,
    type StyleReadyMap,
} from "../../../utils/general/style-ready.js";
import { normalizeProfilesBasePath } from "../../../utils/general/profiles-base-path.js";
import { readJsonWithin } from "../response-ceiling.js";
import { errorMessage } from "../../../utils/errors/error-message.js";

const getState = () => GeoJSONShared.state;

// ─── Phase 10-F service locator ───────────────────────────────────────────────

let _deps: LoaderDependencies | null = null;

/**
 * Injects loader dependencies (Phase 10-F — service locator pattern).
 * Called once at boot by globals.geojson.ts after GeoLeaf modules are registered.
 */
export function setupSingleLayerDeps(deps: LoaderDependencies): void {
    _deps = deps;
}

const getVectorTiles = () => _deps?.getVectorTiles();
const getCluster = () => _deps?.getCluster();

/**
 * Does the layer declare it wants to be served from the offline store?
 *
 * ⚠️ **DECLARED, never guessed.** Reading the store as soon as it carries entities —
 * the option set aside at arbitration — would make the source of truth depend on a
 * POPULATION ACCIDENT: a partially pulled layer would serve partial data silently,
 * and the optimistic write would have no way to know its capture will be re-read.
 *
 * ⚠️ And this flag **says nothing about editability** — the contract's standing
 * invariant. It opens a local READ; what decides an outbox is ONLINE editability, and
 * nothing else. Deriving one from the other would make "download" a way to write
 * where the `edition` block forbids it.
 */
function _readsOffline(def: DefLike): boolean {
    const off = (def as { offline?: { enabled?: unknown } }).offline;
    return !!off && typeof off === "object" && off.enabled === true;
}

/**
 * Reads the layer from the per-entity store, or returns `null` to let the network do it.
 *
 * Goes through `StorageContract.DB` and **never** through a `capabilities/` import:
 * the kernel imports none, and that boundary is the seam's reason to exist. The
 * facade is narrowed here, locally, as `poi-restore` already does.
 */
/**
 * Delay after which we give up waiting for the offline engine and take the network.
 *
 * 🛑 THIS NUMBER EXISTS BECAUSE `whenReady()` MAY NEVER RESOLVE. Its own TSDoc says
 * so: "While `modules.offline` is disabled the engine never loads and this never
 * resolves". Waiting unbounded would mean a layer declared `offline` on a variant
 * WITHOUT the engine would **never** load — a portable profile would render an empty
 * map depending on the serving variant.
 *
 * 3 s: the engine is a deferred chunk, measured at **157 ms** on a warm reload and
 * **905 ms** at first boot on this machine. The bound thus leaves three times the
 * slowest measurement. It is paid only when the engine is EXPECTED
 * (`isOfflineEngineExpected`): until 3.20.5 it was also paid on every variant where the
 * engine could not come — 3 s for each such layer, and, the batches being sequential,
 * for every layer after it.
 */
const OFFLINE_ENGINE_WAIT_MS = 3000;

/**
 * Waits for the storage engine to be wired, without risking waiting for nothing.
 *
 * 🛑 WITHOUT THIS WAIT, THE LOCAL-READ BRANCH NEVER FIRED — and it is the defect
 * that cost the longest diagnosis. `globals.storage.ts` announces it: "the engine
 * (DB/CacheManager/Cache) is injected LATER via `Storage.wireModules(...)`". The
 * engine is a **deferred** chunk, GeoJSON layers load at boot (first batch at
 * ~85 ms): `StorageContract.DB` was therefore `null` at the precise instant the read
 * consulted it, and the network fallback ran **silently**. Everything was right —
 * the key in the `def`, the code in the served chunk, the read itself — except the
 * order.
 *
 * @returns `true` when the engine is usable, `false` when the network must be taken.
 */
async function _awaitOfflineEngine(layerId: string): Promise<boolean> {
    if (StorageContract.DB) return true;

    // The engine cannot come — `offline` or `pwa` not embarked, or switched off: the network
    // serves at once, and the real cause is said instead of a timeout.
    if (!isOfflineEngineExpected()) {
        getLog()?.warn?.(
            `[GeoLeaf.GeoJSON] Layer "${layerId}" declares an offline read but the offline ` +
                `engine is not available (\`offline\` and \`pwa\` must be embarked and enabled) — ` +
                `loading from network.`
        );
        return false;
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    const timedOut = new Promise<false>((resolve) => {
        timer = setTimeout(() => resolve(false), OFFLINE_ENGINE_WAIT_MS);
    });
    const ready = StorageContract.whenReady().then(() => true as const);

    const won = await Promise.race([ready, timedOut]);
    if (timer) clearTimeout(timer);

    if (!won) {
        // ⚠️ The fallback SAYS SO. A mute fallback is what made this defect so long
        // to find: the layer displayed, filled by the network, and nothing
        // distinguished "the store was empty" from "the engine was not there".
        getLog()?.warn?.(
            `[GeoLeaf.GeoJSON] Layer "${layerId}" declares an offline read but the storage ` +
                `engine did not wire within ${OFFLINE_ENGINE_WAIT_MS} ms — loading from network.`
        );
        return false;
    }
    return !!StorageContract.DB;
}

async function _readFromOfflineStore(layerId: string): Promise<unknown | null> {
    try {
        if (!(await _awaitOfflineEngine(layerId))) return null;
        // `StorageContract.DB` is a getter: it returns `null` until `wireModules()`
        // has happened, hence the wait above.
        const db: {
            getLayerFeatureCollection?: (id: string) => Promise<unknown | null>;
        } | null = StorageContract.DB;
        if (!db?.getLayerFeatureCollection) return null;
        return (await db.getLayerFeatureCollection(layerId)) ?? null;
    } catch (err) {
        // A failing local read must not prevent the layer from loading: we fall
        // back to the network. But we SAY it — a mute fallback would make "the store
        // is empty" indistinguishable from "the store is broken".
        getLog()?.warn?.(
            `[GeoLeaf.GeoJSON] Offline read failed for ${layerId}, falling back to network:`,
            err
        );
        return null;
    }
}

function _getDataPromise(
    fromCache: boolean,
    useWorker: boolean,
    def: DefLike,
    WorkerMgr: WorkerManagerLike | undefined,
    layerId: string
): Promise<unknown> {
    if (fromCache) return Promise.resolve(def._cachedData);

    // 🛑 THE LOCAL READ PRECEDES THE NETWORK, and that is its whole subject.
    //
    // Placed AFTER the fetch as a fallback (the "network first, store second"
    // option), it would not have answered the brief: online we would refetch, the
    // store would never be the source of truth, and the optimistic write would be
    // overwritten at the next load. A field capture that vanishes on reload is
    // exactly the defect this exists to close.
    //
    // ⚠️ The network fallback is for a layer NO PULL EVER REACHED — the store answers `null`
    // for that one alone. A layer a complete pull left empty answers an EMPTY collection, and
    // it is displayed empty: falling back there would show `data.*`, a static file possibly
    // months old, as the user's own entities (see `getLayerFeatureCollection`).
    if (_readsOffline(def)) {
        return _readFromOfflineStore(layerId).then((local) => {
            if (local) return local;
            return _fetchLayerData(useWorker, def, WorkerMgr, layerId);
        });
    }

    return _fetchLayerData(useWorker, def, WorkerMgr, layerId);
}

function _fetchLayerData(
    useWorker: boolean,
    def: DefLike,
    WorkerMgr: WorkerManagerLike | undefined,
    layerId: string
): Promise<unknown> {
    const dataCfg = def.data as LayerDataConfig | undefined;
    // Custom per-layer request headers (e.g. content negotiation for a GeoJSON endpoint
    // that serves several representations). The worker fetch path does not forward these headers, so when
    // they are set we fall back to a direct main-thread fetch. The Connector plugin's
    // global fetch patch still adds Authorization on top for the configured baseUrl.
    const headers = dataCfg?.headers;
    // A layer declaring `data.mapping` fetches a FOREIGN payload (e.g. the
    // GBIF Occurrence API `{ results: [...] }`), not GeoJSON. The worker's job is to chunk a
    // FeatureCollection: `_normalizeFeatures` keeps only `.features` / a top-level array and
    // DISCARDS everything else, so the envelope `applyDataMapping` needs is destroyed before
    // it ever reaches the main thread — the worker resolves `{FeatureCollection, features:[]}`
    // and the mapping then logs "no items array found at itemsPath" and renders 0 feature.
    // That made the whole per-source mapping pipeline dead in the browser (it only ever
    // worked in unit tests, which call the loader without a worker). Non-GeoJSON sources
    // therefore take the main-thread fetch, which hands the raw response over untouched.
    const usesMapping = typeof dataCfg?.mapping === "string" && dataCfg.mapping.length > 0;
    if (useWorker && WorkerMgr && !headers && !usesMapping)
        return WorkerMgr.fetchGeoJSON(def.url!, layerId);
    // Declared headers never follow a redirection (`declared-headers-fetch.ts`).
    return fetchWithDeclaredHeaders(def.url!, headers).then((response) => {
        if (!response.ok) throw new Error("HTTP " + response.status + " for " + def.url);
        // Under the byte ceiling of a remote answer, like the worker path this one replaces.
        return readJsonWithin(response, def.url!);
    });
}

function _convertRawData(
    rawData: unknown,
    DataConverter: DataConverterLike | undefined
): { type?: string; features?: unknown[] } {
    return DataConverter
        ? DataConverter.autoConvert(rawData)
        : (rawData as { type?: string; features?: unknown[] });
}

/** Resolves the active mapping config and applies any declared per-source `data.mapping`. */
function _mapRawData(
    rawData: unknown,
    def: DefLike,
    layerId: string,
    Log: GeoJSONLoaderLog
): unknown {
    const mappingConfig = _deps?.getConfig()?.getActiveProfileMapping?.() ?? null;
    return applyDataMapping(
        rawData,
        def.data as LayerDataConfig | undefined,
        layerId,
        Log,
        mappingConfig
    );
}

/**
 * Prepares raw layer data: the per-source mapping, then the conversion to GeoJSON — the two
 * steps of a first load, in its order. The icons are named later, on what the engine receives
 * (`engine-collection.ts`).
 *
 * Shared with {@link rereadOfflineLayer} and with the OGC automatic refresh on purpose: a
 * collection re-read from the store, or fetched again when the map moves, must reach the source
 * in the shape the first load gave it.
 */
function _prepareLayerData(
    rawData: unknown,
    def: DefLike,
    layerId: string,
    Log: GeoJSONLoaderLog
): { type?: string; features?: unknown[] } {
    // Normalize raw external-source data via mapping.json when the layer declares
    // `data.mapping` (per-source block id); otherwise passes the data through unchanged.
    const mappedData = _mapRawData(rawData, def, layerId, Log);
    return _convertRawData(mappedData, _deps?.getDataConverter());
}

/**
 * Maps and converts the raw data of a declared layer, as its first display would — without the
 * symbol ids, which belong to a layer drawn on the map.
 *
 * @param rawData - The answer of the layer's source, or its inline payload.
 * @param data - The layer's `data` block, read for `data.mapping`.
 * @param layerId - The layer's id, for the log.
 * @returns The GeoJSON collection.
 * @internal
 */
export function prepareDeclaredData(
    rawData: unknown,
    data: unknown,
    layerId: string
): { type?: string; features?: unknown[] } {
    const Log = getLog();
    const mappingConfig = _deps?.getConfig()?.getActiveProfileMapping?.() ?? null;
    const mapping = asObject(data)?.["mapping"];
    const mapped = applyDataMapping(
        rawData,
        typeof mapping === "string" ? { mapping } : undefined,
        layerId,
        Log,
        mappingConfig
    );
    return _convertRawData(mapped, _deps?.getDataConverter());
}

function _notifyStyleFail(layerLabel: string): void {
    // S7: emit via the kernel notify primitive (anchor B2, always present). The
    // former `_deps.getNotifications()` read `GeoLeaf.Notifications`, which was
    // never mounted → this warning was dead. The primitive buffers + console-falls
    // back, and the toast-renderer capability renders it when present.
    // Translated: the message was hard-coded in English in a French interface.
    notifyPrimitive.notify(getLabel("toast.layer.style_missing", layerLabel), "warning");
}

function _applyPreloadedStyle(def: DefLike, psd: Record<string, unknown>): void {
    const resolvedDefault = psd.defaultStyle || psd.style;
    if (resolvedDefault) def.style = Object.assign({}, def.style || {}, resolvedDefault);
    if (Array.isArray(psd.styleRules) && (psd.styleRules as unknown[]).length)
        def.styleRules = psd.styleRules as unknown[];
}

async function _preloadStyle(
    def: DefLike,
    layerId: string,
    layerLabel: string,
    Log: GeoJSONLoaderLog
): Promise<Record<string, unknown> | null> {
    if (!(def.styles && def.styles.default)) return null;
    try {
        const psd = await _deps?.getLayerConfig()?.loadDefaultStyle(layerId, def);
        if (psd) {
            _applyPreloadedStyle(def, psd);
            Log.debug("[GeoLeaf.GeoJSON] Style preloaded for:", layerId);
        }
        return psd as Record<string, unknown> | null;
    } catch (err) {
        Log.warn("[GeoLeaf.GeoJSON] Failed to preload style for:", layerId, errorMessage(err));
        _notifyStyleFail(layerLabel);
        return null;
    }
}

const Loader: {
    _loadSingleLayer: (
        layerId: string,
        layerLabel: string,
        def: DefLike,
        baseOptions: Record<string, unknown>
    ) => Promise<{ id: string; label: string; featureCount: number }>;
} = {} as {
    _loadSingleLayer: (
        layerId: string,
        layerLabel: string,
        def: DefLike,
        baseOptions: Record<string, unknown>
    ) => Promise<{ id: string; label: string; featureCount: number }>;
};

/** Emits feature interaction events (click/hover) for the attribute-rendering capability. */
function _bindSingleLayerInteractions(
    layerId: string,
    def: DefLike,
    nativeMap: GeoJSONNativeMap,
    subLayerIds: string[]
): void {
    bindFeatureInteractionEvents(layerId, def, nativeMap, subLayerIds);
}

/** Resolves the profile-relative base path and inferred geometry type for a layer. */
function _resolveSingleLayerMeta(
    def: DefLike,
    geojsonData: { type?: string; features?: unknown[] }
): { layerBasePath: string; inferredGeometry: string } {
    const Config = _deps?.getConfig();
    const dataCfg = Config?.get ? Config.get("data") : null;
    const profilesBasePath = normalizeProfilesBasePath(
        (dataCfg as { profilesBasePath?: unknown })?.profilesBasePath,
        "profiles"
    );
    const layerBasePath = `${profilesBasePath}/${def._profileId}/${def._layerDirectory}`;
    const inferredGeometry =
        _deps?.getLayerConfig()?.inferGeometryType?.(def, geojsonData) || "mixed";
    return { layerBasePath, inferredGeometry };
}

/** Assembles the shared-state layer-data record for a freshly loaded MapLibre layer. */
function _buildSingleLayerData(args: {
    layerId: string;
    layerLabel: string;
    def: DefLike;
    clusterResult: { shouldCluster: boolean };
    features: unknown[];
    layerBasePath: string;
    inferredGeometry: string;
    preloadedStyleData: Record<string, unknown> | null;
    subLayerIds: string[];
}): Record<string, unknown> {
    const {
        layerId,
        layerLabel,
        def,
        clusterResult,
        features,
        layerBasePath,
        inferredGeometry,
        preloadedStyleData,
        subLayerIds,
    } = args;
    return {
        id: layerId,
        label: layerLabel,
        layer: null, // No layer object (MapLibre)
        visible: true,
        config: def,
        clusterGroup: clusterResult.shouldCluster ? layerId : null,
        legendsConfig: def.legends,
        basePath: layerBasePath,
        features,
        geometryType: def.geometryType || inferredGeometry,
        currentStyle: preloadedStyleData,
        _maplibreLayerId: layerId,
        _maplibreSubLayerIds: subLayerIds,
        _visibility: {
            current: true,
            logicalState: true,
            source: "system",
            userOverride: false,
            themeOverride: false,
            themeDesired: null,
            zoomConstrained: false,
        },
    };
}

/** Initialises labels for the layer when a style was preloaded or labels are enabled. */
function _maybeInitSingleLayerLabels(
    layerId: string,
    def: DefLike,
    preloadedStyleData: Record<string, unknown> | null
): void {
    const Labels = _deps?.getLabels();
    if (Labels && typeof Labels.initializeLayerLabels === "function") {
        if (preloadedStyleData || (def.labels && def.labels.enabled)) {
            Labels.initializeLayerLabels(layerId);
        }
    }
}

/**
 * Resolves the active map adapter (shared state or core fallback), throwing when
 * unavailable. Extracted to keep `_doLoadSingleLayerMapLibre` ≤ 20 complexity.
 */
/**
 * Point count above which rendering unclustered starts to strain the WebGL layer budget.
 * Matches the threshold the POI-era warning used, before it was purged with that module.
 */
const UNCLUSTERED_POINTS_WARN_THRESHOLD = 1000;

/**
 * Warns when a layer renders many points WITHOUT clustering — the case where a heavy
 * profile degrades the browser silently.
 *
 * Rebuilt from scratch on the GeoJSON pipeline: the original warning lived in the POI
 * monolith (`poi/core.ts`, dissolved in S9) and went with it, and nothing replaced it.
 * It was nearly mute anyway — it required `clustering === false`, a STRICT equality,
 * while the default is `undefined`: it only ever fired for profiles that explicitly
 * turned clustering off. This one keys off the resolved strategy, so it speaks whenever
 * points actually render unclustered, whatever the reason.
 *
 * Warning only: forcing clustering here would change the rendering without the
 * integrator asking for it.
 */
/**
 * What to tell the integrator, by the actual cause. « Enable clustering for this layer » is
 * the right advice only when the cluster capability can act: absent from the bundle, or
 * switched off, the keys it names change nothing — and the profile measured in the recipe
 * already carried both of them.
 */
function _unclusteredAdvice(): string {
    if (CapabilityRegistry.getSchema("cluster") === null) {
        return (
            `The cluster capability is not in this bundle: no clustering key can apply. ` +
            `Embark it in the bundle's manifest to cluster these points.`
        );
    }
    const config = (
        globalThis as { GeoLeaf?: { Config?: { get(key: string, d?: unknown): unknown } } }
    ).GeoLeaf?.Config;
    if (config && !CapabilityRegistry.isEnabled("cluster", config)) {
        return `Clustering is switched off for the whole map (\`modules.cluster.enabled: false\`).`;
    }
    return (
        `Enable clustering for this layer (\`clustering: { enabled: true }\` in its config) ` +
        `or globally (\`modules.cluster.clustering: true\`).`
    );
}

function _warnOnUnclusteredPointVolume(
    features: unknown[],
    clusterResult: { shouldCluster: boolean },
    layerId: string,
    layerLabel: string,
    Log: GeoJSONLoaderLog
): void {
    if (clusterResult.shouldCluster) return;
    if (features.length <= UNCLUSTERED_POINTS_WARN_THRESHOLD) return;

    // Clustering only ever applies to points: a heavy polygon layer is not this warning's
    // business. Same probe as `getClusteringStrategy`, so the two agree on what a point is.
    const hasPoints = features.some(
        (f) => (f as { geometry?: { type?: string } })?.geometry?.type?.includes("Point") ?? false
    );
    if (!hasPoints) return;

    Log.warn(
        `[GeoLeaf.GeoJSON] ${layerLabel || layerId}: ${features.length} points rendered ` +
            `unclustered (threshold ${UNCLUSTERED_POINTS_WARN_THRESHOLD}). This strains the ` +
            `WebGL layer budget and can degrade the browser. ${_unclusteredAdvice()}`
    );
}

/** Name of the error raised when the map is gone while a layer loads — see the profile loader. */
export const MAP_UNAVAILABLE_ERROR = "MapUnavailableError";

function _resolveSingleLayerAdapter(state: GeoJSONState): MapAdapterLike {
    const adapter = (state.adapter || _deps?.getCore()?.getMap?.()) as MapAdapterLike;
    if (!adapter) {
        // Named: the profile loader tells « the map is gone » (a destroy during the boot, the
        // loads still in flight) from a real failure by this name, and keeps the former quiet.
        const err = new Error("[GeoLeaf.GeoJSON] MapLibre adapter not available");
        err.name = MAP_UNAVAILABLE_ERROR;
        throw err;
    }
    return adapter;
}

/**
 * Latitude the style's scale bounds are converted at — the map's current centre.
 *
 * A scale denominator maps to a zoom level THROUGH the latitude, so the bounds have to be
 * anchored somewhere. The centre at load time is the closest thing to "where the user is
 * looking"; `ZoomRangeSync` re-pushes the range when the map travels far enough in
 * latitude for the conversion to drift.
 *
 * Returns `undefined` when no map is available (headless/tests) — the caller then simply
 * posts no zoom bounds rather than guessing a latitude.
 */
function _resolveReferenceLat(state: GeoJSONState): number | undefined {
    const map = state.map as GeoJSONNativeMap | undefined;
    const center = map?.getCenter?.();
    return typeof center?.lat === "number" ? center.lat : undefined;
}

/**
 * Creates the layer through the adapter, once the map's style allows it.
 *
 * The engine refuses `addSource` while the style itself is still loading — by throwing — and
 * the profile loader swallows that refusal: the layer would simply not exist, and `ready` would
 * resolve anyway. A first boot rarely meets it, because the layer's requests (data file, default
 * style) give the style time to load; a remount, with everything cached, or data written inline,
 * reaches the engine first.
 *
 * ⚠️ TRIED FIRST, waited only on a refusal. `isStyleLoaded()` is false not only while the style
 * loads but whenever ANY source, tile or image is in flight — a condition `addSource` does not
 * set. Waiting on it before every creation would queue each layer behind the previous layer's
 * source and the basemap's tiles. So the creation runs at once, and only when it throws on a
 * style that is not loaded does it wait for {@link whenStyleReady} and try once more; any other
 * error, or a second refusal, is the caller's. The adapter has no side effect before
 * `addSource`, so the second attempt starts clean.
 */
async function _addWhenStyleAllows(
    adapter: MapAdapterLike,
    nativeMap: unknown,
    layerId: string,
    data: unknown,
    options: Record<string, unknown>
): Promise<void> {
    try {
        adapter.addGeoJSONLayer(layerId, data, options);
        return;
    } catch (err) {
        const styleMap = nativeMap as StyleReadyMap | null | undefined;
        if (typeof styleMap?.isStyleLoaded !== "function" || isStyleEditable(styleMap)) throw err;
        await whenStyleReady(styleMap);
    }
    adapter.addGeoJSONLayer(layerId, data, options);
}

/** What the engine receives of a layer's data: on a layer that draws icons, each point names its own. */
const _drawnCollection = <T>(def: DefLike | undefined, layerId: string, data: T): T =>
    withSymbolIds(data, def?.showIconsOnMap ? layerId : "", _deps?.getTaxonomyResolvePoiIcon?.());

/**
 * The clustering strategy of a layer, from the cluster capability — resolved through the
 * service locator. An absent capability behaves exactly like a present-but-disabled
 * `modules.cluster.enabled: false` config: no clustering.
 */
function _clusteringOf(
    def: DefLike,
    geojsonData: ReturnType<typeof _prepareLayerData>
): {
    cluster: ClusterResolversLike | undefined;
    clusterResult: ReturnType<ClusterResolversLike["getClusteringStrategy"]>;
} {
    const cluster: ClusterResolversLike | undefined = getCluster();
    const clusterResult = cluster
        ? cluster.getClusteringStrategy(def, geojsonData)
        : { shouldCluster: false };
    return { cluster, clusterResult };
}

/** The band under each line that a click still lands on — layer, else profile, else 6 px. */
const _lineHitToleranceOf = (def: DefLike): number =>
    resolveLineHitTolerance(def, _deps?.getConfig()?.get("ui.lineHitTolerance"));

/**
 * The ids of a layer's sub-layers. A COPY: the registry's own array grows in place when a write
 * completes the layer's sub-layers, and the kernel tells that it did by comparing its list to
 * the registry's.
 */
const _subLayerIdsOf = (adapter: MapAdapterLike, layerId: string): string[] => [
    ...(adapter.getLayerRegistry?.()?.getSubLayerIds(layerId) ?? []),
];

async function _doLoadSingleLayerMapLibre(
    rawData: unknown,
    fromCache: boolean,
    def: DefLike,
    layerId: string,
    layerLabel: string,
    state: GeoJSONState,
    Log: GeoJSONLoaderLog,
    stylePromise?: Promise<Record<string, unknown> | null>
): Promise<{ id: string; label: string; featureCount: number }> {
    if (fromCache) delete def._cachedData;
    // R-perf S1 (refinement) — break `post` into CPU (convert) vs network (style
    // fetch) vs addSource, to tell apart main-thread work from awaited I/O.
    const clock = loadPerfClock();
    const _tConvert = clock.mark();
    const geojsonData = _prepareLayerData(rawData, def, layerId, Log);
    await enrichLayerData(geojsonData, def, layerId, "load");

    const features = Array.isArray(geojsonData.features) ? geojsonData.features : [];
    const _convertMs = clock.since(_tConvert);
    Log.debug("[GeoLeaf.GeoJSON] MapLibre layer data converted", {
        layerId,
        features: features.length,
    });

    // Style — normally already in flight since before the data was requested, so this
    // await is what is LEFT of a fetch that overlapped the data, not the fetch itself.
    // `stylePromise` is absent only for callers that resolve their data before reaching here.
    const _tStyle = clock.mark();
    const preloadedStyleData = await applyLoadedStyleClasses(
        def,
        (await (stylePromise ?? _preloadStyle(def, layerId, layerLabel, Log))) ?? null,
        features,
        layerId
    );
    const _styleMs = clock.since(_tStyle);

    // Resolve adapter and add source+layers via IMapAdapter
    const adapter = _resolveSingleLayerAdapter(state);

    // Resolve clustering strategy from profile/layer config.
    const { cluster, clusterResult } = _clusteringOf(def, geojsonData);
    _warnOnUnclusteredPointVolume(features, clusterResult, layerId, layerLabel, Log);
    const adapterOptions = buildSingleLayerAdapterOptions(
        def,
        preloadedStyleData,
        clusterResult,
        layerId,
        Log,
        cluster?.applyGeoJSONClusterOptions,
        _resolveReferenceLat(state)
    );
    adapterOptions.lineHitTolerance = _lineHitToleranceOf(def);

    // Resolved once: the creation below may need it, and the interactions bound after it do.
    const nativeMap = adapter.getNativeMap() as GeoJSONNativeMap;

    const _tAdd = clock.mark();
    const drawn = _drawnCollection(def, layerId, geojsonData);
    await _addWhenStyleAllows(adapter, nativeMap, layerId, drawn, adapterOptions);
    logLoadPerfDetail(
        Log,
        `${layerId}: convert=${_convertMs.toFixed(1)}ms styleWait=${_styleMs.toFixed(1)}ms`,
        {
            clock,
            addStart: _tAdd,
            features: features.length,
        }
    );

    // Bind popups & tooltips via event-driven MapLibre pattern
    const subLayerIds = _subLayerIdsOf(adapter, layerId);

    _bindSingleLayerInteractions(layerId, def, nativeMap, subLayerIds);

    // Build and register layer data in shared state
    const { layerBasePath, inferredGeometry } = _resolveSingleLayerMeta(def, geojsonData);
    const layerData = _buildSingleLayerData({
        layerId,
        layerLabel,
        def,
        clusterResult,
        features,
        layerBasePath,
        inferredGeometry,
        preloadedStyleData,
        subLayerIds,
    });

    state.layers.set(layerId, layerData);

    // Trigger visibility recalculation
    _deps?.getLayerManager()?.updateLayerVisibilityByZoom();

    // Labels
    _maybeInitSingleLayerLabels(layerId, def, preloadedStyleData);

    // Declared fields ↔ data: a name the profile declares and no feature carries is said, once,
    // a moment after the load.
    judgeLoadedLayer(layerId, preloadedStyleData);

    Log.debug(
        "[GeoLeaf.GeoJSON] MapLibre layer loaded:",
        layerId,
        "(" + features.length + " features)"
    );
    return { id: layerId, label: layerLabel, featureCount: features.length };
}

// ─── Entry point ─────────────────────────────────────────────────────────────

// ─── OGC API Features early-exit ────────────────────────────────────────────

/**
 * Applies an OGC autoRefresh result to the live layer source via the adapter.
 *
 * The adapter exposes `updateLayerData` (see `map-adapter.contract.ts`); the
 * former name `updateGeoJSONSource` never existed on the adapter, so the
 * optional call silently no-op'd and every autoRefresh result was discarded —
 * the OGC layer never updated on `moveend`. Resolving the correct method here
 * (covered by a unit test) prevents that regression.
 *
 * 🛑 AND THE STORE IS RECORDED, which it was not. This function fed the source a
 * collection straight off the network that `state.layers` never saw. Benign while
 * every mutation re-pushed the whole store collection — the next `setData` made the
 * two agree again, the store winning and this refresh being silently lost. It stops
 * being benign the moment a mutation is expressed as a diff: the source then keeps
 * the refreshed features, the store keeps the pre-refresh ones, and nothing ever
 * re-converges them. The readers that would diverge are named in
 * `GeoJSONShared.setLayerCollection`.
 *
 * ⚠️ Not routed through `GeoJSONCore.updateLayerData` — that would import the core
 * into a loader it is imported BY. The shared state's writer is the seam both sides
 * can reach without a cycle.
 *
 * @param state - The loader's state.
 * @param layer - The layer refreshed, and its definition: without it, its points reach the engine
 *   without icons.
 * @param fc - Its new collection, prepared.
 */
export function applyOgcRefreshedData(
    state: GeoJSONState,
    { id: layerId, def }: { id: string; def?: DefLike },
    fc: unknown
): void {
    const adapter = (state.adapter || _deps?.getCore()?.getMap?.()) as {
        updateLayerData?: (id: string, data: unknown) => void;
    } | null;
    adapter?.updateLayerData?.(layerId, _drawnCollection(def, layerId, fc));
    GeoJSONShared.setLayerCollection(layerId, fc);
}

/** The property the pending-sync badge is baked on (`contracts/layer-data.contract.ts`). */
const SYNC_STATUS_PROPERTY = "_syncStatus";

/** A feature, reduced to what naming it and reading its badge take. */
type BadgedFeature = { id?: unknown; properties?: Record<string, unknown> | null };

/** The key the layer store itself upserts by: the feature's `id`, else `properties.id`. */
function _featureKey(feature: BadgedFeature): string | null {
    const raw = feature.id ?? feature.properties?.["id"];
    return raw == null ? null : String(raw);
}

/**
 * Carries the pending-sync badge from the features a layer holds over to those just re-read.
 *
 * The badge is baked on the LAYER's copy of an entity, by whoever knows the write queue; the
 * store keeps none. A collection read back from it would therefore say, of every entity still
 * owed to the server, that it is not — until the next page load put the badge back. Carried by
 * identity: an entity the store no longer returns takes its badge with it.
 */
function _carrySyncBadges(
    held: readonly unknown[] | undefined,
    reread: { features?: unknown[] }
): void {
    if (!held?.length || !Array.isArray(reread.features)) return;
    const owed = new Map<string, unknown>();
    for (const feature of held as readonly BadgedFeature[]) {
        const status = feature?.properties?.[SYNC_STATUS_PROPERTY];
        const key = status == null ? null : _featureKey(feature);
        if (key !== null) owed.set(key, status);
    }
    if (owed.size === 0) return;
    for (const feature of reread.features as BadgedFeature[]) {
        const key = feature ? _featureKey(feature) : null;
        if (key === null || !owed.has(key)) continue;
        feature.properties = { ...feature.properties, [SYNC_STATUS_PROPERTY]: owed.get(key) };
    }
}

/**
 * Gives a DISPLAYED layer what its offline store holds now.
 *
 * 🛑 A LAYER DECLARING `offline.enabled` READ ITS STORE ONCE, WHEN IT LOADED. A pull rewrote
 * the store afterwards and nothing told the layer: an entity the server had deleted left the
 * device and stayed drawn, an edited one kept its old drawing, until the next page load. The
 * pull calls this when it ends.
 *
 * The collection goes the way a first load takes ({@link _prepareLayerData}), then through
 * {@link applyOgcRefreshedData}: the source AND the layer state, announced once
 * (`geoleaf:layer:updated`) — an open table and an active filter follow. The pending-sync
 * badge of an entity the layer still holds is kept ({@link _carrySyncBadges}).
 *
 * Nothing is written, and `false` is returned, for a layer that is not loaded — it will read
 * the store when it loads —, for one that does not declare the local read, and when the store
 * answers nothing: no pull ever concluded, what is drawn came from the network, and it stays.
 * An EMPTY collection is an answer — a complete pull that returned nothing — and empties the
 * layer.
 *
 * @param layerId - The layer a pull has just written.
 * @returns Whether the layer was given the store's collection.
 * @example
 * const geojson = await import("../index.js");
 * if (await geojson.rereadOfflineLayer("sites")) console.info("la couche suit son magasin");
 */
export async function rereadOfflineLayer(layerId: string): Promise<boolean> {
    const entry = GeoJSONShared.getLayerById(layerId);
    if (!entry || !_readsOffline(entry.config)) return false;
    const local = await _readFromOfflineStore(layerId);
    if (!local) return false;
    // The read is asynchronous: the layer may have left the map, or been loaded again, since.
    if (GeoJSONShared.getLayerById(layerId) !== entry) return false;
    const prepared = _prepareLayerData(local, entry.config, layerId, getLog());
    await enrichLayerData(prepared, entry.config, layerId, "reread");
    if (GeoJSONShared.getLayerById(layerId) !== entry) return false;
    _carrySyncBadges(entry.features, prepared);
    applyOgcRefreshedData(getState(), { id: layerId, def: entry.config }, prepared);
    return true;
}

async function _loadFromOgcApi(
    layerId: string,
    layerLabel: string,
    def: DefLike,
    ogcConfig: OgcApiConfig,
    state: GeoJSONState,
    Log: GeoJSONLoaderLog
): Promise<{ id: string; label: string; featureCount: number }> {
    // 🛑 THE LOCAL READ GOES FIRST, HERE TOO.
    //
    // This branch is an early-exit of `_loadSingleLayer`: it hands back BEFORE
    // `_getDataPromise`, where the local read lives. A layer declaring both
    // `data.ogcApi` and `offline.enabled` therefore saw its store SHORT-CIRCUITED
    // silently — it refetched the network believing itself offline. No layer in the
    // repo carried both when this was written; the pull is what makes the
    // combination possible, so it closes it rather than leaving it to be
    // discovered.
    // Same overlap as the main path. This branch is the SECOND caller of
    // `_doLoadSingleLayerMapLibre`, and treating only the first would have left OGC layers
    // fetching their style strictly after their features, for no reason anyone would find later.
    const stylePromise = _preloadStyle(def, layerId, layerLabel, Log);

    const controller = new AbortController();
    const local = _readsOffline(def) ? await _readFromOfflineStore(layerId) : null;
    const featureCollection: unknown =
        local ?? (await fetchOgcApiFeatures(ogcConfig, controller.signal));

    // 🛑 THE CUT IS ANNOUNCED HERE AND NOT IN THE `autoRefresh` CALLBACK BELOW, and the
    // asymmetry is the point. This is the layer's FIRST load — the moment a user can act
    // on "you are seeing a third of your parc", by raising `maxFeatures` or narrowing the
    // extent. The refresh callback re-fetches on every pan; announcing there would fire
    // the same warning on each map move, and a warning that repeats is dismissed unread.
    //
    // ⚠️ `local` short-circuits it, correctly: a collection read from the `features` store
    // carries no `truncated` member at all, and the truncation that may have produced it
    // was announced by the PULL, which knows the cap that bit.
    if (!local) {
        announceTruncation(
            layerId,
            layerLabel,
            (
                featureCollection as {
                    truncated?: { limit: number; fetched: number; matched?: number };
                }
            ).truncated
        );
    }
    // Same moment, same reason: a walk stopped on a refused page is an incomplete layer.
    if (!local) {
        announcePartial(layerId, layerLabel, asObject(featureCollection)?.["partial"] === true);
    }

    const result = await _doLoadSingleLayerMapLibre(
        featureCollection,
        false,
        def,
        layerId,
        layerLabel,
        state,
        Log,
        stylePromise
    );

    // Register autoRefresh listener if requested.
    // ⚠️ Never when the layer reads offline: the `moveend` refresh refetches the
    // network and overwrites the local data — it would undo, at the first map move,
    // the read the guard above just established.
    if (ogcConfig.autoRefresh && !_readsOffline(def)) {
        const adapter = (state.adapter || _deps?.getCore()?.getMap?.()) as {
            getNativeMap?: () => unknown;
        } | null;
        const nativeMap = adapter?.getNativeMap?.();
        if (nativeMap) {
            const cleanup = setupAutoRefresh(
                nativeMap as Parameters<typeof setupAutoRefresh>[0],
                ogcConfig,
                (bbox) => {
                    fetchOgcApiFeatures(ogcConfig, undefined, bbox)
                        .then(async (fc) => {
                            Log.debug(
                                `[OgcApiLoader] autoRefresh: ${fc.features.length} features for layer "${layerId}"`
                            );
                            // The way a first load takes: fed raw, a layer drawing icons
                            // lost them at the first map move, a mapped one its attributes,
                            // and a joined one its joined fields.
                            const prepared = _prepareLayerData(fc, def, layerId, Log);
                            await enrichLayerData(prepared, def, layerId, "refresh");
                            applyOgcRefreshedData(state, { id: layerId, def }, prepared);
                        })
                        .catch((err: unknown) =>
                            Log.warn(
                                `[OgcApiLoader] autoRefresh error for "${layerId}":`,
                                errorMessage(err)
                            )
                        );
                }
            );
            // Store cleanup on state so it can be called on layer removal
            const layerData = state.layers.get(layerId) as Record<string, unknown> | undefined;
            if (layerData) layerData._ogcAutoRefreshCleanup = cleanup;
        }
    }

    return result;
}

/**
 * Dispatches a layer declaring `data.raster` to the `raster-layer` capability. Without the
 * capability in the build the layer is REFUSED, by name: falling through would load it as
 * GeoJSON, which it is not, and fail on a file that does not exist.
 *
 * @returns The capability's load, a refusal, or `null` for a layer that declares no raster.
 */
function _dispatchRasterLayer(
    layerId: string,
    layerLabel: string,
    def: DefLike
): Promise<{ id: string; label: string; featureCount: number }> | null {
    const data = (def as Record<string, unknown>).data as { raster?: unknown } | undefined;
    if (!data?.raster || typeof data.raster !== "object") return null;
    const RL = _deps?.getRasterLayer?.();
    if (!RL) {
        return Promise.reject(
            new Error(
                `[GeoLeaf.GeoJSON] Layer "${layerId}" declares data.raster, but the "raster-layer" capability is not in this build.`
            )
        );
    }
    getLog().info(`[GeoLeaf.GeoJSON] Layer "${layerId}" → raster`);
    return RL.loadRasterLayer(layerId, layerLabel, def);
}

/**
 * One layer at a time: a request for a layer being loaded joins that load — when both are served
 * by the same reader.
 *
 * ⚠️ A plugin's loader may DRAW its layer by creating one of the core, under the id being loaded
 * and without the `plugin` field. That creation is a step of the load under way: joined to it, the
 * load would wait for itself, and the layer would never show, without an error.
 */
Loader._loadSingleLayer = (...request) => {
    const [layerId, , def] = request;
    const reader: unknown = Reflect.get(def, "plugin");
    const key = typeof reader === "string" && reader ? `${reader}:${layerId}` : layerId;
    return joinPendingLoad(key, getState().map, () => _loadLayer(...request));
};

function _loadLayer(
    layerId: string,
    layerLabel: string,
    def: DefLike,
    baseOptions: Record<string, unknown>
): Promise<{ id: string; label: string; featureCount: number }> {
    const state = getState();
    const Log = getLog();

    // Plugin-backed layer (e.g. flatgeobuf): dispatch to the loader the plugin
    // registered via GeoLeaf.plugins.registerLayerLoader. This is the universal
    // convergence point — covers boot, theme activation and LayerManager on-demand
    // loads. The core stays plugin-agnostic (lookup by id, never by name).
    const pluginId = (def as Record<string, unknown>).plugin;
    if (typeof pluginId === "string" && pluginId) {
        return dispatchPluginLayer(_deps, pluginId, def, {
            layerId,
            layerLabel,
            loadOwn: (own) => _loadLayer(layerId, layerLabel, own, baseOptions),
        });
    }

    // Raster early exit — an image ranked among the layers.
    const raster = _dispatchRasterLayer(layerId, layerLabel, def);
    if (raster) return raster;

    // Vector tiles early exit
    const VT = getVectorTiles();
    if (VT && VT.shouldUseVectorTiles(def)) {
        Log.info(`[GeoLeaf.GeoJSON] Layer "${layerId}" → vector tiles`);
        warnJoinNotApplied(def, layerId, "vector tiles");
        return VT.loadVectorTileLayer(layerId, layerLabel, def, baseOptions);
    }

    // OGC API Features early exit
    const defData = (def as Record<string, unknown>).data as LayerDataConfig | undefined;
    if (defData?.ogcApi) {
        Log.info(`[GeoLeaf.GeoJSON] Layer "${layerId}" → OGC API Features`);
        return _loadFromOgcApi(layerId, layerLabel, def, defData.ogcApi, state, Log);
    }

    const fromCache = !!def._cachedData;
    const WorkerMgr = _deps?.getWorkerManager();
    const useWorker = !!(!fromCache && WorkerMgr && WorkerMgr.isAvailable());

    // R-perf S1 — split off-thread (worker fetch+parse) vs main-thread post-worker
    // work (normalisation, clustering, addSource, labels, visibility).
    // Active only when window.__GEOLEAF_PERF__ === true — zero footprint otherwise.
    const _perf = isLoadPerfEnabled();
    const _t0 = _perf ? performance.now() : 0;

    // The style and the data are independent resources, and the style used to be
    // fetched only once the data had landed: one extra round-trip per layer, serialised
    // behind a body up to ~1,1 Mo for a file of a few hundred bytes. Start both here.
    //
    // ⚠️ It has to be started AFTER the three early exits above. Plugin-backed, vector-tile
    // and OGC layers never reach this code, and prefetching for them would request styles
    // for layers that resolve their own (vector-tiles calls `loadDefaultStyle` itself).
    //
    // ⚠️ No rejection can escape: `_preloadStyle` catches internally and resolves to `null`.
    // That matters here specifically — a promise created now but awaited only after the data
    // would otherwise be an unhandled rejection whenever the data settles first.
    const stylePromise = _preloadStyle(def, layerId, layerLabel, Log);
    const dataPromise = _getDataPromise(fromCache, useWorker, def, WorkerMgr, layerId);

    if (!_perf) {
        return dataPromise.then((rawData: unknown) =>
            _doLoadSingleLayerMapLibre(
                rawData,
                fromCache,
                def,
                layerId,
                layerLabel,
                state,
                Log,
                stylePromise
            )
        );
    }

    let _tWorker = 0;
    return dataPromise
        .then((rawData: unknown) => {
            _tWorker = performance.now() - _t0;
            return _doLoadSingleLayerMapLibre(
                rawData,
                fromCache,
                def,
                layerId,
                layerLabel,
                state,
                Log,
                stylePromise
            );
        })
        .then((result) => {
            const _tPost = performance.now() - _t0 - _tWorker;
            Log.info(
                "[Perf][layer] " +
                    layerId +
                    ": worker=" +
                    _tWorker.toFixed(1) +
                    "ms post=" +
                    _tPost.toFixed(1) +
                    "ms feats=" +
                    result.featureCount +
                    " useWorker=" +
                    useWorker +
                    " fromCache=" +
                    fromCache
            );
            return result;
        });
}

export { Loader as LoaderSingleLayer };
