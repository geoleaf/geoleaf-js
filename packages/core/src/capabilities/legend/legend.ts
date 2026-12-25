/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Legend capability — the runtime singleton behind `GeoLeaf.Legend`.
 *
 * Multi-layer cartographic legend manager: it holds the layer registry, generates each
 * layer's entries from its style file, and drives the accordion control.
 *
 * **This is the implementation, not the facade.** It used to BE
 * `capabilities/legend/public-api.ts` — 546 lines of module state (`_map`, `_control`,
 * three timers), `fetch()` and DOM manipulation, under a name that promised a thin
 * surface. That mislabelling had a structural consequence: `lifecycle.ts` had to import
 * `Legend` from `public-api.js`, making it the ONLY capability whose lifecycle depended
 * on its own public API instead of the other way round (verified by grep across
 * `capabilities/*\/lifecycle.ts`). The runtime now lives here, next to
 * `labels/labels.ts` and `geolocation/geolocation.ts`; `public-api.ts` is the thin
 * re-export `api/geoleaf.legend.ts` publishes, and `lifecycle.ts` imports THIS file.
 */

import { Log } from "../../utils/log/index.js";
import { styleDocumentStore } from "../../utils/loaders/style-cache.js";
import { ensureGeoLeaf } from "../../utils/general/geoleaf-global.js";
import { normalizeProfilesBasePath } from "../../utils/general/profiles-base-path.js";
import {
    ensureProfileSpriteInjectedSync,
    isProfileSpriteReady,
} from "../../utils/loaders/profile-sprite-loader.js";
import { getLegendConfig } from "./config.js";
import { getLabel } from "../../utils/i18n/i18n.js";
import { LEGEND_TAXONOMY_REF } from "./constants.js";
import { getTaxonomyConfig } from "../taxonomy/config.js";
import { resolveFeatureEntry, resolveLayerBinding } from "../taxonomy/resolver.js";
import type { TaxonomyConfig } from "../taxonomy/types.js";
import { rasterLegendData } from "./legend-raster.js";
import { rescaleProportionalLegend } from "./legend-proportional.js";
import { fieldLabelsOf, legendIndicators } from "./legend-indicator.js";
import { dispatchGeoLeafEvent } from "../../kernel/events/index.js";
import {
    resolvedClasses,
    resolvedProportional,
    isValueMissing,
    withMissingValuesRule,
    followLayerDecorations,
    isLayerEmpty,
    layerDecorations,
} from "../../kernel/shared/index.js";
import { Layers } from "../../api/geoleaf.layers.js";
import type { DrawnLayer } from "./legend-drawn.js";
import {
    hideLoadingOverlay as _hideLoadingOverlay,
    resetOverlay as _resetOverlay,
    showLoadingOverlay as _showLoadingOverlay,
} from "./legend-overlay.js";
import type { LegendControlLike, LegendData } from "./types.js";
import { forgetOpenLegendEntries, isLegendEntryOpen } from "./legend-open-entries.js";
import { geometryFamily, layerGeometry } from "../../kernel/config/index.js";
import { errorMessage, errorName } from "../../utils/errors/error-message.js";
import { asObject } from "../../utils/general/type-guards.js";

// The global `GeoLeaf` namespace shape is declared canonically in `src/global.d.ts`.
// `ensureGeoLeaf()` returns it (creating an empty namespace if boot has not yet
// populated it), preserving the previous `_getGeoLeaf()` non-null contract.
const _getGeoLeaf = ensureGeoLeaf;

interface LegendInitOptions {
    position?: string;
    collapsible?: boolean;
    collapsed?: boolean;
    title?: string;
}

interface ProfileConfig {
    id?: string;
    /**
     * The layers as the profile declares them. A bundled profile carries each layer's whole
     * definition here — `attributes` and `plugin` among it.
     */
    layers?: ({ id: string; configFile?: string } & LayerConfigForLegend)[];
}

interface LayerInfo {
    label: string;
    /** Whether the map draws this layer's icons (`showIconsOnMap`). */
    hasMapIcons?: boolean;
    styleId: string | null;
    legendData: LegendData | null;
    visible: boolean;
    order: number;
    geometryType: string;
    configFile?: string;
    /** The style the legend was drawn from, kept to draw it again when the layer changes. */
    styleData?: Record<string, unknown>;
    /** The labels the layer declares for its fields: what a legend section names its indicator with. */
    fieldLabels?: Record<string, string>;
}

let _map: unknown = null;
let _control: LegendControlLike | null = null;
/**
 * Whether `geoleaf:legend:ready` went out in this lifecycle. `removeLegend()` drops the control
 * and a later rebuild mounts a new one: the signal is the lifecycle's, not the control's (LG-13).
 * Cleared by `_reset()` only.
 */
let _readyEmitted = false;
let _options: LegendInitOptions = {};
let _profileConfig: ProfileConfig | null = null;
/** What a layer without a binding of its own is drawn from — see {@link _layerTaxonomy}. */
let _taxonomyData: Record<string, unknown> | null = null;
/** The profile's `modules.taxonomy` block, read with it. */
let _taxonomyConfig: TaxonomyConfig = { enabled: true };

