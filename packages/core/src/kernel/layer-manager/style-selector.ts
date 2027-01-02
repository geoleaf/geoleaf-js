/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description Selector de styles for the manager for layers.
 * @version 1.2.0
 */

import { GeoJSONCore } from "../geojson/core.js";
import { StyleLoader } from "../../utils/loaders/style-loader.js";
import { getGeoLeaf } from "../../utils/general/geoleaf-global.js";
import { availableLegend } from "../shared/legend-slot.js";
import { judgeStyledLayer } from "../geojson/field-verdict-schedule.js";
import { withLoadedResultClasses } from "../geojson/loader/style-classes.js";
import { syncLayerZoomRange } from "../geojson/layers/zoom-range-sync.js";
import { getLabel } from "../../utils/i18n/i18n.js";
import { Log } from "../../utils/log/index.js";

const state = {
    currentStyles: new Map<string, string>(),
};

/** Labels surface consumed via the runtime global (no static capability import). */
interface LabelsLike {
    initializeLayerLabels?(layerId: string): void;
}

/** Label button manager surface consumed via the runtime global. */
interface LabelButtonManagerLike {
    syncImmediate?(layerId: string): void;
}

function _applyStyleResult(
    layerData: ResolvedLayerData,
    layerId: string,
    styleId: string,
    res: { styleData: unknown; metadata: unknown }
): void {
    // Extract the nested `style` object from the style file JSON.
    // Style files have the shape { id, label, style: { fillColor, … }, styleRules: [...], legend }.
    // normalizeToFlat() is a shallow copy — passing the root object would leave
    // paint properties nested inside flat.style. We unwrap here so the adapter
    // receives a flat paint object directly, while preserving styleRules so that
    // applyLayerStyle() can rebuild MapLibre case-expressions for per-category colouring.
    const sd = res.styleData as
        { style?: Record<string, unknown>; styleRules?: unknown[] } | null | undefined;
    const paintData: Record<string, unknown> = { ...(sd?.style ?? sd ?? {}) };
    if (Array.isArray(sd?.styleRules)) {
        paintData.styleRules = sd.styleRules;
    }
    if (typeof GeoJSONCore.setLayerStyle === "function") {
        GeoJSONCore.setLayerStyle(layerId, paintData);
    }
    // Restore the FULL style document on the REGISTERED entry, and do it after
    // `setLayerStyle` — same order as the theme applier's `_onStyleLoaded`, for the same
    // two reasons. `setLayerStyle` assigns `currentStyle = paintData`, the flattened paint
    // it hands the adapter, which carries no `label`; and `getLayerData()` returns a
    // five-field PROJECTION, so writing here instead would land on a throwaway object.
    // Both consumers of the label config — `Labels.initializeLayerLabels()` just below and
    // the 🏷️ toggle's `_getState()` — read `currentStyle.label.enabled` off this entry.
    // `typeof` guard, like `setLayerStyle` above: this function is reached with partial
    // GeoJSON cores (tests, lite hosts), and a missing member must degrade, not throw —
    // throwing here would skip the label init and the button repaint that follow.
    const registered =
        typeof GeoJSONCore.getLayerById === "function"
            ? (GeoJSONCore.getLayerById(layerId) as ResolvedLayerData | null)
            : null;
    if (registered) {
        registered.currentStyle = res.styleData;
        registered.currentStyleMetadata = res.metadata;
    }
    // The switched style may declare another scale window: re-push the native range from
    // the document just restored — the latitude watcher alone would never see it.
    syncLayerZoomRange(layerId);
    const GeoLeaf = getGeoLeaf();
    (GeoLeaf?.Labels as LabelsLike | undefined)?.initializeLayerLabels?.(layerId);
    (GeoLeaf?._LabelButtonManager as LabelButtonManagerLike | undefined)?.syncImmediate?.(layerId);
    availableLegend()?.loadLayerLegend(layerData.config.id, styleId, layerData.config);
    // The switched style may test fields the load-time diagnostic never saw.
    judgeStyledLayer(layerId, res.styleData);
}

/**
 * Layer data view (subset of {@link GeoJSONCore.getLayerData}) consumed by the
 * style selector — the fields it reads and writes while applying a style.
 */
interface ResolvedLayerData {
    config: {
        id?: string;
        styles?: { available?: StyleItemConfig[] };
        _profileId?: string;
        _layerDirectory?: string;
        [key: string]: unknown;
    };
    currentStyle?: unknown;
    currentStyleMetadata?: unknown;
    [key: string]: unknown;
}

function _resolveStyleConfig(
    layerId: string,
    styleId: string
): { layerData: ResolvedLayerData; styleConfig: StyleItemConfig } | null {
    if (!GeoJSONCore) return null;
    const layerData = GeoJSONCore.getLayerData(layerId) as ResolvedLayerData | null;
    if (!layerData) return null;
    if (!layerData.config?.styles || !Array.isArray(layerData.config.styles.available)) return null;
    const styleConfig = layerData.config.styles.available.find(
        (s: StyleItemConfig) => s.id === styleId
    );
    return styleConfig ? { layerData, styleConfig } : null;
}

