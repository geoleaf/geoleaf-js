/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Theme Applier - Deferred
 * Deferred layer loading, profile resolution, cache management
 */

/**
 * @sideEffectGraft packages/core/src/globals/globals.ui.ts
 *
 * ✅ ASSUMED as a module-level state, decided 24-25/08/2026 — not a side effect awaiting
 * conversion. Converting the graft to plain exports would force the anchor to know every
 * member it re-exports, for nothing measurable: the graft is declared (this mark), anchored
 * (the bare import the mark names), and guarded (the graft gate reddens if either
 * disappears). What would REOPEN the decision is a second writer grafting onto the same
 * base — not a re-reading of this file.
 *
 * ⚠️ **SIDE-EFFECT module**: grafts 7 members onto `ThemeApplierCore` at import;
 * `core.ts` CALLS them without defining them. It exports nothing that is consumed, so
 * no dead-code instrument can see it live — ESLint, `check-orphan-exports` and a
 * human read all declared it dead **in concert, and all three were wrong**. A
 * side-effect module has no consumer, by definition.
 *
 * **Its only anchor is a BARE import in `globals.ui.ts`.** Removing it drops
 * this file from the graph **silently**: the test suite stays green, and the
 * symptom is a production `TypeError`. It happened (July 2026, caught within the
 * hour). `GRAFT-03` now guards that the anchor still imports it.
 */
import { ThemeApplierCore as _TA } from "./core.js";
import type { ActiveProfile, ProfileLayerConfig, ThemeApplierModule } from "./core.js";
import { Config } from "../../config/config-primitives.js";
import { GeoJSONShared } from "../../shared/geojson-state.js";
import { LoaderSingleLayer, MAP_UNAVAILABLE_ERROR } from "../../geojson/loader/single-layer.js";
import { recordLayerFailure, recordLayerLoad } from "../../geojson/loader/load-failures.js";
import { resolveClusteringNormalization } from "../../geojson/loader/clustering-normalize.js";
import { ThemeCache } from "../theme-cache.js";
import { setDeclaredLayerReader } from "../../geojson/declared-layer-seam.js";
import { readDeclaredLayer, takeDeclaredRead } from "./declared-read.js";
import { errorName } from "../../../utils/errors/error-message.js";
import { Log } from "../../../utils/log/index.js";
import { rasterSourceAddress } from "../../../utils/general/layer-data-path.js";
import {
    normalizeProfilesBasePath,
    resolveProfileDataPath,
} from "../../../utils/general/profiles-base-path.js";

const TA: ThemeApplierModule = _TA;

/** `Config` augmented at runtime with `get()` and `getActiveProfile()`. */
interface ConfigLike {
    get?(key: string): unknown;
    getActiveProfile?(): ActiveProfile | null | undefined;
}
const _Config = Config as unknown as ConfigLike;

/**
 * Schedules a layer configuration to be applied later
 * @param {string} layerId - Layer ID
 * @param {boolean} visible - Desired visibility
 * @param {string} styleId - Style ID to apply
 * @returns {Promise<void>}
 * @private
 */
// NOTE (F1): reached via _applyLayerConfig's ADD branch (visibility.ts) as the fallback
// when a to-be-shown layer fails to (re)load on theme switch. NOT dead under F0's drop
// model — keep this pending cluster (_scheduleLayerConfig / _schedulePendingCheck /
// _checkPendingLayerConfigs). See CDC_capacite-theme-selector.md §8.1bis.
TA._scheduleLayerConfig = function (
    layerId: string,
    visible: boolean,
    styleId: string | undefined
) {
    if (!TA._pendingLayerConfigs) {
        TA._pendingLayerConfigs = new Map();
    }

    TA._pendingLayerConfigs.set(layerId, { visible, styleId });

    // Schedule a periodic check
    TA._schedulePendingCheck();

    return Promise.resolve();
};

/**
 * Schedules a check of the pending layers
 * @private
 */
TA._schedulePendingCheck = function () {
    if (TA._pendingCheckTimer) {
        return; // Already scheduled
    }

    TA._pendingCheckTimer = setTimeout(() => {
        // Released BEFORE the check: the check reschedules itself while layers are still
        // pending, and a timer still set made that reschedule a no-op — the check ran once.
        TA._pendingCheckTimer = null;
        TA._checkPendingLayerConfigs();
    }, 1000);
};

/**
 * Checks and applies pending layer configurations
 * @private
 */
