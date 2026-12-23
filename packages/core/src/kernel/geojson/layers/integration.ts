/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf GeoJSON Layer Manager - Integration
 * Layer Manager UI registration, legend loading, populate with all configs
 */

import { GeoJSONShared } from "../shared.js";
import { resolveLayerLabelConfig } from "../layer-labels.js";
import { getAllLayerConfigs } from "../../shared/layer-configs-state.js";
import { getLog } from "../../../utils/general/di-accessors.js";
import { getGeoLeaf } from "../../../utils/general/geoleaf-global.js";
import type { GeoJSONLayerEntry } from "../core-types.js";

const getState = () => GeoJSONShared.state;

/** Logger surface used across this module. */
type Logger = ReturnType<typeof getLog>;

/** Layer config payload registered into the host LayerManager module. */
interface LayerManagerRegisterPayload {
    zIndex?: number;
    layerManagerId: string;
    label?: string;
    themes?: unknown;
    styles?: unknown;
    labels?: unknown;
    checked?: boolean;
}

/** Minimal structural view of the host `GeoLeaf.LayerManager` module. */
interface LayerManagerModule {
    _registerGeoJsonLayer(id: string, payload: LayerManagerRegisterPayload): void;
    _updateContent?(): void;
    refresh?(): void;
}

/** A prepared layer item gathered into a section before registration. */
interface SectionItem {
    id: string;
    label?: string;
    zIndex?: number;
    themes: unknown;
    styles: unknown;
    labels: unknown;
    isActive?: boolean;
}

/** A LayerManager section bucket keyed by `layerManagerId`. */
interface Section {
    id: string;
    order?: number;
    items: SectionItem[];
}

/** A layer config entry from the shared layer-configs store. */
interface AllLayerConfigEntry {
    id: string;
    label?: string;
    layerManagerId?: string;
    themes?: unknown;
    zIndex?: number;
    styles?: unknown;
    labels?: unknown;
    showInLayerManager?: boolean;
}

/** `layerData` argument accepted by `_loadLayerLegend`. */
interface LegendLayerData {
    config?: unknown;
    currentStyleMetadata?: { id?: string };
}

/** Public surface assembled onto `_GeoJSONLayerManager` by this slice. */
interface LayerManagerIntegrationShape {
    registerWithLayerManager(): void;
    _loadLayerLegend(layerId: string, layerData: LegendLayerData): void;
    populateLayerManagerWithAllConfigs(activeThemeConfig: unknown): void;
}

const LayerManager = {} as LayerManagerIntegrationShape;

/**
 * Whether a layer gets a row in the layer manager. Only an explicit `false` keeps it out:
 * the layer still loads, follows its theme and keeps its legend — it is only not offered as
 * a toggle. Both producers below ask it BEFORE a section exists, so a section holding only
 * such layers is never created.
 */
function _isListedInLayerManager(config: { showInLayerManager?: unknown } | undefined): boolean {
    return config?.showInLayerManager !== false;
}

/**
 * What the profile declares for a layer, by id — the entries the populate path lists the panel
 * from — or `undefined` for a layer no profile declares.
 *
 * A loaded layer's own `config` is not always the profile's definition: a layer a plugin loads
 * is created from the definition the plugin builds (a decoded image: id, label, rank, source),
 * which names no section. Registered on that alone, it took a second row under the default
 * section, beside the row its profile section already held.
 */
function _declaredConfig(id: string): AllLayerConfigEntry | undefined {
    const all = getAllLayerConfigs();
    if (!Array.isArray(all)) return undefined;
    return (all as AllLayerConfigEntry[]).find((entry) => entry?.id === id);
}

function _resolveLayerLabels(layerData: GeoJSONLayerEntry): {
    hasLabels: boolean;
    labelsConfig: unknown;
} {
    // Same answer as the labels module and the toggle: the style's `label` object, else the
    // definition's `labels` block.
    const declared = resolveLayerLabelConfig(layerData);
    if (declared?.enabled === true) {
        return { hasLabels: true, labelsConfig: declared };
    }
    return { hasLabels: false, labelsConfig: null };
}

