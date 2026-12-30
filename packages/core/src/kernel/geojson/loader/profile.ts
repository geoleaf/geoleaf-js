/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf GeoJSON Loader - Profile
 * Orchestrates per-profile loading, batch loading and LayerManager population
 */

import { GeoJSONShared } from "../shared.js";
import { VisibilityManager } from "../visibility-manager.js";
import { forgetLateLoads, settleWithin, type PendingLoad } from "./pending-loads.js";
import { announceLayerFailures, noteLayerReader, recordLayerFailure } from "./load-failures.js";
import { MAP_UNAVAILABLE_ERROR } from "./single-layer.js";
import { resolveClusteringNormalization } from "./clustering-normalize.js";
import { getLog } from "../../../utils/general/di-accessors.js";
import { rasterSourceAddress } from "../../../utils/general/layer-data-path.js";
import { resolveDefaultThemeId } from "../../config/default-theme.js";
import type {
    GeoJSONLoaderLog,
    ConfigModule,
    GeoJSONState,
    LayerDataConfig,
    LayerStyleEntry,
    LoadedLayerResult,
    LoaderDependencies,
} from "./loader-types.js";
import type { GeoJSONNativeMap } from "../core-types.js";
import { errorName } from "../../../utils/errors/error-message.js";
import { asObject } from "../../../utils/general/type-guards.js";

const getState = () => GeoJSONShared.state;

// ─── Phase 1 batching ─────────────────────────────────────────────────────────
//
// These two bound the default-theme layers, which gate the reveal: `GeoJSONModule.init()`
// awaits this batch loop, and every module sorted after `geojson` waits on it.
//
// 🔻 Raised from 3 to 6 on 07/08/2026. The cap predates HTTP/2 and duplicates a limit
// the browser already enforces per origin; over a multiplexed connection it only serialises
// what the transport would have interleaved. 6 stays a bound — it caps how many large GeoJSON
// bodies are parsed concurrently, which is the real cost here (the heaviest shipped layer is
// ~1,1 Mo raw), not the sockets.
//
// 🛑 The delay is DISARMED, not removed — same idiom as `GEOJSON_TOLERANCE_DEG` in
// `build-deploy.cjs`: the mechanism is kept so a genuinely HTTP/1.1 deployment can restore
// throttling by passing `delayMs`, but nothing in this repo does. It cost a measured 400 ms on
// the reveal path: the active profile's default theme (`environnement`) carries 8 layers, so
// batches of 3 fired the timer TWICE. ⚠️ The roadmap said "6 layers = exactly one timeout" —
// it had read the theme NAMED `defaut`, which is not the theme the profile defaults to.
//
// ⚠️ Both values are declared once and referenced by the call site AND by the signature
// defaults below. They were written out twice before, so changing one left the other behind.
const PHASE1_BATCH_SIZE = 6;
const PHASE1_BATCH_DELAY_MS = 0;

// ─── Phase 10-F service locator ───────────────────────────────────────────────

let _deps: LoaderDependencies | null = null;

/**
 * Injects loader dependencies (Phase 10-F — service locator pattern).
 * Called once at boot by globals.geojson.ts after GeoLeaf modules are registered.
 */
export function setupProfileDeps(deps: LoaderDependencies): void {
    _deps = deps;
}

interface ProfileLike {
    id?: string;
    geojsonLayers?: unknown[];
    geojson?: { layers?: unknown[] };
    layers?: unknown[];
    themes?: {
        config?: { defautTheme?: string };
        defaultTheme?: string;
        themes?: { id: string; layers?: { id: string; visible?: boolean }[] }[];
    };
}

function _getLayersDef(
    profile: ProfileLike,
    Config: ConfigModule,
    Log: GeoJSONLoaderLog
): unknown[] {
    if (Array.isArray(profile.geojsonLayers)) return profile.geojsonLayers;
    if (profile.geojson && Array.isArray(profile.geojson.layers)) return profile.geojson.layers;
    if (Array.isArray(profile.layers)) return profile.layers;
    if (Config.Profile && typeof Config.Profile.getActiveProfileLayersConfig === "function") {
        const lc = Config.Profile?.getActiveProfileLayersConfig();
        if (Array.isArray(lc)) {
            Log.info(
                "[GeoLeaf.GeoJSON] Using modular profile system - " + lc.length + " layers detected"
            );
            return lc;
        }
    }
    return [];
}

