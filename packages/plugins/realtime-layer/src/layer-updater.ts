/*!
 * @geoleaf-plugins/realtime-layer
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * LayerUpdater — applies decoded feature updates to a GeoLeaf layer using
 * `GeoLeaf.GeoJSON.*` public API only (no access to core internals).
 *
 * Supported update modes:
 *  - `"replace"` — replaces the entire FeatureCollection with the incoming data.
 *  - `"upsert"`  — adds or updates individual features identified by `idField`.
 *  - `"merge"`   — merges properties onto existing features identified by `idField`.
 *
 * In `upsert` and `merge`, a declared `timeField` sets aside a reading older than the one the
 * feature already carries. `replace` swaps the whole set and compares nothing.
 *
 * Every mode holds the layer to `maxFeatures`.
 */

import type { DecodedUpdate, GeoJSONGeometry } from "./decoders/i-decoder.js";
import type { RealtimeConfig } from "./config.js";
import { forget, idsByLastUpdate, touch } from "./stale-tracking.js";
import { resolveFeatureId } from "./feature-index.js";
import { addedTo, noteAdded, warnOnce } from "./feed-limits.js";
import { log } from "./log.js";

interface GeoLeafGeoJSON {
    getLayerData(layerId: string): {
        features: Array<{
            properties?: Record<string, unknown> | null;
            geometry?: GeoJSONGeometry | null;
            type?: string;
        }>;
    } | null;
    updateLayerData(layerId: string, data: unknown): void;
}

const _g = globalThis as { GeoLeaf?: { GeoJSON?: GeoLeafGeoJSON } };

type GeoJSONFeature = {
    type: "Feature";
    id?: string | number;
    properties: Record<string, unknown> | null;
    geometry: GeoJSONGeometry | null;
};

/**
 * Apply a batch of decoded updates to a layer according to the config's `updateMode`.
 *
 * @param layerId  - GeoLeaf layer ID to update.
 * @param updates  - Decoded updates from the decoder.
 * @param config   - Realtime config for the layer (mode, idField, timeField, …).
 * @param targetLayerId - Optional override for the layer to update (gtfs-rt mapping.targetLayerId).
 */
export function applyUpdates(
    layerId: string,
    updates: DecodedUpdate[],
    config: RealtimeConfig,
    targetLayerId?: string
): void {
    const targetId = targetLayerId ?? layerId;
    const GeoJSON = _g.GeoLeaf?.GeoJSON;
    if (!GeoJSON) {
        log.warn("[realtime-layer] GeoLeaf.GeoJSON is not available.");
        return;
    }

    const mode = config.updateMode ?? "upsert";

    if (mode === "replace") {
        _applyReplace(GeoJSON, updates, {
            layerId: targetId,
            maxFeatures: config.maxFeatures ?? Infinity,
        });
        return;
    }

    _applyUpsertOrMerge(GeoJSON, updates, {
        layerId: targetId,
        idField: config.idField,
        mergeOnly: mode === "merge",
        timeField: config.timeField,
        maxFeatures: config.maxFeatures ?? Infinity,
    });
}

/** Said once: a feed past its limit stays past it at every message. */
function _sayFull(layerId: string, maxFeatures: number, kept: string): void {
    const text =
        `the layer is full, at ${maxFeatures} entities (maxFeatures): ${kept}. ` +
        "Raise the limit if they are all expected.";
    warnOnce(layerId, "entities", text);
}

// ── replace ──────────────────────────────────────────────────────────────────

/**
 * Replace the whole FeatureCollection with the incoming updates.
 *
 * Deliberately does NOT call `touch()`: `replace` swaps the entire set every tick,
 * so per-feature freshness tracking is meaningless — the previous generation is gone
 * regardless of staleTimeoutMs. Only `upsert`/`merge` accumulate features over time
 * and thus feed the stale-tracking. Do not "fix" this by touching here.
 *
 * With no update to compare, an answer over the limit keeps its first entities.
 */
function _applyReplace(
    GeoJSON: GeoLeafGeoJSON,
    updates: DecodedUpdate[],
    { layerId, maxFeatures }: Pick<ApplyRules, "layerId" | "maxFeatures">
): void {
    if (updates.length > maxFeatures) {
        _sayFull(layerId, maxFeatures, "the first of the answer are kept");
    }
    const features: GeoJSONFeature[] = updates.slice(0, maxFeatures).map((u) => ({
        type: "Feature",
        properties: { ...u.properties, _realtimeId: u.id },
        geometry: u.geometry ?? null,
    }));
    GeoJSON.updateLayerData(layerId, { type: "FeatureCollection", features });
}

// ── upsert / merge ────────────────────────────────────────────────────────────

/** Clone a layer's current features into a mutable working set. */
function _cloneExisting(
    layerData: {
        features: Array<{
            id?: unknown;
            properties?: Record<string, unknown> | null;
            geometry?: GeoJSONGeometry | null;
        }>;
    } | null
): GeoJSONFeature[] {
    if (!layerData) return [];
    // The `id` is copied with the rest: dropped, the working set lost the identity the lookup
    // matches on, and every update was appended as a new feature.
    return layerData.features.map((f) => ({
        type: "Feature" as const,
        ...(typeof f.id === "string" || typeof f.id === "number" ? { id: f.id } : {}),
        properties: f.properties ? { ...f.properties } : {},
        geometry: f.geometry ?? null,
    }));
}

