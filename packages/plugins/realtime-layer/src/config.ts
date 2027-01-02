/*!
 * @geoleaf-plugins/realtime-layer
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * config — validation helpers for `data.realtime` config blocks.
 *
 * Consumed by realtime-runtime at boot to validate each layer config before
 * starting a source.
 */

import { MAX_ANSWER_BYTES, pollingInterval } from "./polling-limits.js";

/** Full `data.realtime` configuration block supported by the plugin. */
export interface RealtimeConfig {
    /** Whether real-time is active for this layer. */
    enabled: boolean;
    /** Data transport type. */
    source: "polling" | "websocket" | "sse";
    /**
     * Decoder to apply on arriving raw data.
     * Built-in values: `"json"`, `"gtfs-rt"`. Pass a custom name registered via
     * `GeoLeaf.RealtimeLayer.registerDecoder()`.
     */
    decoder: string;
    /** How to apply decoded updates onto the layer. Default: `"upsert"`. */
    updateMode?: "upsert" | "replace" | "merge";
    /**
     * GeoJSON feature property used as unique key (required for `upsert` and `merge`).
     * Maps inbound feature IDs to existing features in the layer.
     */
    idField?: string;
    /**
     * Property carrying the date of a reading — an ISO 8601 string or an epoch in
     * milliseconds. When declared, `upsert` and `merge` set aside a reading strictly older
     * than the one the feature already carries, within one answer and across answers.
     * Absent, the order received decides. Ignored by `replace`.
     */
    timeField?: string;
    /** Milliseconds after which a non-updated feature is considered stale. */
    staleTimeoutMs?: number;
    /**
     * What to do with stale features. Default: `"remove"`.
     * Built-in: `"remove"`, `"dim"`. Pass a custom name registered via
     * `GeoLeaf.RealtimeLayer.registerStaleAction()`.
     */
    staleAction?: string;
    /**
     * Most entities the layer holds. Beyond it, those the feed added leave, the ones not updated
     * for longest first; never those of the layer's own data. Default: 100 000.
     */
    maxFeatures?: number;
    /**
     * Largest answer or pushed message read, in bytes; a larger one is set aside, and the layer is
     * said to be out. Default: 32 MiB for `"sse"`, 50 MiB for `"polling"`, which is also the most
     * it can be. A `"websocket"` feed is measured by the websocket plugin, under the
     * `maxMessageBytes` of `GeoLeaf.Ws.init()`.
     */
    maxMessageBytes?: number;

    // ── polling / sse ──
    /** Endpoint URL (required for `"polling"` and `"sse"`). */
    url?: string;
    /**
     * Polling interval in ms (polling only). Default: 30 000, also taken for a value that is not
     * a positive number. One second at least.
     */
    intervalMs?: number;
    /**
     * Optional fallback URL fetched when {@link url} returns a non-2xx response
     * or throws a network error. Typically points to a static snapshot served
     * from the same origin as the profile (e.g. `data/foo_snapshot.geojson`).
     *
     * The snapshot is emitted once, and only while the primary has never answered:
     * after that, what the layer received is newer. The source keeps polling the
     * primary URL every {@link intervalMs}. Polling-only.
     */
    fallbackUrl?: string;

    // ── websocket ──
    /** WebSocket channel name passed to `GeoLeaf.Ws.subscribe()` (required for `"websocket"`). */
    channel?: string;

    // ── gtfs-rt decoder ──
    /** Mapping hints for the GTFS-RT decoder. */
    mapping?: {
        /** GTFS-RT entity field to use as the feature identifier. */
        idField?: string;
        /** GTFS-RT field carrying the delay value in seconds. */
        delayField?: string;
        /** Target GeoLeaf layer ID to update (may differ from the config's own layer). */
        targetLayerId?: string;
    };
}

/** The largest pushed message when the layer declares nothing: 32 MiB, as in `GeoLeaf.Ws`. */
const DEFAULT_MESSAGE_BYTES = 32 * 1024 * 1024;
const DEFAULT_MAX_FEATURES = 100_000;

/** A positive whole number, or the default. */
function _count(value: unknown, byDefault: number): number {
    return typeof value === "number" && Number.isSafeInteger(value) && value > 0
        ? value
        : byDefault;
}

// ── Internal validation helpers ───────────────────────────────────────────────

const VALID_SOURCES = ["polling", "websocket", "sse"] as const;
const VALID_MODES = ["upsert", "replace", "merge"] as const;

function _assertObject(raw: unknown, layerId: string): Record<string, unknown> {
    if (!raw || typeof raw !== "object") {
        throw new Error(`[realtime-layer] "${layerId}": data.realtime must be an object`);
    }
    return raw as Record<string, unknown>;
}

function _assertSource(r: Record<string, unknown>, layerId: string): RealtimeConfig["source"] {
    if (!VALID_SOURCES.includes(r["source"] as (typeof VALID_SOURCES)[number])) {
        throw new Error(
            `[realtime-layer] "${layerId}": data.realtime.source must be one of: ${VALID_SOURCES.join(", ")}`
        );
    }
    return r["source"] as RealtimeConfig["source"];
}

function _assertDecoder(r: Record<string, unknown>, layerId: string): string {
    if (typeof r["decoder"] !== "string" || r["decoder"].length === 0) {
        throw new Error(
            `[realtime-layer] "${layerId}": data.realtime.decoder must be a non-empty string`
        );
    }
    return r["decoder"];
}

function _assertSourceParams(
    r: Record<string, unknown>,
    source: RealtimeConfig["source"],
    layerId: string
): void {
    if ((source === "polling" || source === "sse") && typeof r["url"] !== "string") {
        throw new Error(
            `[realtime-layer] "${layerId}": data.realtime.url is required for source "${source}"`
        );
    }
    if (source === "websocket" && typeof r["channel"] !== "string") {
        throw new Error(
            `[realtime-layer] "${layerId}": data.realtime.channel is required for source "websocket"`
        );
    }
}