/** A field of a layer definition read as text: a non-empty string, or `null` for anything else. */
function _text(value: unknown): string | null {
    return typeof value === "string" && value !== "" ? value : null;
}

function _resolveLayerUrl(
    d: Record<string, unknown>,
    profile: ProfileLike,
    self: typeof Loader
): string | null {
    if (typeof d.url === "string" && d.url) return d.url;
    if (typeof d.dataFile === "string" && d.dataFile && self._resolveDataFilePath) {
        return self._resolveDataFilePath(d.dataFile, profile, _text(d._layerDirectory));
    }
    // Remote GeoJSON URL declared via data.dataUrl (WFS, opendata APIs, etc.)
    const layerData = d.data as Record<string, unknown> | undefined;
    if (typeof layerData?.dataUrl === "string") return layerData.dataUrl;
    // Vector tiles — URL lives in data.vectorTiles; return it so the layer is not
    // skipped. shouldUseVectorTiles() re-resolves it from def.data.vectorTiles inside _loadSingleLayer.
    if (layerData?.vectorTiles && typeof layerData.vectorTiles === "object") {
        const vt = layerData.vectorTiles as Record<string, unknown>;
        const vtUrl = _text(vt.tilesUrl);
        if (vtUrl) return vtUrl;
    }
    // A raster source — same reason: `_loadSingleLayer` dispatches on `data.raster` itself.
    return rasterSourceAddress(layerData?.raster);
}

/** `{ data: { raster } }` for a layer that declares a raster source, nothing otherwise. */
function _rasterPart(layer: { data?: unknown; config?: { data?: unknown } }): {
    data?: { raster: unknown };
} {
    const data = (layer.data ?? layer.config?.data) as { raster?: unknown } | undefined;
    return data?.raster && typeof data.raster === "object" ? { data: { raster: data.raster } } : {};
}

function _applyVectorTilesConfig(nd: Record<string, unknown>, d: Record<string, unknown>): void {
    if (
        d.data &&
        (d.data as LayerDataConfig).vectorTiles &&
        typeof (d.data as LayerDataConfig).vectorTiles === "object"
    )
        nd.vectorTiles = {
            ...((d.data as LayerDataConfig).vectorTiles as Record<string, unknown>),
        };
    if (d.vectorTiles && typeof d.vectorTiles === "object")
        nd.vectorTiles = { ...(d.vectorTiles as Record<string, unknown>) };
}

function _buildNormalizedDef(
    d: Record<string, unknown>,
    profile: ProfileLike,
    layerUrl: string | null
): Record<string, unknown> {
    const nd = { ...d, url: layerUrl } as Record<string, unknown>;
    // The public key hands over to the loader's internal one, and does NOT stay
    // alongside it: `_loadSingleLayer` deletes its copy once converted, so keeping
    // `inlineData` here would be the only thing retaining a full collection on the
    // stored definition.
    if (nd.inlineData !== undefined) {
        nd._cachedData = nd.inlineData;
        delete nd.inlineData;
    }
    nd._profileId = profile.id;
    nd._layerDirectory = _text(d._layerDirectory);
    const clusteringPatch = resolveClusteringNormalization(d.clustering);
    if (clusteringPatch) Object.assign(nd, clusteringPatch);
    if (d.search && typeof d.search === "object") nd.search = d.search;
    if (d.table && typeof d.table === "object") nd.table = d.table;
    _applyVectorTilesConfig(nd, d);
    return nd;
}

function _registerLayerManager(loadedLayers: unknown[]): void {
    if (loadedLayers.length > 0) {
        _deps?.getLayerManager()?.registerWithLayerManager();
    }
}

