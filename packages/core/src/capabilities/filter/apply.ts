/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Filter capability — apply pipeline (S5, F4).
 *
 * Reads the panel DOM into the engine's `ActiveField[]`, then applies the filter to
 * the GeoJSON layers through the kernel `GeoJSONCore.filterFeatures` seam, which
 * applies an id-based GPU `setLayerFilter` (zero re-tiling, RM-P1(b)) with a
 * `setData` fallback. The engine predicate (`featurePasses`) covers every kind,
 * every geometry (lines included) and honours the per-layer `layers` scope.
 *
 * **The single writer of the panel's filter.** A second, pure-native path lived in
 * `taxonomy-options.ts` until S5/N-4; it was retired rather than wired (see that module). The
 * layer's `"filter"` place is shared with `GeoLeaf.Layers.setVisibleSubset` — the last of the
 * two to write wins —, and `hideFeatures` writes a place of its own (`"hidden"`).
 */

import { dispatchGeoLeafEvent } from "../../kernel/events/index.js";
import { GeoJSONCore } from "../../kernel/geojson/index.js";
import { readActiveFilter } from "./panel/state.js";
import { expandActiveFilter, resolveFieldOptions } from "./taxonomy-options.js";
import { featurePasses, fieldAppliesToLayer, distinctFieldValues } from "./engine/index.js";
import { writePanelMatchStatus } from "./panel/write.js";
import type { ActiveField, FeatureLike } from "./engine/types.js";
import type { OptionsByField } from "./panel/render.js";
import type { FilterMatchStats } from "./panel/write.js";
import type { FilterConfig, FilterFieldDescriptor } from "./types.js";
import type { GeoLeafFiltersAppliedDetail } from "../../contracts/event-bus.contract.js";

/** GeoJSON kernel seam — id-based GPU `setLayerFilter` + `setData` fallback (RM-P1(b)). */
interface GeoJSONFilterLike {
    /** What the predicate judged and kept; `undefined` from a seam that does not count. */
    filterFeatures(
        predicate: (feature: FeatureLike, layerId: string) => boolean,
        options?: { geometryType?: string }
    ): (FilterMatchStats & { shownTotal?: number; shownVisible?: number }) | undefined;
    /** Live features of the loaded GeoJSON layers (optionally scoped) — for `"auto"` options. */
    getFeatures?(options?: { layerIds?: string[] }): FeatureLike[];
    /** A loaded layer's entry — read for whether the layer is shown. */
    getLayerById?(layerId: string): ShownLayerLike | null | undefined;
}

/** The part of a layer entry that says whether the layer is shown. */
interface ShownLayerLike {
    visible?: boolean;
    _visibility?: { logicalState?: boolean };
}

/**
 * Whether a layer is shown — its logical state (user or theme), not the zoom window: the rule
 * the kernel's shown counts follow. An unknown layer counts as shown.
 */
function _isLayerShown(gj: GeoJSONFilterLike, layerId: string): boolean {
    const entry = gj.getLayerById?.(layerId);
    const logical = entry?._visibility?.logicalState;
    return typeof logical === "boolean" ? logical : entry?.visible !== false;
}

/**
 * Gathers the features a `"auto"` tag field derives its options from: the GeoJSON
 * layers it targets (or all layers) — the same sources the filter applies to. Every
 * point layer (POI included) is a GeoJSON layer, so `GeoJSONCore.getFeatures`
 * yields the full set.
 */
function _autoOptionFeatures(field: FilterFieldDescriptor): FeatureLike[] {
    const gj = GeoJSONCore as unknown as GeoJSONFilterLike;
    return gj.getFeatures?.(field.layers ? { layerIds: field.layers } : {}) ?? [];
}

/**
 * Resolves every filter field's selectable options, deriving the `"auto"` tag fields from the
 * data actually loaded.
 *
 * Two-pass on purpose. `resolveFieldOptions` answers for the fields whose options are declared
 * in the profile — a static list needs no data. Only a `tag` field with `options: "auto"`
 * requires reading the features, and it is resolved here so that its option list reflects what
 * is currently on the map instead of what the profile guessed. A layer loaded later therefore
 * widens the list at the next call, not at boot.
 *
 * @param config - The filter configuration whose `fields` are being resolved.
 * @returns The options for every field, keyed by field id.
 */