let _rebuildTimer: ReturnType<typeof setTimeout> | null = null;
const REBUILD_DEBOUNCE_MS = 150;

/**
 * Reads the legend control's live container for the overlay module. A resolver, not
 * the element: the overlay's auto-hide fires up to 12 s later, by which time
 * `_control` may have been replaced or nulled by `_reset()`.
 */
const _resolveContainer = (): HTMLElement | undefined => _control?._container;

/**
 * Pending "the sprite was missing, re-render once it lands" retry (see
 * {@link _updateLegendContent}). Held in a slot for the same reason as `_rebuildTimer`
 * above and the overlay's own deadline (`legend-overlay.ts`): `_reset()` must be able to
 * cancel every one of them. Left untracked, a destroy inside the
 * retry window let the callback rebuild a torn-down module — or, worse on the recreate
 * path, rebuild the NEXT instance from the previous one's closure.
 */
let _spriteRetryTimer: ReturnType<typeof setTimeout> | null = null;
const SPRITE_RETRY_MS = 2000;

/**
 * Cancellation handle for the style `fetch`es in flight (see {@link LegendModule.loadLayerLegend}).
 *
 * 🛑 FOURTH THING `_reset()` MUST CANCEL, AND FOR THE SAME MOTIVE AS THE OTHER THREE.
 * The three timers above are held in a slot because a `destroy` landing in their window
 * let the callback **rebuild a dismantled module** — or, worse on the recreation path,
 * rebuild the NEXT instance from the previous one's closure. A style request in flight
 * is exactly the same object: its continuation calls `_applyStyleToLegend`, **which
 * writes into the DOM**. The call site's `.catch()` covers network and HTTP failure; it
 * does not cover the target's disappearance.
 *
 * 🛑 ONE CONTROLLER FOR THE WHOLE MODULE, AND THAT IS NOT A SIMPLIFICATION. A
 * per-call controller would cancel the PREVIOUS request when the next one starts — yet
 * two different layers each load their style and both are wanted. What we want to
 * cancel is not "the request before", it is **everything in flight when the module
 * leaves**. Its scope is therefore the module's, like the three slots above.
 *
 * ⚠️ Created LAZILY: building it at import would set an object the first `_reset()`
 * abandons without any request ever having used it.
 */
let _styleFetchController: AbortController | null = null;

/** Returns the style-request signal, creating the controller on first need. */
function _styleFetchSignal(): AbortSignal | undefined {
    if (typeof AbortController !== "function") return undefined;
    _styleFetchController ??= new AbortController();
    return _styleFetchController.signal;
}

const _allLayers = new Map<string, LayerInfo>();

/**
 * The legend symbol's family for a declared geometry, read from the kernel's family table.
 *
 * It was three comparisons here, and every other spelling the layer schema admits —
 * `multipolygon`, `multiline`, `fill-extrusion` — was drawn as a point. A kind that names no
 * single family (`mixed`, an unknown token) keeps the point symbol.
 */
function _normalizeGeometryType(rawGeometry: string | undefined): string {
    return geometryFamily(rawGeometry) ?? "point";
}

/** The `zoomend` handler that redraws the circles whose size follows the zoom, while bound. */
let _zoomHandler: (() => void) | null = null;

type ZoomableMap = {
    getZoom?: () => number;
    on?: (event: string, handler: () => void) => void;
    off?: (event: string, handler: () => void) => void;
};

/** The map's zoom, or `undefined` when the map gives none. */
function _mapZoom(): number | undefined {
    const zoom = (_map as ZoomableMap | null)?.getZoom?.();
    return typeof zoom === "number" && Number.isFinite(zoom) ? zoom : undefined;
}

/**
 * Proportional circles may follow the zoom (`radiusByZoom`): at the end of every zoom their
 * legend circles are redrawn at the map's new zoom — a legend drawn once would tell another
 * size than the map from the first zoom on. Legends without such circles change nothing.
 */
function _attachZoomListener(): void {
    const map = _map as ZoomableMap | null;
    if (_zoomHandler || typeof map?.on !== "function") return;
    _zoomHandler = () => {
        const zoom = _mapZoom();
        if (zoom === undefined) return;
        let changed = false;
        _allLayers.forEach((data) => {
            if (data.legendData && rescaleProportionalLegend(data.legendData, zoom)) changed = true;
        });
        if (changed) _scheduleRebuild();
    };
    map.on("zoomend", _zoomHandler);
}

function _detachZoomListener(): void {
    const map = _map as ZoomableMap | null;
    if (_zoomHandler && typeof map?.off === "function") map.off("zoomend", _zoomHandler);
    _zoomHandler = null;
}

function _scheduleRebuild(): void {
    if (_rebuildTimer) {
        clearTimeout(_rebuildTimer);
    }
    _rebuildTimer = setTimeout(() => {
        _rebuildTimer = null;
        LegendModule._rebuildDisplay();
    }, REBUILD_DEBOUNCE_MS);
}