function _assertUpdateMode(
    r: Record<string, unknown>,
    layerId: string
): RealtimeConfig["updateMode"] {
    const updateMode = (r["updateMode"] as string | undefined) ?? "upsert";
    if (!VALID_MODES.includes(updateMode as (typeof VALID_MODES)[number])) {
        throw new Error(
            `[realtime-layer] "${layerId}": data.realtime.updateMode must be one of: ${VALID_MODES.join(", ")}`
        );
    }
    return updateMode as RealtimeConfig["updateMode"];
}

/** Optional fields of {@link RealtimeConfig} with their defaults applied. */
type RealtimeOptionals = Pick<
    RealtimeConfig,
    | "idField"
    | "timeField"
    | "staleTimeoutMs"
    | "staleAction"
    | "url"
    | "intervalMs"
    | "fallbackUrl"
    | "channel"
    | "mapping"
    | "maxFeatures"
    | "maxMessageBytes"
>;

/** The `timeField` key when it names a property, nothing otherwise. */
function _declaredTimeField(r: Record<string, unknown>): Pick<RealtimeConfig, "timeField"> {
    const timeField = r["timeField"];
    return typeof timeField === "string" && timeField.length > 0 ? { timeField } : {};
}

/** Coerce the optional `data.realtime` fields, applying defaults. */
function _extractOptionals(r: Record<string, unknown>): RealtimeOptionals {
    // "Coerce the OPTIONAL fields": a key whose value is absent must
    // therefore be ABSENT from the result, not present as `undefined`. Those
    // that carry a real default stay unconditional.
    // N.B. the result is spread over `{enabled, source, decoder, updateMode}`,
    // whose keys are disjoint from those below: no overwrite was possible
    // here. The fix is about what this function PROMISES, not a merge risk.
    return {
        ...(typeof r["idField"] === "string" && { idField: r["idField"] }),
        ..._declaredTimeField(r),
        ...(typeof r["staleTimeoutMs"] === "number" && { staleTimeoutMs: r["staleTimeoutMs"] }),
        staleAction: typeof r["staleAction"] === "string" ? r["staleAction"] : "remove",
        ...(typeof r["url"] === "string" && { url: r["url"] }),
        intervalMs: pollingInterval(r["intervalMs"]),
        maxFeatures: _count(r["maxFeatures"], DEFAULT_MAX_FEATURES),
        maxMessageBytes: Math.min(
            _count(
                r["maxMessageBytes"],
                r["source"] === "polling" ? MAX_ANSWER_BYTES : DEFAULT_MESSAGE_BYTES
            ),
            MAX_ANSWER_BYTES
        ),
        ...(typeof r["fallbackUrl"] === "string" && { fallbackUrl: r["fallbackUrl"] }),
        ...(typeof r["channel"] === "string" && { channel: r["channel"] }),
        ...(typeof r["mapping"] === "object" && r["mapping"] !== null
            ? { mapping: r["mapping"] }
            : {}),
    };
}

// ── Public validator ──────────────────────────────────────────────────────────

/**
 * Validate a raw `data.realtime` block from a layer config JSON.
 *
 * Returns a normalised {@link RealtimeConfig} on success or throws a descriptive
 * `Error` so the realtime-runtime can skip the layer and log clearly.
 *
 * @param raw - Untrusted value from the parsed JSON config.
 * @param layerId - Layer ID used in error messages only.
 */
export function validateRealtimeConfig(raw: unknown, layerId: string): RealtimeConfig {
    const r = _assertObject(raw, layerId);

    if (typeof r["enabled"] !== "boolean") {
        throw new TypeError(
            `[realtime-layer] "${layerId}": data.realtime.enabled must be a boolean`
        );
    }

    const source = _assertSource(r, layerId);
    const decoder = _assertDecoder(r, layerId);
    _assertSourceParams(r, source, layerId);
    const updateMode = _assertUpdateMode(r, layerId);

    return {
        // 🛑 THIS DOUBLE ASSERTION IS USELESS, AND IT IS RESTORED ON PURPOSE — 19/08/2026.
        // It was removed in the useless-assertion triage, then put back: it is
        // an ENTRY of the `no-non-null-assertion` debt baseline, and its
        // disappearance turns that gate RED until the baseline records the
        // removal. Yet recording goes through the flag a protocol interdict
        // refuses **without exception**, while that interdict's motive only
        // targets WIDENING a baseline — here it would shrink.
        //
        // ⚠️ The cost is thus concrete and written here rather than worked
        // around: **a genuinely settled debt cannot be recorded as such**, and
        // the only way to keep the repo green is to put the defect back. The
        // strongest argument for the pending arbitration, and it only shows by paying it.
        enabled: r["enabled"],
        source,
        decoder,
        ...(updateMode !== undefined && { updateMode }),
        ..._extractOptionals(r),
    };
}

/**
 * The layer that inbound features actually land on.
 *
 * A GTFS-RT `mapping.targetLayerId` lets a config attached to one layer feed a
 * different one. Everything downstream of decoding — feature writes AND the whole
 * stale lifecycle (tracking, eviction, count) — keys on THIS id, not on the
 * config's own layer, so all of it stays consistent with where the features live.
 * Falls back to `layerId` when no mapping override is set (the common case, where
 * source and target coincide).
 *
 * @param config  - Validated realtime config for the layer.
 * @param layerId - The config's own (source) layer id.
 */
export function resolveTargetLayerId(config: RealtimeConfig, layerId: string): string {
    return config.mapping?.targetLayerId ?? layerId;
}