TA._checkPendingLayerConfigs = function () {
    const pending = TA._pendingLayerConfigs;
    if (!pending || pending.size === 0) {
        return;
    }

    const appliedLayers = [];

    for (const [layerId, config] of pending) {
        const layerData = GeoJSONShared.state.layers?.get(layerId);
        if (layerData) {
            TA._setLayerVisibilityAndStyle(layerId, config.visible, config.styleId).catch(
                (e: unknown) =>
                    Log.error(`[ThemeApplier] Deferred apply failed for "${layerId}":`, e)
            );
            appliedLayers.push(layerId);
        }
    }

    // Removes processed layers
    appliedLayers.forEach((layerId) => {
        pending.delete(layerId);
    });

    // If layers are still pending, schedule another check
    if (pending.size > 0) {
        TA._schedulePendingCheck();
    }
};

function _getProfileLayers(activeProfile: ActiveProfile): ProfileLayerConfig[] {
    if (Array.isArray(activeProfile.geojsonLayers)) return activeProfile.geojsonLayers;
    if (activeProfile.geojson && Array.isArray(activeProfile.geojson.layers))
        return activeProfile.geojson.layers;
    if (Array.isArray(activeProfile.layers)) return activeProfile.layers;
    if (Array.isArray(activeProfile.Layers)) return activeProfile.Layers;
    return [];
}

/**
 * Whether the active profile declares this layer `themeable: false`. Read on the declaration, so
 * it holds before the layer is loaded — once loaded, its registered config says the same.
 * @private
 */
TA._isDeclaredUnthemeable = function (layerId: string) {
    const activeProfile = _Config.getActiveProfile?.();
    if (!activeProfile || typeof activeProfile !== "object") return false;
    return _getProfileLayers(activeProfile).some(
        (lc: ProfileLayerConfig) => lc.id === layerId && lc.themeable === false
    );
};

function _layerType(lc: ProfileLayerConfig): string {
    if (lc.geometryType) return lc.geometryType;
    if (lc.type) return lc.type;
    return "geojson";
}

/** Build-up layer definition: the source config plus normalisation-time fields. */
interface DeferredLayerDef extends Omit<ProfileLayerConfig, "clustering"> {
    // `null` for an inline layer: the loader reads `url` only inside the fetch it skips.
    url?: string | null;
    _profileId?: string | null;
    // Normalisation overwrites the source `clustering` object with a boolean flag.
    clustering?: ProfileLayerConfig["clustering"] | boolean;
    maxClusterRadius?: number;
    clusterRadius?: number;
    disableClusteringAtZoom?: number;
    _cachedData?: unknown;
}

function _normalizeDeferredLayerDef(
    layerDef: DeferredLayerDef,
    cachedData: unknown
): DeferredLayerDef {
    const normalizedDef: DeferredLayerDef = { ...layerDef };
    const clusteringPatch = resolveClusteringNormalization(layerDef.clustering);
    if (clusteringPatch) Object.assign(normalizedDef, clusteringPatch);
    if (cachedData) normalizedDef._cachedData = cachedData;
    return normalizedDef;
}

/** Loader signature: `LoaderSingleLayer._loadSingleLayer`. */
type SingleLayerLoader = (
    this: unknown,
    layerId: string,
    layerLabel: string,
    normalizedDef: DeferredLayerDef,
    options: Record<string, unknown>
) => Promise<unknown>;

async function _loadAndCache(
    loader: SingleLayerLoader,
    layerId: string,
    layerLabel: string,
    normalizedDef: DeferredLayerDef,
    profileId: string | null,
    cachedData: unknown
): Promise<unknown> {
    const layer = await loader.call(LoaderSingleLayer, layerId, layerLabel, normalizedDef, {});
    if (cachedData && ThemeCache && typeof ThemeCache.store === "function") {
        await ThemeCache.store(layerId, profileId, cachedData);
    }
    return layer;
}

async function _getCachedData(layerId: string, profileId: string | null): Promise<unknown> {
    if (ThemeCache && typeof ThemeCache.get === "function") {
        return await ThemeCache.get(layerId, profileId);
    }
    return null;
}

/** Where a deferred layer's data comes from: an address to fetch, or a payload the host holds. */
interface DeferredSource {
    dataUrl: string | null;
    inline: boolean;
}

