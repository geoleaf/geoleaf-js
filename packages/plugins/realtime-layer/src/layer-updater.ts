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
 */

import type { DecodedUpdate, GeoJSONGeometry } from "./decoders/i-decoder.js";
import type { RealtimeConfig } from "./config.js";
import { touch } from "./stale-tracking.js";
import { findFeatureIndex } from "./feature-index.js";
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
        _applyReplace(GeoJSON, targetId, updates);
        return;
    }

    _applyUpsertOrMerge(GeoJSON, updates, {
        layerId: targetId,
        idField: config.idField,
        mergeOnly: mode === "merge",
        timeField: config.timeField,
    });
}

// ── replace ──────────────────────────────────────────────────────────────────

/**
 * Replace the whole FeatureCollection with the incoming updates.
 *
 * Deliberately does NOT call `touch()`: `replace` swaps the entire set every tick,
 * so per-feature freshness tracking is meaningless — the previous generation is gone
 * regardless of staleTimeoutMs. Only `upsert`/`merge` accumulate features over time
 * and thus feed the stale-tracking. Do not "fix" this by touching here.
 */
function _applyReplace(GeoJSON: GeoLeafGeoJSON, layerId: string, updates: DecodedUpdate[]): void {
    const features: GeoJSONFeature[] = updates.map((u) => ({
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
function _applyOne(existing: GeoJSONFeature[], update: DecodedUpdate, rules: ApplyRules): void {
    const { idField, mergeOnly, layerId } = rules;
    if (update.action === "delete") {
        const idx = findFeatureIndex(existing, update.id, idField);
        if (idx !== -1) existing.splice(idx, 1);
        return; // deletes do not record a touch
    }

    const idx = findFeatureIndex(existing, update.id, idField);
    const target = existing[idx];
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
        existing.push(_asNewFeature(update, idField));
    }

    // Record touch time for stale tracking (non-delete updates only)
    touch(layerId, update.id);
}

function _applyUpsertOrMerge(
    GeoJSON: GeoLeafGeoJSON,
    updates: DecodedUpdate[],
    rules: ApplyRules
): void {
    const existing = _cloneExisting(GeoJSON.getLayerData(rules.layerId));
    for (const update of updates) {
        _applyOne(existing, update, rules);
    }
    GeoJSON.updateLayerData(rules.layerId, { type: "FeatureCollection", features: existing });
}