interface StyleItemConfig {
    id: string;
    label?: string;
    file?: string;
}

interface LayerItemStyles {
    available?: StyleItemConfig[];
    default?: string;
    directory?: string;
}

/**
 * The subset of a layer entry the style selector needs: its identity and the styles it offers.
 *
 * Deliberately narrower than the full layer config — the selector never reads geometry or
 * data, so a caller can build one from any layer-shaped object.
 */
export interface LayerItemForStyle {
    /** Layer id, the key under which the current style is tracked. */
    id: string;
    /** Display name; falls back to the id when absent. */
    label?: string;
    /** The alternative styles this layer offers. Absent means no style choice is rendered. */
    styles?: LayerItemStyles;
}

const _LayerManagerStyleSelector = {
    getCurrentStyle(layerId: string): string | null {
        return state.currentStyles.get(layerId) ?? null;
    },

    setCurrentStyle(layerId: string, styleId: string): void {
        state.currentStyles.set(layerId, styleId);
    },

    /**
     * Renders the style choice of a layer, or `null` when it offers a single style.
     *
     * @param item - The layer and its styles.
     * @param nameElementId - Id of the visible element that carries the layer's name: the
     *   select is then named by its own role AND by that text, which a sighted user reads too.
     */
    renderDOM(item: LayerItemForStyle, nameElementId?: string): HTMLElement | null {
        if (
            !item.styles ||
            !Array.isArray(item.styles.available) ||
            item.styles.available.length <= 1
        ) {
            return null;
        }

        const currentStyle =
            this.getCurrentStyle(item.id) || item.styles.default || item.styles.available[0]?.id;
        const selectId = "style-selector-" + item.id;

        const container = document.createElement("div");
        container.className = "gl-layer-manager__style-selector";

        const select = document.createElement("select");
        select.id = selectId;
        select.className = "gl-layer-manager__style-select";
        select.setAttribute("data-layer-id", item.id);
        // WCAG 4.1.2, RGAA 11.1.3: the name joins what the select does to the layer's own
        // label, tied to the visible text when the caller gives it.
        const styleSelectName = getLabel("aria.layer.style_select");
        if (nameElementId) {
            select.setAttribute("aria-label", styleSelectName);
            select.setAttribute("aria-labelledby", `${selectId} ${nameElementId}`);
        } else {
            select.setAttribute(
                "aria-label",
                item.label ? styleSelectName + " — " + item.label : styleSelectName
            );
        }

        item.styles.available.forEach((style) => {
            const option = document.createElement("option");
            option.value = style.id;
            option.textContent = style.label ?? style.id;
            if (style.id === currentStyle) {
                option.selected = true;
            }
            select.appendChild(option);
        });

        container.appendChild(select);
        return container;
    },

    bindEvents(container: HTMLElement, item: LayerItemForStyle): void {
        if (
            !item.styles ||
            !Array.isArray(item.styles.available) ||
            item.styles.available.length <= 1
        ) {
            return;
        }

        const selectId = "style-selector-" + item.id;
        const select = container.querySelector<HTMLSelectElement>("#" + CSS.escape(selectId));

        if (!select) return;

        const self = this;

        select.addEventListener("change", function (this: HTMLSelectElement) {
            const styleId = this.value;
            const layerId = this.getAttribute("data-layer-id");
            if (layerId) {
                self.setCurrentStyle(layerId, styleId);
                self.applyStyle(layerId, styleId).catch((e: unknown) =>
                    Log.error(`[StyleSelector] Failed to apply style "${styleId}":`, e)
                );
            }
        });
    },

    async applyStyle(layerId: string, styleId: string): Promise<void> {
        const resolved = _resolveStyleConfig(layerId, styleId);
        if (!resolved) return;
        const { layerData, styleConfig } = resolved;

        try {
            if (!StyleLoader) return;

            const profileId = layerData.config._profileId;
            const layerDirectory = layerData.config._layerDirectory;

            if (!profileId || !layerDirectory) return;

            // A graduated style is resolved on the features the layer holds now.
            const result = await withLoadedResultClasses(
                layerId,
                await StyleLoader.loadAndValidateStyle(
                    profileId,
                    layerId,
                    styleId,
                    styleConfig.file ?? "",
                    layerDirectory
                )
            );

            _applyStyleResult(
                layerData,
                layerId,
                styleId,
                result as { styleData: unknown; metadata: unknown }
            );
        } catch (_error) {
            // log removed
        }
    },
};

const StyleSelector = _LayerManagerStyleSelector;
export { StyleSelector };