function _fitBoundsIfNeeded(
    baseOptions: Record<string, unknown>,
    state: GeoJSONState,
    Log: GeoJSONLoaderLog
): void {
    if (!(baseOptions.fitBoundsOnLoad !== false && state.map && state.layerGroup)) return;
    const layerGroup = state.layerGroup as { getBounds(): { isValid(): boolean } };
    const map = state.map as GeoJSONNativeMap;
    const bounds = layerGroup.getBounds();
    if (!bounds.isValid()) return;
    const fitOptions: { maxZoom?: number } = {};
    if (typeof baseOptions.maxZoomOnFit === "number") fitOptions.maxZoom = baseOptions.maxZoomOnFit;
    map.fitBounds(bounds, fitOptions);
    Log.debug("[GeoLeaf.GeoJSON] Map bounds fitted to GeoJSON layers");
    const onMoveEnd = function () {
        map.off("moveend", onMoveEnd);
        try {
            document.dispatchEvent(
                new CustomEvent("geoleaf:fitbounds:complete", { detail: { bounds } })
            );
        } catch (_e) {
            /* ignore */
        }
    };
    map.on("moveend", onMoveEnd);
}

function _resolveStyleLabels(layer: LayerStyleEntry): { styles: unknown; labels: unknown } {
    return {
        styles: layer.config && layer.config.styles ? layer.config.styles : layer.styles || null,
        labels: layer.config && layer.config.labels ? layer.config.labels : layer.labels || null,
    };
}

function _buildLayerDefParams(
    d: Record<string, unknown>,
    profile: ProfileLike,
    state: GeoJSONState,
    layerUrl: string | null
): { normalizedDef: Record<string, unknown>; layerId: string; layerLabel: string } {
    const normalizedDef = _buildNormalizedDef(d, profile, layerUrl);
    const layerId = _text(d.id) ?? "geojson-layer-" + state.layerIdCounter++;
    const layerLabel = _text(d.label) ?? layerId;
    return { normalizedDef, layerId, layerLabel };
}

/** Records that a declared layer did not load; whoever asked for the set says it. */
function _recordFailure(declared: { id?: unknown; label?: unknown; plugin?: unknown }): void {
    const id = _text(declared.id);
    if (!id) return;
    recordLayerFailure({ id, label: _text(declared.label) ?? id, plugin: declared.plugin });
}

/**
 * Loads a layer whose config carries a `plugin` field, through the loader that plugin
 * registered via `GeoLeaf.plugins.registerLayerLoader`. The core stays plugin-agnostic —
 * resolution is by id, not by name.
 *
 * The load itself is `_loadSingleLayer`'s, the one path a theme and the layer manager take too:
 * a plugin that hands back features gets a layer of the store, whoever asked for it.
 */
async function _dispatchPluginLayer(
    d: Record<string, unknown>,
    index: number,
    profile: ProfileLike,
    state: GeoJSONState,
    baseOptions: Record<string, unknown>,
    Log: GeoJSONLoaderLog
): Promise<LoadedLayerResult | null> {
    const pluginId = d.plugin as string;
    // A LAZILY-registered plugin has not yet run its `registerLayerLoader()`, so
    // the synchronous resolution below would yield `undefined` and the layer would
    // be skipped. We give it its chance BEFORE concluding. The core still names no
    // plugin: the registry is what knows whether this id has a resolver.
    await _deps?.ensurePluginLoaded?.(pluginId);
    const loader = _deps?.getPluginLayerLoader?.(pluginId);
    if (!loader) {
        Log.warn(
            `[GeoLeaf.GeoJSON] Layer declares plugin "${pluginId}" but no loader is registered; skipped :`,
            { index, id: d.id }
        );
        // Said to the user with the other missing layers: skipped in silence, the map was short
        // of a layer its own list still offers.
        noteLayerReader(_text(d.id) ?? "", false);
        _recordFailure(d);
        return null;
    }
    try {
        const { normalizedDef, layerId, layerLabel } = _buildLayerDefParams(
            d,
            profile,
            state,
            null
        );
        const loadLayer = _deps?.getLoader()?._loadSingleLayer;
        return (await loadLayer?.(layerId, layerLabel, normalizedDef, baseOptions)) ?? null;
    } catch (err) {
        Log.error("[GeoLeaf.GeoJSON] Plugin layer load failed :", {
            plugin: pluginId,
            id: d.id,
            error: err,
        });
        _recordFailure(d);
        return null;
    }
}

