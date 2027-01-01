/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Theme Applier - Core
 * Module state, init/cleanup, applyTheme orchestration, getCurrentThemeId
 */

import { isLayerEmpty } from "../../shared/geojson-state.js";
import { countLateLoads, settleWithin } from "../../geojson/loader/pending-loads.js";
import { announceLayerFailures, countLayerFailures } from "../../geojson/loader/load-failures.js";
import { Config } from "../../config/config-primitives.js";
import { Legend } from "../../../api/geoleaf.legend.js";
import { LayerManager } from "../../../api/geoleaf.layer-manager.js";
import { GeoJSONCore } from "../../geojson/core.js";
import { getLog } from "../../../utils/general/di-accessors.js";
import { getGeoLeaf } from "../../../utils/general/geoleaf-global.js";
import type { LayerAttributes } from "../../../contracts/attributes.contract.js";
import type { LayerWriteTarget } from "../../../contracts/sync.contract.js";
import type { ThemeViewDeclaration } from "../../config/view-extent.js";
import { frameThemeView } from "./view.js";

// ── Shared structural types (theme-applier) ─────────────────────────────────
// Loose JSON shapes for theme configuration, shared across the theme-applier
// files (deferred.ts / visibility.ts / ui-sync.ts import these). Only fields
// actually read across the cluster are declared — no index signature.

/** A single layer entry inside a theme's `layers[]`. */
export interface ThemeLayerConfig {
    id?: string;
    visible?: boolean;
    style?: string;
}

/** A theme descriptor (loose JSON read from the active profile). */
export interface ThemeConfig {
    id: string;
    name?: string;
    label?: string;
    layers?: ThemeLayerConfig[];
    config?: Record<string, unknown>;
    /** Where the theme frames the map, as the profile declares it; absent, it frames nothing. */
    view?: ThemeViewDeclaration;
}

/** Options accepted by `applyTheme`. */
interface ApplyThemeOptions {
    /**
     * Applies the theme without moving the camera, even when it declares a view. Passed by the
     * boot, which starts the map on that view itself, and by whoever restores a view of its own
     * alongside the theme.
     */
    keepView?: boolean;
    /** Asks the message that follows `geoleaf:theme:applied` not to be shown. */
    quiet?: boolean;
}

/** Pending per-layer config queued while a layer is not yet registered. */
interface PendingLayerConfig {
    visible: boolean;
    styleId: string | undefined;
}

/**
 * Full structural type of the `_ThemeApplier` module object. Members are
 * attached across four files (core/deferred/visibility/ui-sync); each file
 * casts the shared `ThemeApplierCore` binding to this interface.
 */
export interface ThemeApplierModule {
    // ── State ──
    _currentThemeId: string | null;
    /**
     * `undefined` until `_init()` has run — the module object is built without it, and a
     * theme may be applied, or a layer scheduled, before anything initialised the applier.
     */
    _pendingLayerConfigs: Map<string, PendingLayerConfig> | undefined;
    _pendingCheckTimer: ReturnType<typeof setTimeout> | null;
    /**
     * The layers the last applied theme shows: a layer landing after the user moved on to another
     * theme is judged on that one. `undefined` until a theme is applied.
     */
    _wantedLayerIds?: ReadonlySet<string>;

    // ── core.ts ──
    _init(): void;
    _cleanup(): void;
    applyTheme(theme: ThemeConfig, options?: ApplyThemeOptions): Promise<void>;
    _applyThemeLayers(theme: ThemeConfig, options: ApplyThemeOptions): Promise<void>;
    getCurrentThemeId(): string | null;

    // ── deferred.ts ──
    _scheduleLayerConfig(
        layerId: string,
        visible: boolean,
        styleId: string | undefined
    ): Promise<void>;
    _schedulePendingCheck(): void;
    _checkPendingLayerConfigs(): void;
    _loadLayerFromProfile(layerId: string): Promise<unknown>;
    _isDeclaredUnthemeable(layerId: string): boolean;
    _resolveDataFilePath(layerConfig: ProfileLayerConfig): string | null;
    _getProfilesBasePath(activeProfile: ActiveProfile): string;