interface LayerConfigForLegend {
    label?: string;
    geometryType?: string;
    geometry?: string;
    _profileId?: string;
    _layerDirectory?: string;
    styles?: { directory?: string; available?: { id: string; file?: string }[]; default?: string };
    showIconsOnMap?: boolean;
    attributes?: { fields?: { field?: unknown; label?: unknown }[] };
    /** Id of the plugin that draws the layer, when one does. */
    plugin?: string;
}

/**
 * The layer's own declaration in the active profile, or `undefined`.
 *
 * What `loadLayerLegend` receives is not always the whole definition: at boot it is the
 * projection the layer manager lists its rows from, which carries neither `attributes` nor
 * `plugin`. Both are read from the declaration when the caller's config has none — measured,
 * a legend titled its circles with the raw field name until a theme switch handed over the
 * loaded layer's full definition.
 */
function _declaredLayer(layerId: string): LayerConfigForLegend | undefined {
    return _profileConfig?.layers?.find((layer) => layer.id === layerId);
}

/**
 * Whether a layer is drawn by a plugin and declares no style: the plugin draws it its own way
 * (a decoded image, for one), no style file was ever to be written, and the legend has nothing
 * to read. Such a layer gets no entry and no warning — like a raster layer that names no legend
 * image. A plugin-drawn layer that does declare `styles` is read like any other.
 *
 * @param layerConfig - The config the legend was asked with.
 * @param declared - The layer's declaration in the profile, when it has one.
 */
function _isUnstyledPluginLayer(
    layerConfig: LayerConfigForLegend,
    declared: LayerConfigForLegend | undefined
): boolean {
    const plugin = layerConfig.plugin ?? declared?.plugin;
    return typeof plugin === "string" && plugin !== "" && !layerConfig.styles;
}

/** Says that a layer has no style to draw a legend from — a warning, unless a plugin draws it. */
function _reportNoStyle(
    layerId: string,
    layerConfig: LayerConfigForLegend,
    declared: LayerConfigForLegend | undefined
): void {
    if (_isUnstyledPluginLayer(layerConfig, declared)) {
        Log.debug(`[Legend] Layer ${layerId} is drawn by a plugin, without a style`);
        return;
    }
    Log.warn(`[Legend] Style configuration missing for ${layerId}`);
}

/**
 * The layer's field labels: those of the config the legend was asked with, else — when that
 * config carries no `attributes` — those of the layer's declaration in the profile.
 */
function _fieldLabels(
    layerConfig: LayerConfigForLegend,
    declared: LayerConfigForLegend | undefined
): Record<string, string> {
    return fieldLabelsOf(layerConfig.attributes ? layerConfig : (declared ?? layerConfig));
}

function _resolveProfileConfig(Config: GeoLeafGlobal["Config"]): ProfileConfig | null {
    if (!Config) return null;
    if (typeof Config.getActiveProfile === "function") {
        return Config.getActiveProfile();
    }
    const allConfig = Config.getAll() as { id?: string; layers?: unknown[] };
    return {
        id: allConfig.id ?? (Config.get("id") as string),
        layers: ((allConfig.layers ?? Config.get("layers")) as ProfileConfig["layers"]) ?? [],
    };
}

function _ensureLegendControl(): void {
    if (_control) return;
    const ControlFactory = _getGeoLeaf()._LegendControl?.create;
    if (ControlFactory) {
        _control = ControlFactory(_options) as LegendControlLike | null;
        // Use the control's own addTo(map) instead of map.addControl(ctrl)
        if (_control && typeof _control.addTo === "function") {
            _control.addTo(_map);
            // S10 F2: signal the legend control is mounted — once per lifecycle. Returning
            // early when `_control` exists was not enough: `removeLegend()` clears it.
            if (!_readyEmitted) {
                _readyEmitted = true;
                dispatchGeoLeafEvent("geoleaf:legend:ready", {
                    ...(_options.position !== undefined && { position: _options.position }),
                    layerCount: _allLayers.size,
                });
            }
        }
    }
}

function _updateLegendContent(
    ctrl: NonNullable<typeof _control>,
    self: { _rebuildDisplay: () => void }
): void {
    const visibilityManager = _getGeoLeaf()._LayerVisibilityManager;
    const legendsArray: {
        layerId: string;
        label: string;
        collapsed: boolean;
        order: number;
        visible: boolean;
        sections: LegendData["sections"];
    }[] = [];

    _allLayers.forEach((data, layerId) => {
        if (!data.legendData) return;
        // A style without a rule nor a `legend` block generates sections with nothing in
        // them: the layer would get an accordion that opens on nothing.
        const sections = data.legendData.sections ?? [];
        if (!sections.some((section) => (section.items?.length ?? 0) > 0)) return;
        const visState =
            typeof visibilityManager?.getVisibilityState === "function"
                ? visibilityManager.getVisibilityState(layerId)
                : null;
        const isVisible = visState?.current ?? data.visible;
        if (!isVisible) return;
        legendsArray.push({
            layerId,
            label: data.label,
            collapsed: !isLegendEntryOpen(layerId),
            order: data.order,
            visible: true,
            sections,
        });
    });

    legendsArray.sort((a, b) => a.order - b.order);
    ctrl.updateMultiLayerContent!(legendsArray);

    const hasIcons = legendsArray.some((legend) =>
        legend.sections.some((section) =>
            section.items?.some((item) => (item as { icon?: string }).icon)
        )
    );
    if (hasIcons && !isProfileSpriteReady()) {
        Log.info("[Legend] Icons detected but sprite missing - scheduling retry");
        // One retry in flight at a time: a burst of content updates must not queue one
        // callback per update, and the slot is what `_reset()` cancels.
        if (_spriteRetryTimer) clearTimeout(_spriteRetryTimer);
        _spriteRetryTimer = setTimeout(() => {
            _spriteRetryTimer = null;
            if (isProfileSpriteReady()) {
                Log.info("[Legend] Sprite available - re-rendering legend");
                self._rebuildDisplay();
            }
        }, SPRITE_RETRY_MS);
    }
}

