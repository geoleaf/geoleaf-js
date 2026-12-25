/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The loader's call to the layer-data enricher slot (`kernel/shared/layer-data-enricher-slot.ts`).
 *
 * Called by the three ways data reaches a layer — first load, re-read from the offline store, OGC
 * refresh — right after the data is prepared and before it is handed to the map source. Kept out
 * of `single-layer.ts`, which is past the file-size ceiling: each path adds one line. The writes
 * of `GeoLeaf.Layers` call it too, through `layers-join.ts`.
 *
 * A layer without a `join` costs one property read. A layer with one, in a bundle that embarks no
 * join capability, is drawn without the joined values — and a warning says why, since the profile
 * asked for something the bundle cannot do.
 */

import { getLog } from "../../../utils/general/di-accessors.js";
import {
    layerDataEnricher,
    type EnrichableLayerData,
    type LayerDataReason,
} from "../../shared/layer-data-enricher-slot.js";
import { recordMissingValues } from "../../shared/missing-values.js";
import { asObject } from "../../../utils/general/type-guards.js";
import { recordLayerValues } from "./load-failures.js";
import { errorMessage } from "../../../utils/errors/error-message.js";

/** What this module reads of a layer's definition. */
interface JoinedDef {
    join?: unknown;
    label?: unknown;
}

/** The fields a layer's `join` declares, under the names its style reads. */
function _joinedFields(def: JoinedDef): string[] {
    return Object.keys(asObject(asObject(def.join)?.["fields"]) ?? {});
}

/** Records whether a layer holds its joined values: its style, its legend and the message follow. */
function _recordValues(def: JoinedDef, layerId: string, isRead: boolean): void {
    recordMissingValues(layerId, isRead ? [] : _joinedFields(def));
    const label = typeof def.label === "string" && def.label ? def.label : layerId;
    recordLayerValues(layerId, label, isRead);
}

/**
 * Enriches a layer's prepared data in place, when its definition asks for it.
 *
 * @param data - The prepared collection, about to reach the map source.
 * @param def - The layer's definition.
 * @param layerId - The layer's id.
 * @param reason - Which way the data came.
 * @returns Once the enrichment is done; never rejects. Values that could not be read are
 *   recorded, for the style and for the message — except those of a `merge`, whose features are
 *   only the ones added.
 * @example
 * const prepared = _prepareLayerData(raw, def, layerId, Log);
 * await enrichLayerData(prepared, def, layerId, "load");
 */
export async function enrichLayerData(
    data: EnrichableLayerData,
    def: Record<string, unknown>,
    layerId: string,
    reason: LayerDataReason
): Promise<void> {
    if (!def.join) return;
    const enricher = layerDataEnricher();
    if (!enricher) {
        getLog().warn(
            `[GeoLeaf.GeoJSON] Layer "${layerId}" declares a join, but this bundle embarks no ` +
                "join capability: the layer is drawn without the joined values."
        );
        return;
    }
    let isRead = false;
    try {
        isRead = (await enricher.enrich(data, def, layerId, reason)) !== false;
    } catch (err) {
        getLog().warn(`[GeoLeaf.GeoJSON] Join of layer "${layerId}" failed:`, errorMessage(err));
    }
    if (reason !== "merge") _recordValues(def, layerId, isRead);
}

/**
 * Enriches data about to be written synchronously — `GeoLeaf.Layers.setData`, `mergeFeatures`,
 * `addFeature` — when the enricher holds in memory everything it reads.
 *
 * Returns `true` when nothing is left to do: the layer declares no join, the data was enriched,
 * the bundle embarks no join capability (the layer's load already said so), or the enricher
 * failed (said here). Returns `false` when the enrichment needs a read: the caller writes, then
 * calls {@link enrichLayerData}.
 *
 * @param data - The collection about to be written; enriched in place.
 * @param def - The layer's definition.
 * @param layerId - The layer's id.
 * @param reason - `replace` for a whole collection, `merge` for added features.
 * @returns Whether the data is ready to be written as it is.
 * @example
 * if (!enrichLayerDataNow({ features }, def, layerId, "replace")) pending = true;
 */
export function enrichLayerDataNow(
    data: EnrichableLayerData,
    def: Record<string, unknown>,
    layerId: string,
    reason: LayerDataReason
): boolean {
    if (!def.join) return true;
    const enricher = layerDataEnricher();
    if (!enricher) return true;
    try {
        return enricher.enrichNow?.(data, def, layerId, reason) ?? false;
    } catch (err) {
        getLog().warn(`[GeoLeaf.GeoJSON] Join of layer "${layerId}" failed:`, errorMessage(err));
        return true;
    }
}

/**
 * Says that a layer's `join` is not applied, on a path that holds no features in memory — a
 * plugin-backed or a vector-tile layer. The schema refuses the pair; a definition that reaches
 * the loader unvalidated is told here, instead of losing its joined fields without a word.
 *
 * @param def - The layer's definition.
 * @param layerId - The layer's id.
 * @param path - The path taken, for the message.
 * @example
 * warnJoinNotApplied(def, layerId, "vector tiles");
 */
export function warnJoinNotApplied(
    def: Record<string, unknown>,
    layerId: string,
    path: "plugin" | "vector tiles"
): void {
    if (!def.join) return;
    getLog().warn(
        `[GeoLeaf.GeoJSON] Layer "${layerId}" declares a join, but a ${path} layer holds no ` +
            "features to join: the join is ignored."
    );
}