async function _processLayerDef(
    def: unknown,
    index: number,
    profile: ProfileLike,
    state: GeoJSONState,
    self: typeof Loader,
    baseOptions: Record<string, unknown>,
    Log: GeoJSONLoaderLog
): Promise<unknown> {
    if (!def || typeof def !== "object") {
        Log.warn("[GeoLeaf.GeoJSON] Invalid profile GeoJSON descriptor, ignored :", {
            index,
            def,
        });
        return null;
    }
    const d = def as Record<string, unknown>;
    if (typeof d.active === "boolean" && d.active === false) {
        Log.debug("[GeoLeaf.GeoJSON] Layer disabled (active: false), skipped :", d.id);
        return null;
    }
    // Plugin-backed layer: dispatch to the loader the plugin registered (e.g. flatgeobuf).
    // Generic — the core never references a plugin by name; the lookup is by `plugin` id.
    if (typeof d.plugin === "string" && d.plugin) {
        return _dispatchPluginLayer(d, index, profile, state, baseOptions, Log);
    }
    const layerUrl = _resolveLayerUrl(d, profile, self);
    // A caller-supplied payload stands IN FOR the URL: `_loadSingleLayer` already
    // serves it without touching the network (`_getDataPromise`, `fromCache`), and
    // `def.url` is read only inside the fetch that path skips. The guard therefore
    // asks "is there a source at all?", not "is there a URL".
    if (!layerUrl && d.inlineData === undefined) {
        Log.warn(
            "[GeoLeaf.GeoJSON] GeoJSON descriptor without URL, dataFile or inlineData, ignored :",
            {
                index,
                id: d.id,
                label: d.label,
            }
        );
        return null;
    }
    const params = _buildLayerDefParams(d, profile, state, layerUrl);
    const { normalizedDef, layerId, layerLabel } = params;
    const debugLoad = { profileId: profile.id, layerId, url: layerUrl };
    Log.debug("[GeoLeaf.GeoJSON] Loading GeoJSON layer :", debugLoad);
    try {
        const loadLayer = _deps?.getLoader()?._loadSingleLayer;
        return (await loadLayer?.(layerId, layerLabel, normalizedDef, baseOptions)) ?? null;
    } catch (err) {
        // The map was destroyed while this layer loaded (a `Core.destroy()` during the boot):
        // the load is interrupted, not failed — 5 to 19 « Failed to load layer » errors per
        // destroy until 3.20.6, one per layer still in flight.
        if (errorName(err) === MAP_UNAVAILABLE_ERROR) {
            Log.debug("[GeoLeaf.GeoJSON] Layer load interrupted, the map is gone :", layerId);
            return null;
        }
        Log.error("[GeoLeaf.GeoJSON] Failed to load layer :", {
            layerId,
            url: layerUrl,
            error: err,
        });
        _recordFailure(d);
        return null;
    }
}

/**
 * Loads one layer from a caller-supplied definition, through the very path a
 * profile-declared layer takes.
 *
 * Backs the public `Layers.create()` seam. There is deliberately no second
 * pipeline here: the definition is handed to the same per-layer processor the
 * profile loop uses, so it inherits the whole contract — the `active: false`
 * skip, the plugin dispatch by id, source resolution (`url`, `dataFile`,
 * `data.dataUrl`, `data.vectorTiles`), clustering normalisation and the load
 * itself. A layer created this way is therefore indistinguishable, once loaded,
 * from one the profile declared.
 *
 * Resolution happens against the ACTIVE profile, so a relative `dataFile` names
 * the same location it would name inside that profile. With no active profile,
 * only definitions carrying an absolute source resolve — the others are skipped
 * by the processor, which logs why.
 *
 * ⚠️ It also REGISTERS the layer with the layer manager, exactly as the profile
 * loop does once its batch lands. Skipping that step is the silent half of this
 * path: the layer would render on the map, hold its features, and have no row —
 * so nothing errors and the user simply cannot toggle it. A layer created here
 * must be indistinguishable from a profile-declared one, and a missing row is a
 * difference.
 *
 * @param def - A layer definition, in the shape a profile's layer entry carries.
 * @returns The loaded layer, or `null` when the definition names no resolvable
 *   source or was skipped (`active: false`).
 */