function _resolveStyleFilePath(
    profileId: string | undefined,
    layerDir: string | undefined,
    layerConfig: LayerConfigForLegend,
    styleId: string
): string | null {
    if (!layerConfig.styles?.directory) return null;
    const stylesDir = layerConfig.styles.directory;
    const styleFile =
        layerConfig.styles.available?.find((s) => s.id === styleId)?.file ??
        layerConfig.styles.default;
    const Config = _getGeoLeaf().Config;
    const dataCfg = Config?.get
        ? (Config.get("data") as { profilesBasePath?: string } | null)
        : null;
    const profilesBasePath = normalizeProfilesBasePath(dataCfg?.profilesBasePath, "profiles");
    return `${profilesBasePath}/${profileId}/${layerDir}/${stylesDir}/${styleFile}`;
}

function _resolveLayerGeometryType(
    layerId: string,
    layerConfig: LayerConfigForLegend,
    layerInfo: LayerInfo
): string {
    // `||` (not `??`): layerInfo.geometryType is initialised to "" (empty string, not
    // nullish), so `??` would stop there and yield "" → normalised to "point". `||`
    // falls through the empty string to the real geometry / the final "point" default.
    // ⚠️ The `geometry`/`geometryType` alias resolution now lives in `layerGeometry`,
    // no longer here: it was hand-written on 3 sites and ABSENT on 4 others.
    // Undeclared, the geometry is the one of the features the layer holds: a line drawn as a
    // disc in the legend named nothing seen on the map.
    const declared = layerGeometry(layerConfig) || layerGeometry(_declaredLayer(layerId));
    const raw = declared || _loadedGeometry(layerId) || layerInfo.geometryType || "point";
    return _normalizeGeometryType(raw);
}

/** The geometry of a loaded layer's features, or `undefined` before it holds any. */
function _loadedGeometry(layerId: string): string | undefined {
    return Layers.getFeatures(layerId).find((feature) => feature.geometry)?.geometry.type;
}

/**
 * A graduated style's document carries a `classes` block, not the rules computed from it on the
 * layer's values: the legend draws the last resolution the kernel kept, and titles its section
 * with the indicator and the method (« Share of walkers (%) — Quantiles, 5 classes »), or the
 * method alone when nothing names the indicator. Before the layer resolved it, the document is
 * drawn as it is. Its `proportional` block, if any, is put on its resolved scale the same way,
 * and its indicator is named beside it.
 */
function _withResolvedClasses(
    layerId: string,
    styleData: Record<string, unknown>,
    fieldLabels: Record<string, string> = {}
): Record<string, unknown> {
    const indicators = legendIndicators(styleData, fieldLabels);
    const scaled = _withResolvedProportional(layerId, styleData);
    const withScale =
        indicators.proportional !== undefined && scaled.proportional !== undefined
            ? { ...scaled, legendProportionalLabel: indicators.proportional }
            : scaled;
    if (withScale.classes === undefined) return withMissingValuesRule(layerId, withScale);
    const resolved = resolvedClasses(layerId, withScale.classes);
    if (!resolved) return withScale;
    const title =
        // Nothing classified, no method to name: the indicator stands alone.
        [indicators.classes, resolved.title].filter(Boolean).join(" — ");
    return { ...withScale, styleRules: resolved.rules, legendSectionTitle: title };
}

/**
 * Proportional symbols are drawn on the scale the layer resolved them on — the largest value
 * it loaded, unless declared: the document's block is replaced by that resolution, and left
 * out until the layer has made one. A measure that could not be read is marked, not scaled.
 */
function _withResolvedProportional(
    layerId: string,
    styleData: Record<string, unknown>
): Record<string, unknown> {
    if (styleData.proportional === undefined) return styleData;
    const { proportional, ...rest } = styleData;
    if (isValueMissing(layerId, asObject(proportional)?.["field"]))
        return { ...styleData, isProportionalMissing: true };
    const resolved = resolvedProportional(layerId, proportional);
    return resolved ? { ...rest, proportional: resolved } : rest;
}

/**
 * The taxonomy one layer's icons are drawn from: the one the profile binds to it
 * (`modules.taxonomy.layers.<id>.use`), else {@link LEGEND_TAXONOMY_REF}.
 *
 * The columns the binding reads go along when the map draws the layer's icons: a rule testing
 * one is then given the icon its markers carry. A layer drawn as plain discs keeps discs here.
 */