export function resolveOptionsWithData(config: FilterConfig): OptionsByField {
    const options = resolveFieldOptions(config);
    for (const field of config.fields ?? []) {
        if (field.kind === "tag" && field.options === "auto" && field.field) {
            const values = distinctFieldValues(field.field, _autoOptionFeatures(field), true).map(
                (v) => ({ value: v })
            );
            options[field.id] = { values };
        }
    }
    return options;
}

/**
 * Reads the panel DOM, expands taxonomy selections, applies the filter to every
 * source, says in the panel how many features the active filter kept — nothing when no filter
 * is active (`writePanelMatchStatus`) — and
 * notifies listeners (`geoleaf:filters:applied`, with the reason of the pass). Single entry
 * point for Apply / control changes / reset, and for the pass an active filter replays when a
 * layer is written; the permalink restore goes through `GeoLeaf.Filter.applyFilter`, which
 * does the same from a serialised state.
 *
 * @param panelEl - The mounted filter panel, or `null` when none is.
 * @param config - The filter configuration the panel was rendered from.
 * @param reason - What asked for the pass: `"filter"` (the default) when the filter itself was
 *   applied, `"data"` when the same filter is replayed because a layer's store changed.
 */
export function applyFilterFromPanel(
    panelEl: HTMLElement | null,
    config: FilterConfig,
    reason: GeoLeafFiltersAppliedDetail["reason"] = "filter"
): void {
    const active = expandActiveFilter(readActiveFilter(panelEl, config));
    const stats = applyActiveFilterToSources(active);
    // No active filter (a reset, an empty panel): nothing to report, as on opening.
    writePanelMatchStatus(panelEl, active.length > 0 ? stats : null);
    dispatchGeoLeafEvent("geoleaf:filters:applied", { reason });
}

/**
 * Applies an already-expanded active filter to every loaded GeoJSON layer, in ONE pass.
 * Geometry-agnostic; the per-layer `layers` scope is honoured via `featurePasses`.
 *
 * Returns what the kernel counted — features judged (`total`) and kept (`visible`) over every
 * SHOWN layer holding features in memory (a hidden layer is filtered, not counted) that at least
 * one active field applies to — or `null` when the kernel seam is absent or returns no counts.
 * A layer every active field leaves out through its `layers` scope is passed over all the same,
 * so a narrower filter releases it, but it is not counted: the filter does not judge it.
 *
 * One pass, not one per geometry: the three passes this replaced (`polygon`, `line`, `point`)
 * reached only the layers whose kind folded into one of them, so a layer created empty and filled
 * later (`unknown`) was never filtered — while the predicate never looked at the geometry.
 * A vector-tile layer keeps no feature in memory and is not filtered by the panel.
 */
export function applyActiveFilterToSources(active: ActiveField[]): FilterMatchStats | null {
    const gj = GeoJSONCore as unknown as GeoJSONFilterLike;
    if (!gj || typeof gj.filterFeatures !== "function") return null;
    // Features of the layers no active field applies to, per layer: the kernel counts them on
    // both sides (they all pass), and « 231 of 1 501 » for one feature left on the map counted
    // the 230 features of a layer the filter's fields exclude.
    const unjudged = new Map<string, number>();
    const applies = new Map<string, boolean>();
    const predicate = (feature: FeatureLike, layerId: string): boolean => {
        let judged = applies.get(layerId);
        if (judged === undefined) {
            judged = active.some((af) => fieldAppliesToLayer(af.descriptor, layerId));
            applies.set(layerId, judged);
        }
        if (!judged && active.length > 0) unjudged.set(layerId, (unjudged.get(layerId) ?? 0) + 1);
        return featurePasses(active, feature, layerId);
    };
    const stats = gj.filterFeatures(predicate);
    if (!stats) return null;
    // The panel says what the MAP shows: a layer hidden by the user or the theme is filtered all
    // the same, but its features are not counted — « 188 of 278 » on a France theme counted the
    // 177 countries of a hidden world layer. A seam without shown counts keeps the totals.
    const shownOnly = stats.shownTotal !== undefined;
    let left = 0;
    for (const [layerId, count] of unjudged) {
        if (!shownOnly || _isLayerShown(gj, layerId)) left += count;
    }
    return {
        total: Math.max((stats.shownTotal ?? stats.total) - left, 0),
        visible: Math.max((stats.shownVisible ?? stats.visible) - left, 0),
    };
}