function _logLayerPreparation(id: string, layerData: GeoJSONLayerEntry, Log: Logger): void {
    if (!Log) return;
    Log.info(`[GeoJSON LayerManager] Preparing layer item ${id}:`, {
        hasConfig: !!layerData.config,
        hasStyles: !!(layerData.config && layerData.config.styles),
        styles: layerData.config ? layerData.config.styles : "NO CONFIG",
        configKeys: layerData.config ? Object.keys(layerData.config).sort() : [],
    });
}

function _processLayerForSection(
    layerData: GeoJSONLayerEntry,
    id: string,
    sectionMap: Map<string, Section>,
    Log: Logger
): void {
    // The layer's own definition first, then the profile's declaration of it.
    const sectionId =
        (layerData.config.layerManagerId as string) ||
        _declaredConfig(id)?.layerManagerId ||
        "geojson-default";
    let section = sectionMap.get(sectionId);
    if (!section) {
        section = { id: sectionId, order: 99, items: [] };
        sectionMap.set(sectionId, section);
    }
    const { hasLabels, labelsConfig } = _resolveLayerLabels(layerData);
    _logLayerPreparation(id, layerData, Log);
    section.items.push({
        id: id,
        // The default belongs to the PRODUCER: a layer's identity. Three downstream
        // consumers re-applied it (`options.label || layerId`,
        // `layer.label || layer.id`) — hoisting it here avoids propagating
        // `undefined` in an object that goes into a registry.
        label: layerData.label ?? id,
        zIndex: layerData.config.zIndex || 0,
        themes: layerData.config.themes || null,
        labels: hasLabels ? labelsConfig : null,
        styles: layerData.config.styles || null,
    });
}

/**
 * Registers the loaded layers with the LayerManager module, each in its section: the one its
 * own definition names, else the one the profile declares for it, else the default one. A layer
 * that its definition or the profile keeps out of the panel (`showInLayerManager: false`) is
 * not registered.
 */
LayerManager.registerWithLayerManager = function () {
    const state = getState();
    const Log = getLog();
    const LMgr = getGeoLeaf()?.LayerManager as LayerManagerModule | undefined;

    Log.info(
        `[GeoLeaf.GeoJSON] registerWithLayerManager() called with ${state.layers.size} layer(s)`
    );

    if (!LMgr || typeof LMgr._registerGeoJsonLayer !== "function") {
        Log.warn("[GeoLeaf.GeoJSON] Module LayerManager unavailable, no layer manager integration");
        return;
    }

    // Group the layers by section id
    const sectionMap = new Map<string, Section>();

    state.layers.forEach((layerData, id) => {
        if (!_isListedInLayerManager(layerData.config)) return;
        // The profile's word holds for a layer loaded from another definition than its own.
        if (!_isListedInLayerManager(_declaredConfig(id))) return;
        _processLayerForSection(layerData, id, sectionMap, Log);
    });

    // Add each section to the layer manager
    sectionMap.forEach((section) => {
        // Sort items by descending zIndex (high zIndex = on top = displayed above)
        section.items.sort((a, b) => (b.zIndex || 0) - (a.zIndex || 0));

        // Register each layer with the LayerManager
        section.items.forEach((item) => {
            Log.debug(
                `[GeoLeaf.GeoJSON] Registering layer "${item.id}" in section "${section.id}"`
            );
            LMgr._registerGeoJsonLayer(item.id, {
                layerManagerId: section.id,
                label: item.label ?? item.id,
                ...(typeof item.zIndex === "number" && { zIndex: item.zIndex }),
                themes: item.themes,
                styles: item.styles,
                labels: item.labels,
            });
        });

        Log.debug(
            "[GeoLeaf.GeoJSON] Layer section '" +
                section.id +
                "' created with " +
                section.items.length +
                " layer(s)"
        );
    });
};

/**
 * Loads a layer's legend when available
 * @param {string} layerId - Layer id
 * @param {Object} layerData - Layer data
 * @private
 */
