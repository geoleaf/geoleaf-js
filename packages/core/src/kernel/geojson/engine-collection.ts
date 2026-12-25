/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf GeoJSON — a layer's features as the engine receives them.
 *
 * 🛑 **The icon of a point is the engine's business, not the data's.** The icon sub-layer draws
 * the features that carry a `symbolId`, and an expression can only read a property: one has to be
 * written. It used to be written into the features the store holds, and left the core with them —
 * a column nobody declared in the table, in an export, in a file sent to a backend. It is now
 * written on a copy, made for the engine at each write and kept by no one.
 */

import { getGeoLeaf } from "../../utils/general/geoleaf-global.js";
import { withSymbolIds } from "./loader/symbol-injector.js";
import type { TaxonomySymbolResolver } from "./loader/loader-types.js";
import type { GeoJSONSharedState } from "./core-types.js";

/**
 * The features about to be written to a layer's source, each point naming its icon on a layer
 * that draws icons (`showIconsOnMap`).
 *
 * Every write needs it, the first load as the re-feed of a filter: a collection written bare drew
 * discs where the icons should be. Without the taxonomy capability, or on any other layer, the
 * collection is handed back as it is.
 *
 * @param state - The store, read for the layer's definition.
 * @param layerId - The layer written to.
 * @param data - The collection to write; never modified.
 * @returns The collection to give to the engine.
 */
export function engineCollection<T>(
    state: Pick<GeoJSONSharedState, "layers">,
    layerId: string,
    data: T
): T {
    const def = state.layers?.get(layerId)?.config as { showIconsOnMap?: unknown } | undefined;
    if (!def?.showIconsOnMap) return data;
    const taxonomy = getGeoLeaf()?.Taxonomy as
        { resolvePoiIcon?: TaxonomySymbolResolver } | undefined;
    return withSymbolIds(data, layerId, taxonomy?.resolvePoiIcon);
}