export async function loadLayerDefinition(def: unknown): Promise<LoadedLayerResult | null> {
    const Log = getLog();
    const profile = (_deps?.getConfig()?.getActiveProfile?.() as ProfileLike | null) ?? {};
    const loaded = (await _processLayerDef(
        def,
        0,
        profile,
        getState(),
        Loader,
        {},
        Log
    )) as LoadedLayerResult | null;
    // Same guard as the profile loop's: register only when something landed.
    if (loaded) _registerLayerManager([loaded]);
    return loaded ?? null;
}

/** Loads one layer of a set; it carries the layer's id, by which a late one is known. */
type LayerTask = (() => Promise<unknown>) & { layerId?: string };

/** Starts these tasks, each with the id its layer is known by. */
function _started(tasks: readonly LayerTask[]): PendingLoad[] {
    return tasks.map((task) => ({ id: task.layerId, load: task() }));
}

interface LoaderShape {
    loadFromActiveProfile: (options?: Record<string, unknown>) => Promise<unknown[]>;
    _loadLayersByBatch: (
        tasks: LayerTask[],
        batchSize?: number,
        delayMs?: number
    ) => Promise<unknown[]>;
    _getDefaultThemeLayerIds: (profile: ProfileLike) => Set<string>;
    _loadLayersInIdle: (
        tasks: LayerTask[],
        batchSize?: number,
        onLate?: (layerId?: string) => void
    ) => Promise<unknown[]>;
    loadAllLayersConfigsForLayerManager: (profile: ProfileLike) => Promise<unknown[]>;
    _resolveDataFilePath?: (
        dataFile: string,
        profile: ProfileLike,
        layerDirectory: string | null
    ) => string | null;
}

const Loader: LoaderShape = {} as LoaderShape;

function _splitTasksByTheme(
    layersDef: unknown[],
    profile: ProfileLike,
    state: GeoJSONState,
    self: typeof Loader,
    baseOptions: Record<string, unknown>,
    Log: GeoJSONLoaderLog
): {
    immediateTasks: LayerTask[];
    deferredTasks: LayerTask[];
    deferredIds: string[];
} {
    const tasks = layersDef.map((def: unknown, index: number): LayerTask => {
        const layerId = _text(asObject(def)?.["id"]);
        const load = async () =>
            _processLayerDef(def, index, profile, state, self, baseOptions, Log);
        return Object.assign(load, layerId !== null && { layerId });
    });
    const defaultThemeLayerIds = self._getDefaultThemeLayerIds(profile);
    // F0 (S8): when a default theme governs the boot, load ONLY its layers (immediate) —
    // the theme decides what shows, byte-identical to the pre-decoupling boot. Non-theme
    // layers are NOT loaded here; they load on demand when the user switches theme (the
    // applier's ADD branch, still present in F0). With NO theme at all the kernel shows
    // every declared layer, so all of them load (deferred/batched).
    //
    // 🛑 A `themes` list without a declared default HAS one — `themes[0]`, which `theme-engine`
    // applies (`kernel/config/default-theme.ts`). This line used to answer « no default » for it:
    // every layer loaded in the background, and those landing after the theme was applied stayed
    // visible — 19 to 21 layers for a 7-layer theme on the former test-bench profile, never the same count twice.
    const hasDefaultTheme = !!resolveDefaultThemeId(profile.themes);
    const immediateTasks: LayerTask[] = [];
    const deferredTasks: LayerTask[] = [];
    const deferredIds: string[] = [];
    layersDef.forEach((def: unknown, index: number) => {
        const task = tasks[index];
        if (!task) return;
        const d = def as { id?: string };
        if (d && d.id && defaultThemeLayerIds.has(d.id)) {
            immediateTasks.push(task);
        } else if (!hasDefaultTheme) {
            deferredTasks.push(task);
            if (d?.id) deferredIds.push(d.id);
        }
        // else (default theme present): non-theme layer skipped at boot — loads on switch.
    });
    return { immediateTasks, deferredTasks, deferredIds };
}