    // ── visibility.ts ──
    _hideAllLayers(): void;
    _applyLayerConfig(layerConfig: ThemeLayerConfig): Promise<unknown>;
    _setLayerVisibilityAndStyle(
        layerId: string,
        visible: boolean,
        styleId: string | undefined
    ): Promise<unknown>;

    // ── ui-sync.ts ──
    _updateStyleSelector(layerId: string, styleId: string | undefined): void;
    _loadLegendForStyle(layerId: string, styleId: string | undefined): void;
    _syncLegendVisibility(): void;
}

/** Active profile descriptor (loose JSON, members read across the cluster). */
export interface ActiveProfile {
    id?: string;
    profilesBasePath?: string;
    geojsonLayers?: ProfileLayerConfig[];
    geojson?: { layers?: ProfileLayerConfig[] };
    layers?: ProfileLayerConfig[];
    Layers?: ProfileLayerConfig[];
    performance?: { themeBatchSize?: number };
}

/** Per-layer config as declared in a profile (loose JSON). */
export interface ProfileLayerConfig {
    id?: string;
    label?: string;
    style?: string;
    visible?: boolean;
    geometryType?: string;
    type?: string;
    dataFile?: string;
    _layerDirectory?: string;
    /** `false` puts the layer out of the themes' reach, loaded or not. */
    themeable?: boolean;
    /**
     * A payload carried by the layer instead of an address — see
     * `LayerDefinition.inlineData` in `contracts/layer-data.contract.ts`. When a theme
     * shows such a layer, the engine hands it to the loader as is, never through the
     * theme cache.
     */
    inlineData?: unknown;
    plugin?: unknown;
    data?: {
        url?: string;
        dataUrl?: string;
        vectorTiles?: { tilesUrl?: string };
    };
    clustering?: {
        enabled?: boolean;
        maxClusterRadius?: number;
        disableClusteringAtZoom?: number;
    };
    /**
     * The layer's attribute model — see `contracts/attributes.contract.ts`.
     *
     * Replaces three legacy members declared here and read by nothing:
     * `popup.fields`, `tooltip.fields` and `sidepanel.detailLayout`. That last one was
     * the third nesting level of a single `detailLayout` key spelled at three depths,
     * none of which the profile schema accepts.
     */
    attributes?: LayerAttributes;
    /**
     * Where this layer's edits are pushed — see `contracts/sync.contract.ts`.
     *
     * Declared per layer because on many backends each layer is a distinct
     * collection. Its absence is what makes a layer read-only offline: pulling a layer
     * for offline use never grants write access on its own.
     */
    write?: LayerWriteTarget;
}

/**
 * `Config` (ConfigInstance) is augmented at runtime with `get()`, `Profile`
 * and `getActiveProfile()`; narrow to the members actually read here.
 */
interface ConfigLike {
    get?(key: string): unknown;
    getActiveProfile?(): ActiveProfile | null | undefined;
    Profile?: { getActiveProfileConfig(): ActiveProfile | null | undefined };
}

const _Config = Config as unknown as ConfigLike;

function _showLegendOverlay() {
    if (Legend && typeof Legend.showLoadingOverlay === "function") {
        Legend.showLoadingOverlay();
    }
}
function _hideLegendOverlay() {
    if (Legend && typeof Legend.hideLoadingOverlay === "function") {
        Legend.hideLoadingOverlay();
    }
}
function _dispatchCustomEvent(name: string, detail: Record<string, unknown>) {
    try {
        document.dispatchEvent(new CustomEvent(name, { detail }));
    } catch (_e) {
        /* silent */
    }
}
function _refreshLayerManager() {
    if (LayerManager && LayerManager.refresh) {
        LayerManager.refresh();
    }
}