function _layerTaxonomy(layerId: string, hasMapIcons: boolean): Record<string, unknown> | null {
    if (!_taxonomyData || _taxonomyConfig.enabled === false) return _taxonomyData;
    const bound = resolveLayerBinding(_taxonomyConfig, layerId);
    if (!bound) return _taxonomyData;
    const { def, categoryField, subCategoryField } = bound;
    return {
        ..._taxonomyData,
        categories: def.categories,
        fieldMappings: def.fieldMappings ?? {},
        ...(hasMapIcons && { categoryField, subCategoryField }),
    };
}

/** The layer as the map draws it: its features, and the categories their markers resolve. */
function _drawnLayer(layerId: string, hasMapIcons: boolean): DrawnLayer {
    const icons = _taxonomyConfig.icons;
    const isBound =
        _taxonomyConfig.enabled !== false && resolveLayerBinding(_taxonomyConfig, layerId) !== null;
    return {
        features: Layers.getFeatures(layerId),
        hasIcons: hasMapIcons && icons?.showOnMap !== false,
        ...(icons?.defaultIcon !== undefined && { defaultIcon: icons.defaultIcon }),
        ...(isBound && {
            entryOf: ({ properties }) =>
                resolveFeatureEntry(_taxonomyConfig, layerId, { properties: properties ?? null }),
        }),
    };
}

/** Draws again the legend of a layer whose features, or whose decorations, changed. */
function _redrawLayer(layerId: string): void {
    const info = _allLayers.get(layerId);
    if (!info?.styleData) return;
    const kind = _loadedGeometry(layerId);
    if (kind && !layerGeometry(_declaredLayer(layerId))) {
        info.geometryType = _normalizeGeometryType(kind);
    }
    _applyStyleToLegend(layerId, info, info.styleData);
}

/** `geoleaf:layer:updated` — a layer that was empty, or becomes so, enters or leaves the legend. */
function _onLayerUpdated(event: Event): void {
    const layerId = event instanceof CustomEvent ? asObject(event.detail)?.["layerId"] : null;
    if (typeof layerId !== "string") return;
    const info = _allLayers.get(layerId);
    if (!info?.styleData) return;
    if ((info.legendData === null) !== isLayerEmpty(layerId)) _redrawLayer(layerId);
}

function _applyStyleToLegend(
    layerId: string,
    layerInfo: LayerInfo,
    styleData: Record<string, unknown>
): void {
    const GeoLeaf = _getGeoLeaf();
    const Generator = GeoLeaf._LegendGenerator;
    if (!Generator) {
        Log.error("[Legend] LegendGenerator unavailable");
        return;
    }

    layerInfo.styleData = styleData;
    if (isLayerEmpty(layerId)) {
        layerInfo.legendData = null;
        _scheduleRebuild();
        return;
    }

    // D2: the former POI-shared style bridge here was inert (it reassigned a global
    // the generator's static import never observed) — so the legend used the
    // profile-global default. Call the generator directly (identical behaviour).
    const legendData = Generator.generateLegendFromStyle(
        _withResolvedClasses(layerId, styleData, layerInfo.fieldLabels),
        layerInfo.geometryType,
        _layerTaxonomy(layerId, layerInfo.hasMapIcons === true),
        _drawnLayer(layerId, layerInfo.hasMapIcons === true)
    ) as LegendData | null;

    if (!legendData) return;
    // The entry already bears the layer's name: a section repeating it says nothing.
    for (const section of legendData.sections) {
        if (section.title === layerInfo.label) section.title = "";
    }
    const decorations = layerDecorations(layerId);
    if (decorations.length > 0) {
        const items = decorations.map((item, order) => ({ ...item, order, isDecoration: true }));
        legendData.sections.push({ title: "", items });
    }
    const zoom = _mapZoom();
    if (zoom !== undefined) rescaleProportionalLegend(legendData, zoom);
    _setLegendData(layerId, layerInfo, legendData);
}

function _setLegendData(layerId: string, layerInfo: LayerInfo, legendData: LegendData): void {
    layerInfo.legendData = legendData;
    _allLayers.set(layerId, layerInfo);
    Log.debug(`[Legend] Legend generated for ${layerId}`);
    _scheduleRebuild();
}