async function _buildAndLoadLayer(
    loader: SingleLayerLoader,
    layerId: string,
    layerConfig: ProfileLayerConfig,
    source: DeferredSource,
    profileId: string | null
): Promise<unknown> {
    const layerLabel = layerConfig.label ? layerConfig.label : layerId;
    // An inline payload is the host's own, current copy: a theme-cache entry must not
    // stand in for it.
    // A read made before the layer was shown (`GeoLeaf.Layers.readDeclared`) kept the source's
    // answer: it is taken here, once, instead of asking the network a second time.
    const heldData: unknown = source.inline
        ? layerConfig.inlineData
        : takeDeclaredRead(layerId, profileId);
    // 🛑 Only what the theme cache itself holds goes back to it. An inline payload and an answer
    // read a moment ago are not cache entries: stored as such, they would be served to later
    // sessions for days without the source being asked again.
    const cachedData = source.inline || heldData ? null : await _getCachedData(layerId, profileId);
    const layerDef: DeferredLayerDef = {
        ...layerConfig,
        url: source.dataUrl,
        type: _layerType(layerConfig),
        _profileId: profileId,
        // `_layerDirectory` was re-stated here although `...layerConfig` already carries it
        // (it is declared on `ProfileLayerConfig`). Inert today — same source both ways — but it
        // is literally the overwrite shape: an explicit key placed AFTER a spread. Removed.
    };
    if (source.inline) {
        // Same hand-over as the boot loader (`loader/profile.ts`): the public key gives way
        // to the loader's internal one and does not stay alongside it, so the stored
        // definition never retains a full collection.
        delete layerDef.inlineData;
    }
    const normalizedDef = _normalizeDeferredLayerDef(layerDef, heldData ?? cachedData);
    try {
        const layer = await _loadAndCache(
            loader,
            layerId,
            layerLabel,
            normalizedDef,
            profileId,
            cachedData
        );
        recordLayerLoad(layerId, layerLabel, true);
        return layer;
    } catch (err: unknown) {
        // A map destroyed under the load interrupts it: the layer did not fail.
        if (errorName(err) !== MAP_UNAVAILABLE_ERROR)
            recordLayerFailure({ id: layerId, label: layerLabel, plugin: layerConfig.plugin });
        Log.warn(
            `[ThemeApplier._loadLayerFromProfile] Error loading layer "${layerId}":`,
            err ? (err as { message?: unknown }).message : err
        );
        return null;
    }
}

/** A layer the active profile declares, and where its data comes from. */
interface DeclaredLayer {
    layerConfig: ProfileLayerConfig;
    source: DeferredSource;
    profileId: string | null;
}

/** Finds a layer in the active profile. A layer without a resolvable source is still found. */
function _findDeclaredLayer(layerId: string): DeclaredLayer | null {
    const activeProfile = _Config.getActiveProfile?.();
    if (!activeProfile || typeof activeProfile !== "object") return null;
    const profileLayersConfig = _getProfileLayers(activeProfile);
    if (profileLayersConfig.length === 0) return null;
    const layerConfig = profileLayersConfig.find(
        (config: ProfileLayerConfig) => config.id === layerId
    );
    // Not declared by the profile: a layer created at runtime may still register later,
    // which is what the pending map waits for. Silent on purpose.
    if (!layerConfig) return null;
    const profileId = activeProfile.id ?? null;
    // A payload written inline stands IN FOR an address, exactly as on the boot path.
    if (layerConfig.inlineData !== undefined) {
        return { layerConfig, source: { dataUrl: null, inline: true }, profileId };
    }
    const dataUrl = TA._resolveDataFilePath(layerConfig);
    return { layerConfig, source: { dataUrl, inline: false }, profileId };
}

/** The layer a theme shows, or `null` — said out loud — when nothing can load it. */
function _getActiveProfileAndLayers(layerId: string): DeclaredLayer | null {
    const found = _findDeclaredLayer(layerId);
    if (found && !found.source.inline && !found.source.dataUrl) {
        // Declared by the profile, shown by a theme, and loadable by nothing: without this
        // warning its config would wait in the pending map forever, and nothing would say so.
        Log.warn(
            `[ThemeApplier._loadLayerFromProfile] Layer "${layerId}" is shown by a theme but has no resolvable source (an address under data, a dataFile, or inlineData): it cannot be created.`
        );
        recordLayerLoad(layerId, found.layerConfig.label || layerId, false);
        return null;
    }
    return found;
}

// The reader of declared layers, behind `GeoLeaf.Layers.readDeclared`: the declaration and its
// source are resolved exactly as for a layer a theme shows. The reader receives a layer without
// a source too: it names why such a layer cannot be read, which "not found" would hide.
setDeclaredLayerReader((layerId, options) =>
    readDeclaredLayer(layerId, options, _findDeclaredLayer)
);

/**
 * Loads a layer from the active profile (with error tolerance)
 * @param {string} layerId - ID de the layer to load
 * @returns {Promise<Object|null>} - Couche loadede ou null si error
 * @private
 */