/** A style entry inside `config.styles.available`. */
interface StyleAvailableEntry {
    id?: string;
    file?: string;
}

/** Minimal view of a layer config's `styles` block used for legend resolution. */
interface LayerStyleConfig {
    styles?: {
        available?: StyleAvailableEntry[];
        default?: string;
    };
}

function _resolveStyleIdFromAvailable(config: LayerStyleConfig): string | null {
    if (!config.styles) return null;
    if (!Array.isArray(config.styles.available)) return null;
    const available = config.styles.available;
    const defaultFile = config.styles.default;
    const defaultByFile = defaultFile ? available.find((s) => s.file === defaultFile) : null;
    if (defaultByFile && defaultByFile.id) return defaultByFile.id;
    if (available[0] && available[0].id) return available[0].id;
    return "default";
}

/** Style selector module exposed on the global namespace. */
interface StyleSelectorModule {
    getCurrentStyle(layerId: string): string | null | undefined;
}

/** Legend module exposed on the global namespace. */
interface LegendModule {
    loadLayerLegend(layerId: string, styleId: string, config: unknown): void;
}

function _resolveStyleId(
    layerId: string,
    layerData: { currentStyleMetadata?: { id?: string } },
    config: LayerStyleConfig
): string {
    const styleSelector = getGeoLeaf()?._LayerManagerStyleSelector as
        StyleSelectorModule | undefined;
    if (styleSelector && typeof styleSelector.getCurrentStyle === "function") {
        const sid = styleSelector.getCurrentStyle(layerId);
        if (sid) return sid;
    }
    if (layerData.currentStyleMetadata && layerData.currentStyleMetadata.id) {
        return layerData.currentStyleMetadata.id;
    }
    return _resolveStyleIdFromAvailable(config) || "default";
}

LayerManager._loadLayerLegend = function (layerId, layerData) {
    const config = (layerData.config || {}) as LayerStyleConfig;
    const GeoLeaf = getGeoLeaf();
    if (!GeoLeaf) return;
    const Legend = GeoLeaf.Legend as LegendModule | undefined;
    if (!Legend) return;
    if (typeof Legend.loadLayerLegend !== "function") return;
    const styleId = _resolveStyleId(layerId, layerData, config);
    Legend.loadLayerLegend(layerId, styleId, config);
};

/**
 * Populates the LayerManager with EVERY available layer configuration.
 * Unlike registerWithLayerManager(), which only shows the loaded layers (active theme),
 * this one lists EVERY layer and sets the checked state from the active theme.
 *
 * @param {Object} activeThemeConfig - Active theme configuration (holds the visible layer list)
 * @returns {void}
 */
function _getActiveThemeLayers(activeThemeConfig: unknown): string[] {
    const cfg = activeThemeConfig as { layers?: unknown } | null | undefined;
    if (!cfg) return [];
    if (!Array.isArray(cfg.layers)) return [];
    return cfg.layers.map((l: { id?: string } | string) =>
        typeof l === "string" ? l : l.id || (l as unknown as string)
    );
}

function _triggerLayerManagerUIUpdate(LMgr: LayerManagerModule, Log: Logger): void {
    if (typeof LMgr._updateContent === "function") {
        Log.debug("[GeoLeaf.GeoJSON] Calling LayerManager._updateContent()");
        LMgr._updateContent();
    } else if (typeof LMgr.refresh === "function") {
        Log.debug("[GeoLeaf.GeoJSON] Calling LayerManager.refresh()");
        LMgr.refresh();
    }
}