/**
 * Says that these layers are shown, now that they are drawn. A theme says it for the layers it
 * governs; without one nobody did, and the layer panel, the legend and the table kept the state they
 * had read before the load — a layer on the map, and its switch off. A layer that the user or a theme
 * chosen in the meantime has decided on keeps that decision.
 */
function _announceShown(layerIds: readonly string[]): void {
    const { SYSTEM } = VisibilityManager.VisibilitySource;
    for (const id of layerIds) {
        const now = VisibilityManager.getVisibilityState(id);
        if (now?.logicalState && now.source === SYSTEM)
            VisibilityManager.setVisibility(id, true, SYSTEM);
    }
}

function _scheduleDeferredLayers(
    deferredTasks: LayerTask[],
    deferredIds: string[],
    self: typeof Loader,
    state: GeoJSONState,
    Log: GeoJSONLoaderLog
): void {
    // A layer that lands after the others were announced has its own row, and its own message.
    const onLate = (layerId?: string): void => {
        if (layerId === undefined) return;
        if (state.layers.has(layerId)) {
            _registerLayerManager([layerId]);
            _announceShown([layerId]);
        }
        announceLayerFailures([layerId]);
    };
    self._loadLayersInIdle(deferredTasks, undefined, onLate)
        .then((loadedDeferred: unknown[]) => {
            const loadedDeferredFiltered = (loadedDeferred as LoadedLayerResult[]).filter(Boolean);
            Log.info(
                "[GeoLeaf.GeoJSON] Phase 2 : " +
                    loadedDeferredFiltered.length +
                    " deferred layer(s) loaded in background"
            );
            _registerLayerManager(loadedDeferredFiltered);
            _announceShown(loadedDeferredFiltered.map((l) => l.id));
            // No theme governs these layers: nobody else will say which are missing.
            announceLayerFailures(deferredIds);
            try {
                (state.map as GeoJSONNativeMap).fire("geoleaf:geojson:deferred-layers-loaded", {
                    count: loadedDeferredFiltered.length,
                    layers: loadedDeferredFiltered.map((l) => ({ id: l.id, label: l.label })),
                });
            } catch (_e) {
                /* ignore */
            }
        })
        .catch((err: unknown) =>
            Log.error("[GeoLeaf.GeoJSON] Error loading deferred layers :", err)
        );
}

function _handlePhase1Loaded(
    loadedLayers: unknown[],
    deferredTasks: LayerTask[],
    deferredIds: string[],
    baseOptions: Record<string, unknown>,
    state: GeoJSONState,
    self: typeof Loader,
    Log: GeoJSONLoaderLog
): unknown[] {
    Log.info(
        "[GeoLeaf.GeoJSON] Phase 1 : " + loadedLayers.length + " layer(s) from default theme loaded"
    );
    _registerLayerManager(loadedLayers);
    _fitBoundsIfNeeded(baseOptions, state, Log);
    try {
        (state.map as GeoJSONNativeMap).fire("geoleaf:geojson:layers-loaded", {
            count: loadedLayers.length,
            layers: (loadedLayers as LoadedLayerResult[]).map((l) => ({
                id: l.id,
                label: l.label,
            })),
        });
    } catch (_e) {
        /* ignore */
    }
    try {
        document.dispatchEvent(
            new CustomEvent("geoleaf:layers:initial-loaded", {
                detail: { count: loadedLayers.length, deferred: deferredTasks.length },
            })
        );
    } catch (_e) {
        /* ignore */
    }
    if (deferredTasks.length > 0)
        _scheduleDeferredLayers(deferredTasks, deferredIds, self, state, Log);
    return loadedLayers;
}