const LegendModule = {
    /**
     * Mounts the legend control on a map.
     *
     * Options are layered: the defaults from `modules.legend` in the profile, then anything
     * passed here — explicit options always win. Without a core `Config` on the namespace
     * (a standalone or embedded boot) the defaults are used directly.
     *
     * @param mapInstance - The MapLibre map; a falsy value logs an error and returns `false`.
     * @param options - Position, title and collapsed state, overriding the profile config.
     * @returns `true` when the control was mounted.
     *
     * @example
     * ```js
     * import * as maplibregl from "maplibre-gl";
     * const map = new maplibregl.Map({ container: "map", style: "..." });
     * GeoLeaf.Legend.init(map);
     *
     * // With options
     * GeoLeaf.Legend.init(map, {
     *     position: "bottomright",
     *     collapsed: false,
     *     title: "Légende des couches",
     * });
     * ```
     */
    init(mapInstance: unknown, options?: LegendInitOptions): boolean {
        if (!mapInstance) {
            Log.error("[Legend] MapLibre map instance required to initialize Legend");
            return false;
        }

        _map = mapInstance;
        _attachZoomListener();
        followLayerDecorations(_redrawLayer);
        if (typeof document !== "undefined") {
            document.addEventListener("geoleaf:layer:updated", _onLayerUpdated);
        }

        const Config = _getGeoLeaf().Config;
        if (Config && typeof Config.get === "function") {
            // S10 F2: options read from `modules.legend` (merged over defaults by the
            // reader), replacing the former `legendConfig` block. `collapsible` stays a
            // fixed control constant. Explicit `options` (if any) still win.
            const legendCfg = getLegendConfig();
            _options = Object.assign(
                {
                    position: legendCfg.position,
                    collapsible: true,
                    collapsed: legendCfg.collapsedByDefault,
                    title: legendCfg.title,
                },
                options ?? {}
            );
            _profileConfig = _resolveProfileConfig(Config);
        } else {
            // No core Config on the namespace — a standalone/embedded boot. The defaults
            // are duplicated here on purpose (the reader lives behind Config), but the
            // TITLE must not be: it was the English literal "Legend" while the interface
            // is French, the same defect once fixed on the Config path. Both paths
            // now ask the dictionary.
            _options = Object.assign(
                {
                    position: "bottomleft",
                    collapsible: true,
                    collapsed: false,
                    title: getLabel("ui.legend.title"),
                },
                options ?? {}
            );
        }

        this._loadTaxonomy();
        this._initializeAllLayers();

        Log.info("[Legend] Legend module initialized with automatic generation from styles");
        return true;
    },

    _loadTaxonomy(): void {
        // F5: taxonomy read from the in-core taxonomy capability (`GeoLeaf.Taxonomy`,
        // the named taxonomy under `modules.taxonomy`) — no longer the
        // legacy core taxonomy carried on `_profileConfig.taxonomy`. `symbolPrefix`
        // comes from the same `modules.taxonomy.icons` block; the categories carry
        // their icon under `svgId`.
        const GeoLeaf = _getGeoLeaf();
        const Taxonomy = GeoLeaf.Taxonomy;
        if (!Taxonomy || typeof Taxonomy.getCategories !== "function") {
            _taxonomyData = null;
            return;
        }
        // A profile without a taxonomy block reads `undefined` here, even when the bundle embeds
        // the taxonomy capability: the legend must still initialise every layer.
        _taxonomyConfig = getTaxonomyConfig();
        _taxonomyData = {
            categories: Taxonomy.getCategories(LEGEND_TAXONOMY_REF),
            fieldMappings: Taxonomy.getFieldMappings?.(LEGEND_TAXONOMY_REF) ?? {},
            icons: { symbolPrefix: _taxonomyConfig.icons?.symbolPrefix ?? "" },
        };
        Log.debug(`[Legend] Taxonomy read from capability (${LEGEND_TAXONOMY_REF})`);
    },

    _initializeAllLayers(): void {
        if (!_profileConfig?.layers?.length) {
            Log.warn("[Legend] No layer defined in the profile");
            return;
        }

        _profileConfig.layers.forEach((layerDef, index) => {
            const existing = _allLayers.get(layerDef.id);
            if (existing) {
                // Preserve entry already populated by the theme applier
                // (legendData, visible, label, etc.) — only refresh order.
                existing.order = index + 1;
                if (!existing.configFile && layerDef.configFile) {
                    existing.configFile = layerDef.configFile;
                }
                return;
            }
            _allLayers.set(layerDef.id, {
                label: layerDef.id,
                styleId: null,
                legendData: null,
                visible: false,
                order: index + 1,
                geometryType: "",
                ...(layerDef.configFile !== undefined && { configFile: layerDef.configFile }),
            });
        });

        Log.debug(`[Legend] ${_allLayers.size} layer(s) initialized`);
    },

    /**
     * Loads and renders one layer's legend entries.
     *
     * Normally driven by the GeoJSON module as layers come up; calling it directly is the
     * advanced path, for a legend that must be refreshed outside the usual load.
     *
     * @param layerId - Layer whose legend is being loaded.
     * @param styleId - Style whose legend file to read, e.g. `"default"`.
     * @param layerConfig - The layer's config, source of the legend file location. What it does
     *   not carry of the layer's field labels (`attributes`) and of its `plugin` is read from
     *   the layer's declaration in the active profile. A layer a plugin draws without a style
     *   gets no entry, and no warning.
     *
     * @example
     * ```js
     * // Normally called internally by the GeoJSON module.
     * // For advanced manual use:
     * GeoLeaf.Legend.loadLayerLegend("parcs", "default", layerConfig);
     * ```
     */
    loadLayerLegend(layerId: string, styleId: string, layerConfig: LayerConfigForLegend): void {
        if (!_map) {
            // Silent when the legend is explicitly disabled — module is intentionally not initialized
            if (getLegendConfig().enabled !== false) {
                Log.warn("[Legend] Module not initialized");
            }
            return;
        }

        const layerInfo = _allLayers.get(layerId);
        if (!layerInfo) {
            Log.warn(`[Legend] Layer ${layerId} not found in profile`);
            return;
        }

        // Sprite injection goes through the neutral loader (utils/loaders/
        // profile-sprite-loader), never the MapLibre adapter: legend is fully
        // engine-decoupled and the boundary is ESLint-guarded.
        void ensureProfileSpriteInjectedSync();
        Log.debug(`[Legend] SVG sprite requested for layer ${layerId}`);

        layerInfo.label = layerConfig.label ?? layerId;
        const declared = _declaredLayer(layerId);
        layerInfo.fieldLabels = _fieldLabels(layerConfig, declared);
        layerInfo.hasMapIcons = (layerConfig.showIconsOnMap ?? declared?.showIconsOnMap) === true;
        // A raster layer has no style: its legend is an image, or nothing.
        const rasterLegend = rasterLegendData(layerConfig, layerInfo.label);
        if (rasterLegend !== undefined) {
            layerInfo.geometryType = "raster";
            if (rasterLegend) _setLegendData(layerId, layerInfo, rasterLegend);
            return;
        }
        layerInfo.geometryType = _resolveLayerGeometryType(layerId, layerConfig, layerInfo);
        layerInfo.styleId = styleId;

        const profileId = layerConfig._profileId ?? _profileConfig?.id;
        const layerDir = layerConfig._layerDirectory ?? `layers/${layerId}`;
        const stylePath = _resolveStyleFilePath(profileId, layerDir, layerConfig, styleId);

        if (!stylePath) {
            _reportNoStyle(layerId, layerConfig, declared);
            return;
        }

        // Is the document already here? The profile bundle carries them, and this path
        // is the SECOND load of the same style at boot — the first goes through
        // `loadAndValidateStyle`. Consulting the store removes the request without
        // changing the lifecycle at all.
        //
        // 🛑 THE `fetch` STAYS, AND THAT IS NOT SOFT CAUTION. Converging onto
        // `loadAndValidateStyle` would lose two things this path carries and the other
        // does not: the `AbortSignal` (that signature accepts none) and the micro-task
        // guard below. The price would be a DOM write after teardown — invisible to
        // `ci:local`, and already guarded by a test. Converging first requires adding
        // an optional `signal` to the loader: that is a separate batch.
        const seededKey = `${profileId}:${layerId}:${styleId}`;
        if (styleDocumentStore.has(seededKey)) {
            Log.debug(`[Legend] Style served from the profile bundle: ${seededKey}`);
            _applyStyleToLegend(
                layerId,
                layerInfo,
                styleDocumentStore.get(seededKey) as Record<string, unknown>
            );
            return;
        }

        Log.debug(`[Legend] Loading style: ${stylePath}`);

        const signal = _styleFetchSignal();
        fetch(stylePath, signal ? { signal } : undefined)
            .then((response) => {
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                return response.json();
            })
            .then((styleData: Record<string, unknown>) => {
                // 🛑 SECOND GUARD, AND IT IS NOT REDUNDANT WITH THE SIGNAL. `abort()`
                // rejects the request, but a response already received at teardown time
                // has its continuation ALREADY SCHEDULED: the micro-task will run after
                // `_reset()`, and write into a DOM that is no longer there. The signal
                // closes the network window, this test closes the micro-task window.
                if (signal?.aborted) return;
                _applyStyleToLegend(layerId, layerInfo, styleData);
            })
            .catch((err: unknown) => {
                // A cancellation is not a load failure: logging it as one would show a
                // warning on every normal teardown.
                if (errorName(err) === "AbortError") return;
                Log.warn(`[Legend] Failed to load style: ${errorMessage(err)}`);
            });
    },

    /**
     * Shows or hides one layer's block **within the legend**.
     *
     * ⚠️ This is a legend-display concern only: it does not touch the map layer itself. Use
     * the layer manager to change what is actually drawn.
     *
     * @param layerId - Layer whose legend block is toggled.
     * @param visible - `true` to show the block.
     *
     * @example
     * ```js
     * // Hide the "parcs" layer in the legend
     * GeoLeaf.Legend.setLayerVisibility("parcs", false);
     *
     * // Show the "zones" layer in the legend
     * GeoLeaf.Legend.setLayerVisibility("zones", true);
     * ```
     */
    setLayerVisibility(layerId: string, visible: boolean): void {
        const layerInfo = _allLayers.get(layerId);
        if (layerInfo) {
            layerInfo.visible = visible;
            _allLayers.set(layerId, layerInfo);
            _scheduleRebuild();
            Log.debug(`[Legend] Visibility of ${layerId}: ${visible}`);
        }
    },

    _rebuildDisplay(): void {
        if (!_map) return;

        if (_allLayers.size === 0) {
            if (_control && _map) {
                if (typeof _control.remove === "function") {
                    _control.remove();
                }
                _control = null;
            }
            return;
        }

        _ensureLegendControl();

        if (_control?.updateMultiLayerContent) {
            _updateLegendContent(_control, this);
        }
    },

    toggleAccordion(_layerId: string): void {
        // Managed visually by the renderer
    },

    /**
     * Every layer the legend currently tracks, keyed by layer id.
     *
     * @returns A `Map` — iterate with `forEach((info, layerId) => …)`, not as an array.
     *
     * @example
     * ```js
     * const layers = GeoLeaf.Legend.getAllLayers();
     * layers.forEach((info, layerId) => {
     *     console.log(layerId, info.visible, info.label);
     * });
     * ```
     */
    getAllLayers(): Map<string, LayerInfo> {
        return _allLayers;
    },

    /**
     * Hides the legend control, keeping it mounted and its state intact.
     *
     * The reversible counterpart of {@link LegendModule.removeLegend}.
     *
     * @example
     * ```js
     * GeoLeaf.Legend.hideLegend();
     * ```
     */
    hideLegend(): void {
        if (_control?.hide) {
            _control.hide();
        }
    },

    /**
     * Removes the legend control from the map entirely.
     *
     * ⚠️ Unlike {@link LegendModule.hideLegend}, this tears the control down —
     * {@link LegendModule.init} must run again to bring it back.
     *
     * @example
     * ```js
     * GeoLeaf.Legend.removeLegend();
     * ```
     */
    removeLegend(): void {
        _allLayers.forEach((layerInfo) => {
            layerInfo.legendData = null;
            layerInfo.visible = false;
        });

        if (_control && _map) {
            if (typeof _control.remove === "function") {
                _control.remove();
            }
            _control = null;
            Log.debug("[Legend] All legends removed");
        }
    },

    /**
     * Whether the legend control is currently displayed.
     *
     * @returns `false` both when the legend is hidden and when it was never mounted.
     *
     * @example
     * ```js
     * if (GeoLeaf.Legend.isLegendVisible()) {
     *     console.log("The legend is displayed");
     * }
     * ```
     */
    isLegendVisible(): boolean {
        return _control !== null && _allLayers.size > 0;
    },

    /**
     * Covers the legend with a loading overlay while entries are being rebuilt.
     *
     * Always pair it with {@link LegendModule.hideLoadingOverlay} — nothing clears the
     * overlay on its own, including a failed load.
     *
     * @example
     * ```js
     * GeoLeaf.Legend.showLoadingOverlay();
     * // ... chargement
     * GeoLeaf.Legend.hideLoadingOverlay();
     * ```
     */
    showLoadingOverlay(): void {
        _showLoadingOverlay(_resolveContainer);
    },

    /**
     * Clears the overlay put up by {@link LegendModule.showLoadingOverlay}.
     */
    hideLoadingOverlay(): void {
        _hideLoadingOverlay(_resolveContainer);
    },

    /**
     * Full teardown for module destroy / lifecycle recreate. Unlike the public
     * `removeLegend()` (which only drops the control), this clears the three pending
     * timers (debounced rebuild, sprite retry, and the overlay's auto-hide deadline via
     * `resetOverlay()`), **cancels the style requests in flight** (see
     * {@link _styleFetchController}), empties the layer map and releases the map / profile /
     * taxonomy references so a subsequent `init()` starts from a clean slate.
     */
    _reset(): void {
        if (_rebuildTimer) {
            clearTimeout(_rebuildTimer);
            _rebuildTimer = null;
        }
        if (_spriteRetryTimer) {
            clearTimeout(_spriteRetryTimer);
            _spriteRetryTimer = null;
        }
        // The controller is SET BACK TO NULL, not reused: an already-aborted
        // `AbortController` stays aborted for life, so keeping it would fail every
        // request of a later instance outright — the recreation path, the very one the
        // timer slot above exists to protect.
        if (_styleFetchController) {
            _styleFetchController.abort();
            _styleFetchController = null;
        }
        _resetOverlay();
        if (_control && typeof _control.remove === "function") {
            _control.remove();
        }
        _control = null;
        _readyEmitted = false;
        _allLayers.clear();
        followLayerDecorations(null);
        if (typeof document !== "undefined") {
            document.removeEventListener("geoleaf:layer:updated", _onLayerUpdated);
        }
        forgetOpenLegendEntries();
        _detachZoomListener();
        _map = null;
        _options = {};
        _profileConfig = null;
        _taxonomyData = null;
    },
};

/**
 * True once `init()` has bound a map — the seam's real readiness predicate.
 *
 * Exported for `legend-seam.ts`, which guards the kernel callers (style selector, theme
 * UI sync). They fire while the theme engine is applying its layers, i.e. BEFORE the
 * `geoleaf:app:ready` mount; without this predicate the seam let them through and each
 * one hit the `!_map` branch of `loadLayerLegend`. Nothing is lost by stopping them:
 * `LegendLifecycle` loads every configured layer's legend right after `init`.
 *
 * @returns `true` between a successful `init()` and the next `_reset()`.
 */
function isLegendInitialized(): boolean {
    return _map !== null;
}

const Legend = LegendModule;

export { Legend, isLegendInitialized };