TA._loadLayerFromProfile = async function (layerId: string) {
    if (!Config || typeof _Config.getActiveProfile !== "function") return null;
    try {
        const found = _getActiveProfileAndLayers(layerId);
        if (!found) return null;
        const loader = LoaderSingleLayer._loadSingleLayer as unknown as
            SingleLayerLoader | undefined;
        if (!loader) return null;
        return await _buildAndLoadLayer(
            loader,
            layerId,
            found.layerConfig,
            found.source,
            found.profileId
        );
    } catch (error: unknown) {
        Log.warn(
            `[ThemeApplier._loadLayerFromProfile] Unexpected error for "${layerId}":`,
            error ? (error as { message?: unknown }).message : error
        );
        return null;
    }
};

/**
 * Resolves the address a layer's data is fetched from, for a layer a theme shows after the boot.
 *
 * 🛑 The order and the data-file rule are the BOOT loader's (`loader/profile.ts`
 * `_resolveLayerUrl`, then {@link resolveProfileDataPath}): a layer must resolve to the same
 * address whether it loads at the boot or when a theme shows it. This path used to prefer the
 * vector-tile template to the data file — a layer whose tiles are disarmed (`enabled: false`)
 * was then fetched from a `{z}/{x}/{y}.pbf` template as if it were GeoJSON — and to join
 * `dataFile` after the layer directory whatever it said, blind to `../` and to absolute URLs.
 *
 * Order: a plugin's `data.url`, then the data file, then `data.dataUrl`, then the vector-tile
 * template, then the raster source's address, then the OGC API's (`_loadSingleLayer` decides
 * between tiles, raster, OGC API and GeoJSON from `data` itself; the address is returned only so that such a
 * layer is not skipped).
 *
 * @param layerConfig - The layer's configuration, as the profile loader normalised it.
 * @returns The address to load, or `null` when the layer declares no source this path can use.
 * @private
 */
TA._resolveDataFilePath = function (layerConfig: ProfileLayerConfig) {
    // Plugin-backed layer (e.g. flatgeobuf): the URL lives in data.url and the plugin
    // renders it — the actual dispatch happens in _loadSingleLayer.
    if (layerConfig.plugin && typeof layerConfig.data?.url === "string") {
        return layerConfig.data.url;
    }

    // The profile id as the boot loader reads it: the configured `data.activeProfile` first,
    // the active profile's own id second.
    const activeProfile = layerConfig.dataFile ? _Config?.getActiveProfile?.() : null;
    const configuredId = _Config?.get?.("data.activeProfile");
    const profileId = (typeof configuredId === "string" && configuredId) || activeProfile?.id;
    if (layerConfig.dataFile && activeProfile && profileId) {
        return resolveProfileDataPath(
            layerConfig.dataFile,
            TA._getProfilesBasePath(activeProfile),
            profileId,
            layerConfig._layerDirectory
        );
    }

    // Remote GeoJSON URL declared via data.dataUrl (WFS, opendata APIs, etc.)
    if (typeof layerConfig.data?.dataUrl === "string") {
        return layerConfig.data.dataUrl;
    }

    return _dispatchedSourceAddress(layerConfig);
};

/**
 * The address of a layer another loader reads — vector tiles, a raster source, an OGC API —
 * returned only so that such a layer is not skipped: `_loadSingleLayer` dispatches on `data`
 * itself.
 */
function _dispatchedSourceAddress(layerConfig: ProfileLayerConfig): string | null {
    const vtUrl = layerConfig.data?.vectorTiles?.tilesUrl;
    if (vtUrl) return vtUrl;
    const data = layerConfig.data as { raster?: unknown; ogcApi?: { url?: unknown } } | undefined;
    const ogcUrl = data?.ogcApi?.url;
    return rasterSourceAddress(data?.raster) ?? (typeof ogcUrl === "string" ? ogcUrl : null);
}

/**
 * Resolves the profiles base path: the configured `data.profilesBasePath`, else the active
 * profile's own `profilesBasePath`, else `"profiles"` — normalised by
 * {@link normalizeProfilesBasePath}.
 * @private
 */
TA._getProfilesBasePath = function (activeProfile: ActiveProfile) {
    const configured = _Config?.get?.("data.profilesBasePath");

    if (typeof configured === "string" && configured.trim().length > 0) {
        return normalizeProfilesBasePath(configured, "profiles");
    }

    if (activeProfile && typeof activeProfile.profilesBasePath === "string") {
        return normalizeProfilesBasePath(activeProfile.profilesBasePath, "profiles");
    }

    return "profiles";
};

export { TA as ThemeApplierDeferred };
