/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * `GeoLeaf.Layers.restyle` — a layer's computed style, resolved again on what it holds now.
 *
 * A graduated style (`classes`) and proportional symbols (`proportional`) are computed when the
 * style meets the layer's data — the first load, the style selector, a theme — and kept while the
 * map is read (`loader/style-classes.ts`). A host or a plugin that writes the layer's features
 * afterwards, with fields the style reads, asks here for the computation to be made again.
 *
 * It starts from the document the style was declared with, never from the one drawn, and applies
 * the result the way a style switch does: the flat paint and its rules handed to the map, the
 * resolved document kept as the layer's current style, the legend loaded again.
 */

import { getGeoLeaf } from "../../utils/general/geoleaf-global.js";
import { GeoJSONCore } from "./core.js";
import { GeoJSONShared } from "./shared.js";
import { declaredComputedStyle, withLoadedResultClasses } from "./loader/style-classes.js";

type StyleDoc = Record<string, unknown>;

/** Per layer, the number of the latest call: an older one that resolves later draws nothing. */
const _latest = new Map<string, number>();

/** The flat paint the map receives — the document's `style`, and its rules. */
function _paint(doc: StyleDoc): Record<string, unknown> {
    const nested = doc.style as Record<string, unknown> | undefined;
    const paint: Record<string, unknown> = { ...(nested ?? doc) };
    if (Array.isArray(doc.styleRules)) paint.styleRules = doc.styleRules;
    return paint;
}

/** Loads the layer's legend again, by the path a layer's activation takes. */
function _reloadLegend(layerId: string, entry: unknown): void {
    const manager = getGeoLeaf()?._GeoJSONLayerManager as
        { _loadLayerLegend?: (layerId: string, layerData: unknown) => void } | undefined;
    manager?._loadLayerLegend?.(layerId, entry);
}

/**
 * Resolves a layer's current style again, on the features it holds now, and draws it.
 *
 * @param layerId - The layer's id.
 * @returns `true` once the style is computed again and handed to the map; `false`, touching
 *   nothing, when the layer is unknown, when its style declares neither `classes` nor
 *   `proportional`, when the map cannot take the style, or when a later call — or a style
 *   switch — overtook this one while it was computing.
 * @example
 * GeoLeaf.Layers.setData("departements", withCounts);
 * await GeoLeaf.Layers.restyle("departements"); // → true: classes computed on the new counts
 */
export async function restyleLayer(layerId: string): Promise<boolean> {
    const declared = declaredComputedStyle(layerId);
    const entry = GeoJSONShared.state.layers.get(layerId) as { currentStyle?: unknown } | undefined;
    if (!declared || !entry) return false;
    const call = (_latest.get(layerId) ?? 0) + 1;
    _latest.set(layerId, call);
    const result = (await withLoadedResultClasses(layerId, { styleData: declared })) as {
        styleData: StyleDoc;
    };
    if (_latest.get(layerId) !== call || declaredComputedStyle(layerId) !== declared) return false;
    if (!GeoJSONCore.setLayerStyle(layerId, _paint(result.styleData))) return false;
    entry.currentStyle = result.styleData;
    _reloadLegend(layerId, entry);
    return true;
}