/** What decides how one update lands on the working set. */
interface ApplyRules {
    layerId: string;
    idField: string | undefined;
    mergeOnly: boolean;
    /** Property carrying the date of a reading; absent, the order received decides. */
    timeField: string | undefined;
    maxFeatures: number;
}

/** The features of a layer while a batch is applied, found by identity without a search. */
interface WorkingSet {
    /** In the order of the layer, those just deleted included. */
    readonly all: GeoJSONFeature[];
    /** The first feature of each identity. */
    readonly byId: Map<string, GeoJSONFeature>;
    readonly deleted: Set<GeoJSONFeature>;
}

const _idOf = (feature: GeoJSONFeature, idField: string | undefined): string =>
    resolveFeatureId(feature.properties, idField, feature.id);

function _index(set: WorkingSet, feature: GeoJSONFeature, idField: string | undefined): void {
    const id = _idOf(feature, idField);
    if (!set.byId.has(id)) set.byId.set(id, feature);
}

/**
 * Reads a date as milliseconds: an epoch number as it is, a string through `Date.parse`.
 *
 * @returns `null` for anything else, and for a string that is not a date.
 */
function _instant(value: unknown): number | null {
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    if (typeof value !== "string") return null;
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : parsed;
}

/**
 * Whether an incoming reading is older than the one the feature already carries.
 *
 * A source may send several readings of one entity in one answer, newest first: applied in
 * the order received, the oldest one won. Only a strictly older reading is set aside — the
 * same date still lands, and so does a reading whose date cannot be read, on either side:
 * what cannot be compared is not refused.
 */
function _isOlder(
    target: GeoJSONFeature,
    update: DecodedUpdate,
    timeField: string | undefined
): boolean {
    if (!timeField) return false;
    const incoming = _instant(update.properties?.[timeField]);
    const inPlace = _instant(target.properties?.[timeField]);
    return incoming !== null && inPlace !== null && incoming < inPlace;
}

/** The feature an upsert inserts when the layer does not hold the entity yet. */
function _asNewFeature(update: DecodedUpdate, idField: string | undefined): GeoJSONFeature {
    return {
        type: "Feature",
        properties: { ...update.properties, [idField ?? "_realtimeId"]: update.id },
        geometry: update.geometry ?? null,
    };
}

/** Apply a single decoded update (delete / upsert / merge) to the working set. */
function _applyOne(set: WorkingSet, update: DecodedUpdate, rules: ApplyRules): void {
    const { idField, mergeOnly, layerId } = rules;
    const target = set.byId.get(update.id);
    if (update.action === "delete") {
        if (target) set.deleted.add(target);
        set.byId.delete(update.id);
        forget(layerId, update.id);
        addedTo(layerId).delete(update.id);
        return; // deletes do not record a touch
    }

    if (target) {
        // An older reading changes nothing, and does not refresh the feature either: the
        // newer one it lost to already did.
        if (_isOlder(target, update, rules.timeField)) return;
        // Update existing feature
        if (!mergeOnly && update.geometry) target.geometry = update.geometry;
        // Heard again: the mark the "dim" action left on it is taken off.
        delete target.properties?.["_stale"];
        target.properties = { ...target.properties, ...update.properties };
    } else if (!mergeOnly) {
        const added = _asNewFeature(update, idField);
        set.all.push(added);
        _index(set, added, idField);
        noteAdded(layerId, update.id);
    } else return; // nothing of this entity is in the layer

    // Record touch time for stale tracking (non-delete updates only)
    touch(layerId, update.id);
}

function _applyUpsertOrMerge(
    GeoJSON: GeoLeafGeoJSON,
    updates: DecodedUpdate[],
    rules: ApplyRules
): void {
    const all = _cloneExisting(GeoJSON.getLayerData(rules.layerId));
    const set: WorkingSet = { all, byId: new Map(), deleted: new Set() };
    for (const feature of all) _index(set, feature, rules.idField);
    for (const update of updates) {
        _applyOne(set, update, rules);
    }
    const kept = all.filter((feature) => !set.deleted.has(feature));
    const features = _evict(kept, rules);
    GeoJSON.updateLayerData(rules.layerId, { type: "FeatureCollection", features });
}

/**
 * Takes off what exceeds the limit, among what the feed added: first the entities not updated for
 * longest. The data the layer came with are not the feed's to take off, so a layer that fills the
 * limit by itself takes no newcomer.
 */
function _evict(features: GeoJSONFeature[], rules: ApplyRules): GeoJSONFeature[] {
    const { layerId, idField } = rules;
    const excess = features.length - rules.maxFeatures;
    if (excess <= 0) return features;
    const added = addedTo(layerId);
    const rank = new Map(idsByLastUpdate(layerId).map((id, i) => [id, i]));
    const oldest = features
        .map((feature) => ({ feature, id: _idOf(feature, idField) }))
        .filter(({ id }) => added.has(id))
        .sort((a, b) => (rank.get(a.id) ?? -1) - (rank.get(b.id) ?? -1))
        .slice(0, excess);
    if (oldest.length === 0) return features;
    _sayFull(layerId, rules.maxFeatures, "its own stay, and the last updated of the feed");
    for (const { id } of oldest) {
        forget(layerId, id);
        added.delete(id);
    }
    const out = new Set(oldest.map(({ feature }) => feature));
    return features.filter((feature) => !out.has(feature));
}