function _warnLayerCount(layersDef: unknown[], Log: GeoJSONLoaderLog): void {
    if (layersDef.length > 50)
        Log.warn(
            "[GeoLeaf.GeoJSON] Many GeoJSON layers detected (" +
                layersDef.length +
                "). This may impact performance."
        );
    else if (layersDef.length > 20)
        Log.info(
            "[GeoLeaf.GeoJSON] " +
                layersDef.length +
                " GeoJSON layers detected. Rich profile detected."
        );
}

Loader.loadFromActiveProfile = function (
    options: Record<string, unknown> = {}
): Promise<unknown[]> {
    const state = getState();
    const Log = getLog();
    const Config = _deps?.getConfig();
    if (!Config || typeof Config.getActiveProfile !== "function") {
        Log.warn(
            "[GeoLeaf.GeoJSON] Config module or Config.getActiveProfile() not available; GeoJSON profile loading impossible."
        );
        return Promise.resolve([]);
    }
    const profile = Config.getActiveProfile() as ProfileLike | null;
    if (!profile || typeof profile !== "object") {
        Log.warn("[GeoLeaf.GeoJSON] No active profile or invalid profile; no GeoJSON loaded.");
        return Promise.resolve([]);
    }
    const layersDef = _getLayersDef(profile, Config, Log);
    if (!layersDef.length) {
        Log.info(
            "[GeoLeaf.GeoJSON] No geojsonLayers / geojson.layers / layers block defined in active profile; nothing to load."
        );
        return Promise.resolve([]);
    }
    _warnLayerCount(layersDef, Log);
    const baseOptions = options || {};
    const batchSize = PHASE1_BATCH_SIZE;
    const batchDelay = PHASE1_BATCH_DELAY_MS;
    forgetLateLoads();
    const self = this;
    const { immediateTasks, deferredTasks, deferredIds } = _splitTasksByTheme(
        layersDef,
        profile,
        state,
        self,
        baseOptions,
        Log
    );
    Log.info(
        `[GeoLeaf.GeoJSON] Smart loading: ${immediateTasks.length} immediate(s) (default theme), ${deferredTasks.length} deferred`
    );
    const handleLoaded = (layers: unknown[]) =>
        _handlePhase1Loaded(
            layers.filter(Boolean),
            deferredTasks,
            deferredIds,
            baseOptions,
            state,
            self,
            Log
        );
    return self._loadLayersByBatch(immediateTasks, batchSize, batchDelay).then(handleLoaded);
};

