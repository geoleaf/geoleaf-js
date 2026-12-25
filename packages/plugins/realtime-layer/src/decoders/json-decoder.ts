/*!
 * @geoleaf-plugins/realtime-layer
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * JsonDecoder — decodes GeoJSON payloads (snapshot or delta) arriving from
 * polling HTTP, WebSocket, or SSE sources.
 *
 * Input can be:
 *  - A complete `FeatureCollection` → decoded as an array of upsert updates.
 *  - An array of GeoJSON `Feature` objects.
 *  - A single `Feature` object.
 *  - A raw string that will be JSON-parsed.
 */

import type { IDecoder, DecodedUpdate, GeoJSONGeometry } from "./i-decoder.js";

/** Raw GeoJSON feature shape expected from the source. */
interface RawFeature {
    type?: string;
    id?: string | number;
    properties?: Record<string, unknown> | null;
    geometry?: GeoJSONGeometry | null;
}

/** True for a keyed object: not `null`, not a list. */
function _isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Reads one entry of a frame as a feature, member by member, or `null` when it is not one.
 *
 * The frame was written by a server: `properties` that is a text, or a geometry without a
 * `type`, is left out of the update rather than handed to the layer.
 */
function _readFeature(raw: unknown): RawFeature | null {
    if (!_isRecord(raw)) return null;
    const feature: RawFeature = {};
    if (typeof raw.id === "string" || typeof raw.id === "number") feature.id = raw.id;
    if (_isRecord(raw.properties)) feature.properties = raw.properties;
    if (_isRecord(raw.geometry) && typeof raw.geometry.type === "string") {
        feature.geometry = raw.geometry as GeoJSONGeometry;
    }
    return feature;
}

/** Derive a stable string id from a feature: the declared `idField`, then `id` → `properties.id` → `properties._id`. */
function _deriveId(feature: RawFeature, idField?: string): string {
    // 🛑 The layer's declared `idField` is THE key (RT-18) — ahead of `id`. Ignored, entities
    // without `id` all decoded to "" and merged into one on the map.
    const declared = idField ? feature.properties?.[idField] : undefined;
    const raw = declared ?? feature.id ?? feature.properties?.["id"] ?? feature.properties?.["_id"];
    if (raw === null || raw === undefined) return "";
    if (typeof raw === "object") return JSON.stringify(raw);
    return String(raw);
}

/**
 * Decodes GeoJSON payloads — full snapshots or deltas — from any transport.
 *
 * The default {@link IDecoder}: it accepts what polling, WebSocket and SSE sources all
 * deliver. A snapshot replaces the layer's features; a delta patches the ones it names.
 */
export class JsonDecoder implements IDecoder {
    readonly #idField: string | undefined;

    /**
     * @param options - `idField`: the property that identifies an entity, as the layer declares
     *   it (`realtime.idField`). Absent, `id`, then `properties.id`, then `properties._id`.
     */
    constructor(options: { idField?: string } = {}) {
        this.#idField = options.idField;
    }

    decode(data: unknown): DecodedUpdate[] {
        const parsed = this._parse(data);
        return this._toUpdates(parsed);
    }

    private _parse(data: unknown): unknown {
        if (typeof data !== "string") return data;
        try {
            const parsed: unknown = JSON.parse(data);
            return parsed;
        } catch {
            return [];
        }
    }

    private _toUpdates(payload: unknown): DecodedUpdate[] {
        // Array of features
        if (Array.isArray(payload)) return this._entries(payload);
        if (!_isRecord(payload)) return [];

        // FeatureCollection
        if (payload.type === "FeatureCollection") {
            return Array.isArray(payload.features) ? this._entries(payload.features) : [];
        }

        // Single feature
        return payload.type === "Feature" ? this._entries([payload]) : [];
    }

    /** One update per entry that is a feature; a hole in the list (`null`) is skipped. */
    private _entries(list: unknown[]): DecodedUpdate[] {
        return list.flatMap((entry) => {
            const feature = _readFeature(entry);
            return feature ? [this._featureToUpdate(feature)] : [];
        });
    }

    private _featureToUpdate(feature: RawFeature): DecodedUpdate {
        return {
            id: _deriveId(feature, this.#idField),
            properties: feature.properties ?? {},
            ...(feature.geometry != null && { geometry: feature.geometry }),
            action: "upsert",
        };
    }
}