function _buildPopulateConfigSectionMap(
    allConfigs: AllLayerConfigEntry[],
    activeThemeLayers: string[]
): Map<string, Section> {
    const sectionMap = new Map<string, Section>();

    allConfigs.forEach((config) => {
        if (!_isListedInLayerManager(config)) return;
        const sectionId = config.layerManagerId || "geojson-default";

        let section = sectionMap.get(sectionId);
        if (!section) {
            section = { id: sectionId, items: [] };
            sectionMap.set(sectionId, section);
        }

        const isActive = activeThemeLayers.includes(config.id);

        section.items.push({
            id: config.id,
            label: config.label ?? config.id,
            themes: config.themes || null,
            isActive: isActive,
            // Only a DECLARED rank: an invented 0 was handed to the panel at every theme switch
            // and overwrote the real rank the layer's own registration had brought.
            ...(typeof config.zIndex === "number" && { zIndex: config.zIndex }),
            styles: config.styles || null,
            labels: config.labels || null,
        });
    });

    return sectionMap;
}

function _registerPopulateSectionMap(
    sectionMap: Map<string, Section>,
    LMgr: LayerManagerModule,
    Log: Logger
): void {
    sectionMap.forEach((section) => {
        section.items.sort((a, b) => (b.zIndex || 0) - (a.zIndex || 0));

        section.items.forEach((item) => {
            Log.debug(
                `[GeoLeaf.GeoJSON] Registering layer "${item.id}" in section "${section.id}" (active: ${item.isActive})`
            );
            LMgr._registerGeoJsonLayer(item.id, {
                layerManagerId: section.id,
                label: item.label ?? item.id,
                // The panel keeps each section sorted by it — on this path too.
                ...(typeof item.zIndex === "number" && { zIndex: item.zIndex }),
                themes: item.themes,
                checked: item.isActive ?? false,
                styles: item.styles,
                labels: item.labels,
            });
        });

        Log.debug(
            `[GeoLeaf.GeoJSON] Section "${section.id}" populated with ${section.items.length} layer(s)`
        );
    });
}

LayerManager.populateLayerManagerWithAllConfigs = function (activeThemeConfig) {
    const Log = getLog();
    const GeoLeaf = getGeoLeaf();
    const LMgr = GeoLeaf?.LayerManager as LayerManagerModule | undefined;

    if (!LMgr || typeof LMgr._registerGeoJsonLayer !== "function") {
        Log.warn(
            "[GeoLeaf.GeoJSON] populateLayerManagerWithAllConfigs: LayerManager module unavailable"
        );
        return;
    }

    // Read from the shared store, no longer from the namespace. This module is
    // under `kernel/`, so it imports the file directly (barrel mediation only
    // binds `capabilities/`).
    const allLayerConfigs = getAllLayerConfigs();
    if (!GeoLeaf || !allLayerConfigs || !Array.isArray(allLayerConfigs)) {
        Log.warn(
            "[GeoLeaf.GeoJSON] populateLayerManagerWithAllConfigs: layer configurations unavailable"
        );
        return;
    }

    const configs = allLayerConfigs as AllLayerConfigEntry[];

    Log.info(`[GeoLeaf.GeoJSON] Populating LayerManager with ${configs.length} layer configs...`);

    const activeThemeLayers = _getActiveThemeLayers(activeThemeConfig);

    Log.debug(`[GeoLeaf.GeoJSON] Active layers for theme: ${activeThemeLayers.join(", ")}`);

    const sectionMap = _buildPopulateConfigSectionMap(configs, activeThemeLayers);

    _registerPopulateSectionMap(sectionMap, LMgr, Log);

    // ⚠️ NO legend loading here, and that is deliberate. A block loading the legend of
    // every layer "active in the current theme" sat here from V2.1.0 to 26/08/2026 and
    // never ran ONCE: both call sites of this function (`app/init-features.ts`, at boot
    // and on `geoleaf:theme:applied`) pass `activeThemeConfig = null`, so
    // `_getActiveThemeLayers` returns `[]` and the membership test rejected every layer.
    // Legends are loaded by `LegendLifecycle` on `geoleaf:app:ready`, over ALL configured
    // layers — a superset of what the dead block aimed at.

    Log.info(`[GeoLeaf.GeoJSON] LayerManager populated successfully`);

    _triggerLayerManagerUIUpdate(LMgr, Log);
};
export { LayerManager as LayerManagerIntegration };