Loader._loadLayersByBatch = async function (
    tasks: LayerTask[],
    batchSize = PHASE1_BATCH_SIZE,
    delayMs = PHASE1_BATCH_DELAY_MS
): Promise<unknown[]> {
    const results: unknown[] = [];
    const Log = getLog();
    for (let i = 0; i < tasks.length; i += batchSize) {
        const batch = tasks.slice(i, i + batchSize);
        const batchStart = Date.now();
        // A layer left behind is the start theme's to bring in: it asks for it again, and joins it.
        const batchResults = await settleWithin(_started(batch));
        results.push(...batchResults);
        Log.info(
            `[GeoLeaf.GeoJSON] Batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(tasks.length / batchSize)} loaded in ${Date.now() - batchStart} ms`
        );
        if (i + batchSize < tasks.length && delayMs > 0)
            await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    return results;
};

Loader._getDefaultThemeLayerIds = function (profile: ProfileLike): Set<string> {
    try {
        if (!profile || !profile.themes) return new Set();
        const themesData = profile.themes;
        const defaultThemeId = resolveDefaultThemeId(themesData);
        if (!defaultThemeId || !Array.isArray(themesData.themes)) return new Set();
        const defaultTheme = themesData.themes.find((t: { id: string }) => t.id === defaultThemeId);
        if (!defaultTheme || !Array.isArray(defaultTheme.layers)) return new Set();
        return new Set(
            defaultTheme.layers
                .filter((l: { visible?: boolean }) => l.visible !== false)
                .map((l: { id: string }) => l.id)
        );
    } catch (_e) {
        return new Set();
    }
};

Loader._loadLayersInIdle = function (
    tasks: LayerTask[],
    batchSize = 2,
    onLate?: (layerId?: string) => void
): Promise<unknown[]> {
    const Log = getLog();
    return new Promise((resolve, reject) => {
        const results: unknown[] = [];
        let index = 0;
        const schedule =
            typeof requestIdleCallback === "function"
                ? (cb: () => void) => requestIdleCallback(cb, { timeout: 3000 })
                : (cb: () => void) => setTimeout(cb, 60);
        const processNext = () => {
            if (index >= tasks.length) {
                resolve(results);
                return;
            }
            const runBatch = async () => {
                const batch = tasks.slice(index, index + batchSize);
                const batchResults = await settleWithin(_started(batch), onLate);
                results.push(...batchResults);
                Log.debug(
                    `[GeoLeaf.GeoJSON] Idle: batch ${Math.floor(index / batchSize) + 1}/${Math.ceil(tasks.length / batchSize)} (${results.length}/${tasks.length} processed)`
                );
                index += batchSize;
                processNext();
            };
            // `schedule` takes a `() => void` (requestIdleCallback / setTimeout), so the
            // async body needs a sync wrapper. The rejection MUST be forwarded: the
            // executor had no `reject`, so a failing batch left this promise pending
            // for ever — a silent hang, not an error.
            schedule(() => {
                runBatch().catch(reject);
            });
        };
        processNext();
    });
};

Loader.loadAllLayersConfigsForLayerManager = async function (
    profile: ProfileLike
): Promise<unknown[]> {
    const Log = getLog();
    if (!profile || !profile.layers || !Array.isArray(profile.layers)) {
        Log.warn("[GeoLeaf.GeoJSON] loadAllLayersConfigsForLayerManager: No layers in profile");
        return [];
    }
    const layers = profile.layers as {
        id: string;
        label?: string;
        layerManagerId?: string;
        configFile?: string;
        geometry?: string;
        geometryType?: string;
        showInLayerManager?: boolean;
        zIndex?: number;
        config?: {
            zIndex?: number;
            themes?: unknown;
            geometry?: string;
            geometryType?: string;
            styles?: unknown;
            labels?: unknown;
            showInLayerManager?: boolean;
            data?: unknown;
        };
        styles?: unknown;
        labels?: unknown;
        data?: unknown;
    }[];
    Log.info(
        `[GeoLeaf.GeoJSON] Preparing ${layers.length} layer configurations for LayerManager...`
    );
    const allConfigs = layers.map((layer) => {
        const { styles, labels } = _resolveStyleLabels(layer);
        // This projection is a whitelist, and the populate path re-lists every layer it
        // carries on each theme switch: a key left out here would put back, at the first
        // switch, a layer the loaded path kept out of the manager. Inserted only when
        // declared — a key present with `undefined` overwrites a default in a spread merge.
        const showInLayerManager =
            layer.showInLayerManager ?? (layer.config && layer.config.showInLayerManager);
        return {
            id: layer.id,
            label: layer.label,
            layerManagerId: layer.layerManagerId || "geojson-default",
            configFile: layer.configFile,
            // On the layer in a bundled profile, like the geometry below; an invented 0
            // overwrote the real rank in the Layers panel at every theme switch.
            ...(typeof (layer.zIndex ?? layer.config?.zIndex) === "number" && {
                zIndex: layer.zIndex ?? layer.config?.zIndex,
            }),
            themes: (layer.config && layer.config.themes) || null,
            // Carry the geometry through so the legend resolves the right symbol
            // (line / polygon) instead of falling back to a point/circle. At runtime
            // (bundled profile) geometry lives directly on the layer; some paths nest
            // it under `config` — read both.
            geometry: layer.geometry ?? (layer.config && layer.config.geometry),
            geometryType: layer.geometryType ?? (layer.config && layer.config.geometryType),
            styles,
            labels,
            ...(showInLayerManager !== undefined && { showInLayerManager }),
            // A raster layer has no style: its legend is read from its source block.
            ..._rasterPart(layer),
        };
    });
    Log.info("[GeoLeaf.GeoJSON] " + allConfigs.length + " configurations ready for LayerManager");
    _deps?.setAllLayerConfigs(allConfigs);
    return allConfigs;
};

export { Loader as LoaderProfile };