function _reapplyZoomVisibility() {
    // Canonical accessor rather than a local `globalThis as { GeoLeaf?: … }` block: it carries
    // the same globalThis→window fallback, and the local form is not assignable under
    // `exactOptionalPropertyTypes` (`var GeoLeaf: GeoLeafGlobal | undefined` is PRESENT holding
    // undefined, which `GeoLeaf?:` does not accept).
    const mgr = getGeoLeaf()?._GeoJSONLayerManager as
        { updateLayerVisibilityByZoom?: () => void } | undefined;
    if (mgr && typeof mgr.updateLayerVisibilityByZoom === "function") {
        mgr.updateLayerVisibilityByZoom();
    }
}

/** Brings the layer list, the zoom windows and the legend up to the layers now on the map. */
function _syncAfterLayers(applier: ThemeApplierModule): void {
    _refreshLayerManager();
    _reapplyZoomVisibility();
    applier._syncLegendVisibility();
}

/** Window members assigned at runtime by the loading screen / perf tooling. */
interface LoadingWindow {
    _glLoadingScreen?: { updateProgress?: (p: number) => void };
    __GEOLEAF_PERF__?: boolean;
}

function _updateLoadingProgress(p: number): void {
    try {
        const w = window as unknown as LoadingWindow;
        if (
            typeof window !== "undefined" &&
            w._glLoadingScreen &&
            typeof w._glLoadingScreen.updateProgress === "function"
        ) {
            w._glLoadingScreen.updateProgress(p);
        }
    } catch (_e) {
        /* ignore */
    }
}

async function _loadLayersInBatches(
    visibleLayers: ThemeLayerConfig[],
    batchSize: number,
    applyFn: (cfg: ThemeLayerConfig) => Promise<unknown>,
    onLate: (layerId?: string) => void
): Promise<void> {
    // R-perf S1 — measure per-batch duration (active only when __GEOLEAF_PERF__).
    const _perf =
        typeof window !== "undefined" && (window as unknown as LoadingWindow).__GEOLEAF_PERF__
            ? true
            : false;
    if (_perf) {
        getLog().info(`[Perf][batch] batchSize=${batchSize} layers=${visibleLayers.length}`);
    }
    for (let i = 0; i < visibleLayers.length; i += batchSize) {
        const batch = visibleLayers.slice(i, i + batchSize);
        const _tBatch = _perf ? performance.now() : 0;
        await settleWithin(
            batch.map((cfg) => ({ id: cfg.id, load: applyFn(cfg) })),
            onLate
        );
        if (_perf) {
            getLog().info(
                `[Perf][batch] #${i / batchSize} taille=${batch.length} dur=${(
                    performance.now() - _tBatch
                ).toFixed(1)}ms`
            );
        }
        if (i === 0) {
            _updateLoadingProgress(98);
        }
    }
}

/**
 * Theme Applier module
 * @namespace _ThemeApplier
 * @private
 */
