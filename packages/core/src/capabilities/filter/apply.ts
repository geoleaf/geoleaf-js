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
import { setPaneCount } from "../../kernel/ui/index.js";
import { getLabel } from "../../utils/i18n/i18n.js";
import { GeoJSONCore } from "../../kernel/geojson/index.js";
import { readWholeFilter } from "./pending-state.js";
import { isLayerShown } from "./shown-fields.js";
import { expandActiveFilter } from "./taxonomy-options.js";
import { featurePasses, fieldAppliesToLayer } from "./engine/index.js";
import { writePanelClear, writePanelMatchStatus } from "./panel/write.js";
import type { ActiveField, FeatureLike } from "./engine/types.js";
import type { FilterMatchStats } from "./panel/write.js";
import type { FilterConfig } from "./types.js";
import type { GeoLeafFiltersAppliedDetail } from "../../contracts/event-bus.contract.js";

/** GeoJSON kernel seam — id-based GPU `setLayerFilter` + `setData` fallback (RM-P1(b)). */
interface GeoJSONFilterLike {
    /** What the predicate judged and kept; `undefined` from a seam that does not count. */
    filterFeatures(
        predicate: (feature: FeatureLike, layerId: string) => boolean,
        options?: { geometryType?: string }
    ): (FilterMatchStats & { shownTotal?: number; shownVisible?: number }) | undefined;
}

/** The interface's id of the pane that holds the panel. */
export const FILTER_PANE_ID = "filters";

/**
 * Says on the button of the panel how many filters are on: closed, nothing else tells a map that is
 * filtered from a map that lost its features.
 *
 * @param count - The fields that filter.
 */
export function sayActiveFilters(count: number): void {
    const key = count === 1 ? "ui.filter_panel.active_one" : "ui.filter_panel.active";
    setPaneCount(FILTER_PANE_ID, { count, text: getLabel(key, String(count)) });
}

/**
 * Reads the panel DOM, expands taxonomy selections, applies the filter to every
 * source, says in the panel how many features the active filter kept — nothing when no filter
 * is active (`writePanelMatchStatus`) — and
 * notifies listeners (`geoleaf:filters:applied`, with the reason of the pass). Single entry
 * point for control changes and reset, and for the pass an active filter replays when a layer is
 * written or the map changes; the permalink restore goes through `GeoLeaf.Filter.applyFilter`, which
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
    const asked = readWholeFilter(panelEl, config);
    const active = expandActiveFilter(asked);
    const stats = applyActiveFilterToSources(active);
    // No active filter (a reset, an empty panel): nothing to report, as on opening.
    writePanelMatchStatus(panelEl, active.length > 0 ? stats : null);
    writePanelClear(panelEl, active.length > 0);
    sayActiveFilters(asked.length);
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
        if (!shownOnly || isLayerShown(layerId)) left += count;
    }
    return {
        total: Math.max((stats.shownTotal ?? stats.total) - left, 0),
        visible: Math.max((stats.shownVisible ?? stats.visible) - left, 0),
    };
}
