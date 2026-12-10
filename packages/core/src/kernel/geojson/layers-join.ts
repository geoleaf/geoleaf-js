/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The join on the writes of `GeoLeaf.Layers` — `setData`, `mergeFeatures`, `addFeature`.
 *
 * A layer that declares a `join` receives its joined fields on the loader's three paths (load,
 * re-read, OGC refresh: `loader/layer-enrichment.ts`). A collection written through the public
 * API must receive them too, or a style by classes on a joined field draws every feature with its
 * default rule.
 *
 * Those members are synchronous, and stay so. The table read at the layer's load is held in
 * memory: the features are joined BEFORE the write, which then reaches the map once, joined. When
 * the table is not read yet (a layer created empty, a load still reading it), the write goes
 * first, without the joined fields; the table is read, the features joined in place, and the
 * layer written again — unless a later call replaced them meanwhile.
 *
 * Out of reach: `patchFeature`, which changes properties the join may key on, and a host's own
 * `GeoJSONCore.updateLayerData`, the funnel of real-time ticks — neither joins.
 */

import { GeoJSONShared } from "./shared.js";
import { GeoJSONCore } from "./core.js";
import { enrichLayerData, enrichLayerDataNow } from "./loader/layer-enrichment.js";
import type { GeoJSONFeature } from "./geojson-types.js";

/**
 * Joins `features` for a write, then makes the write — at once when the layer's table is in
 * memory, else after the write, and the layer is written again once joined.
 *
 * @param layerId - The layer written.
 * @param features - The features the write brings — all of them for `replace`, the added ones for
 *   `merge`. Joined in place: they are the objects the store will hold.
 * @param reason - `replace` (`setData`) or `merge` (`mergeFeatures`, `addFeature`).
 * @param write - The write itself, run exactly once, synchronously, with `features`.
 * @example
 * joinOnWrite(layerId, features, "replace", (list) => writeBase(layerId, list));
 */
export function joinOnWrite<F extends readonly GeoJSONFeature[]>(
    layerId: string,
    features: F,
    reason: "replace" | "merge",
    write: (features: F) => void
): void {
    const def = GeoJSONShared.state.layers.get(layerId)?.config as
        Record<string, unknown> | undefined;
    if (!def?.join || features.length === 0) {
        write(features);
        return;
    }
    // A copy of the list, holding the same objects: they are joined in place.
    const data = { features: [...features] };
    const ready = enrichLayerDataNow(data, def, layerId, reason);
    write(features);
    if (ready) return;
    const first = features[0];
    void enrichLayerData(data, def, layerId, reason).then(() => {
        const held = GeoJSONShared.getLayerById(layerId)?.features;
        // Joined in place: write again only while the store still holds what was joined.
        if (!held || !first || !held.includes(first)) return;
        GeoJSONCore.updateLayerData(layerId, { type: "FeatureCollection", features: held });
    });
}