const _ThemeApplier = {
    /** @type {string|null} Currently active theme */
    _currentThemeId: null as string | null,

    /**
     * Initializes the ThemeApplier
     * @private
     */
    _init(this: ThemeApplierModule) {
        this._pendingLayerConfigs = new Map();
        this._pendingCheckTimer = null;
    },

    /**
     * Cleans up resources
     * @private
     */
    _cleanup(this: ThemeApplierModule) {
        if (this._pendingCheckTimer) {
            clearTimeout(this._pendingCheckTimer);
            this._pendingCheckTimer = null;
        }
        if (this._pendingLayerConfigs) {
            this._pendingLayerConfigs.clear();
        }
    },

    /**
     * Applies a theme: moves the camera to the view it declares, if any, then shows its layers.
     * @param this - The theme-applier module. The method is invoked bound to it, so the
     *   receiver is part of the signature — and TSD-02 counts it as a parameter.
     * @param {Object} theme - Configuration of the theme
     * @param {Object} [options] - Application options
     * @param {boolean} [options.keepView] - Leaves the camera where it is, even when the theme
     *   declares a view
     * @param {boolean} [options.quiet] - Shows no message once the theme is applied
     * @returns {Promise<void>}
     */
    applyTheme(
        this: ThemeApplierModule,
        theme: ThemeConfig,
        options: ApplyThemeOptions = {}
    ): Promise<void> {
        if (!this._pendingLayerConfigs) {
            this._init();
        }
        _showLegendOverlay();

        if (!theme || !theme.id) {
            return Promise.reject(new Error("Invalid theme"));
        }
        if (!GeoJSONCore || !LayerManager) {
            return Promise.reject(new Error("GeoJSON or LayerManager modules not available"));
        }

        _dispatchCustomEvent("geoleaf:theme:applying", {
            themeId: theme.id,
            themeName: theme.name || theme.label || theme.id,
        });

        return this._applyThemeLayers(theme, options);
    },

    _applyThemeLayers(
        this: ThemeApplierModule,
        theme: ThemeConfig,
        options: ApplyThemeOptions
    ): Promise<void> {
        // Before the layers: one loaded by extent must ask for the area the theme frames.
        if (options.keepView !== true) frameThemeView(theme.view);
        this._hideAllLayers();

        const layerConfigs = theme.layers || [];
        const profileConfig = _Config?.Profile?.getActiveProfileConfig();
        const perfConfig: { themeBatchSize?: number } = profileConfig?.performance || {};
        const visibleLayers = layerConfigs.filter((cfg: ThemeLayerConfig) => cfg.visible !== false);
        // 🔻 Default raised from 3 to 6 on 07/08/2026, to match the loader's Phase 1 cap
        // (`PHASE1_BATCH_SIZE`). ⚠️ This is the SECOND cap on the reveal path and the roadmap
        // counted only the first: `_loadLayersInBatches` re-serialises the very same layers the
        // loader just finished, immediately before `geoleaf:theme:applied` fires. Leaving this
        // one at 3 would have kept a bottleneck of 3 right behind a loader freed to 6, and the
        // measured gain would have fallen short of the announced one for no visible reason.
        // An explicit `performance.themeBatchSize` still wins — no profile in this repo sets it.
        const BATCH_SIZE = perfConfig.themeBatchSize || 6;
        const self = this;

        this._wantedLayerIds = new Set(visibleLayers.flatMap((cfg) => cfg.id ?? []));
        const onLate = (layerId?: string): void => {
            _syncAfterLayers(this);
            if (layerId !== undefined) announceLayerFailures([layerId]);
        };

        return _loadLayersInBatches(
            visibleLayers,
            BATCH_SIZE,
            (cfg) => this._applyLayerConfig(cfg),
            onLate
        )
            .then(() => {
                _updateLoadingProgress(98);
                return Promise.resolve();
            })
            .then(() => {
                _updateLoadingProgress(99);
                self._currentThemeId = theme.id;
                _syncAfterLayers(self);
                const asked = visibleLayers.flatMap((cfg) => cfg.id ?? []);
                const didSayFailures = announceLayerFailures(asked);
                _dispatchCustomEvent("geoleaf:theme:applied", {
                    themeId: theme.id,
                    themeName: theme.name || theme.label || theme.id,
                    layerCount:
                        asked.filter((id) => !isLayerEmpty(id)).length -
                        countLayerFailures(asked) -
                        countLateLoads(asked),
                    failuresSaid: didSayFailures,
                    quiet: options.quiet === true,
                    totalLayersInTheme: layerConfigs.length,
                    timestamp: new Date().toISOString(),
                });
            })
            .catch((err: unknown) => {
                throw err;
            })
            .finally(() => {
                _hideLegendOverlay();
            });
    },

    /**
     * Retrieves the ID of the theme currentlement active
     * @returns {string|null}
     */
    getCurrentThemeId(this: ThemeApplierModule): string | null {
        return this._currentThemeId;
    },
};

// The full module shape is assembled across deferred/visibility/ui-sync, which
// attach the remaining members onto this binding; cast to the complete type.
const _ThemeApplierTyped = _ThemeApplier as unknown as ThemeApplierModule;

export { _ThemeApplierTyped as ThemeApplierCore };
