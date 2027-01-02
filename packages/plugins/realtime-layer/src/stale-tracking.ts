/*!
 * @geoleaf-plugins/realtime-layer
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * StaleManager — tracks the last-seen timestamp of each feature per layer and
 * applies the configured stale action when the timeout is exceeded.
 *
 * Runs a background `setInterval` check every 10 s (hard-coded). When a feature
 * has not been touched for more than `staleTimeoutMs`:
 *  - `"remove"` (default): the feature is removed from the layer.
 *  - `"dim"`: the property `_stale: true` is merged onto the feature — the layer
 *    style should define a `styleRule` on this field, and the integrator should declare it
 *    among the feature's fields so that it reads in its information panel: the map's grey is
 *    otherwise the only sign of it.
 *  - Custom action: called via handler registered with `registerStaleAction()`.
 *
 * Whatever the action, the features gone stale in a check are SAID, per layer, through the
 * page's polite region: a change seen only on the map reaches no one who cannot see it. A removal
 * is also SHOWN, in a notification: a layer that empties itself without a word looks broken. One
 * sentence per layer and per check, and at most one a minute per layer (`stale-announce.ts`, a
 * chunk of its own: nothing to say before a feature goes stale).
 */

import type { RealtimeConfig } from "./config.js";
import { addedTo } from "./feed-limits.js";
import { resolveFeatureId } from "./feature-index.js";
import { log } from "./log.js";

/**
 * Callback invoked when a feature has not been seen for longer than its stale timeout.
 *
 * What it does with the feature is the configured stale *action* — hide it, grey it, drop it.
 * Called once per feature per timeout, not repeatedly while it stays stale.
 */
export type StaleActionHandler = (
    layerId: string,
    featureId: string,
    feature: Record<string, unknown>
) => void;

interface GeoLeafGeoJSON {
    getLayerData(layerId: string): {
        features: Array<{ properties?: Record<string, unknown> | null }>;
    } | null;
    updateLayerData(layerId: string, data: unknown): void;
}

const _g = globalThis as { GeoLeaf?: { GeoJSON?: GeoLeafGeoJSON } };

const STALE_CHECK_INTERVAL_MS = 10_000;

/** When each feature of a layer was last updated, the one not updated for longest first. */
const _lastSeen = new Map<string, Map<string, number>>();

/** Custom stale action handlers. */
const _customActions = new Map<string, StaleActionHandler>();

/** setInterval handle for the global stale check. */
let _checkTimer: ReturnType<typeof setInterval> | null = null;

/** Active configs per layer. */
const _activeConfigs = new Map<string, RealtimeConfig>();

/** Cumulative stale eviction count per layer. */
const _staleCounts = new Map<string, number>();

/** Register a custom stale action by name. */
export function registerStaleAction(name: string, handler: StaleActionHandler): void {
    _customActions.set(name, handler);
}

/** Record a feature as freshly updated for a given layer. */
export function touch(layerId: string, featureId: string): void {
    if (!_lastSeen.has(layerId)) {
        _lastSeen.set(layerId, new Map());
    }
    const seen = _lastSeen.get(layerId);
    // Taken out first: a key already in a `Map` keeps its rank.
    seen?.delete(featureId);
    seen?.set(featureId, Date.now());
}

/** Forget a feature that has left the layer. */
export function forget(layerId: string, featureId: string): void {
    _lastSeen.get(layerId)?.delete(featureId);
}

/** The ids of the features updated so far, the one not updated for longest first. */
export function idsByLastUpdate(layerId: string): string[] {
    return [...(_lastSeen.get(layerId)?.keys() ?? [])];
}

/** Start tracking stale features for a layer. */
export function startTracking(layerId: string, config: RealtimeConfig): void {
    if (!config.staleTimeoutMs) return;
    _activeConfigs.set(layerId, config);
    _ensureTimer();
}

/** Stop tracking stale features for a layer and clear its timestamps. */
export function stopTracking(layerId: string): void {
    _activeConfigs.delete(layerId);
    _lastSeen.delete(layerId);
    _staleCounts.delete(layerId);
    if (_activeConfigs.size === 0) _clearTimer();
}

/** Returns the cumulative count of evicted stale features for a layer. */
export function getStaleCount(layerId: string): number {
    return _staleCounts.get(layerId) ?? 0;
}

function _ensureTimer(): void {
    if (_checkTimer !== null) return;
    _checkTimer = setInterval(_runCheck, STALE_CHECK_INTERVAL_MS);
}

function _clearTimer(): void {
    if (_checkTimer !== null) {
        clearInterval(_checkTimer);
        _checkTimer = null;
    }
}

function _runCheck(): void {
    const now = Date.now();
    for (const [layerId, config] of _activeConfigs.entries()) {
        if (!config.staleTimeoutMs) continue;
        const layer = _lastSeen.get(layerId);
        if (!layer) continue;

        const action = config.staleAction ?? "remove";
        let gone = 0;
        for (const [featureId, ts] of layer.entries()) {
            if (now - ts <= config.staleTimeoutMs) continue;

            _applyAction(layerId, featureId, action, config.idField);
            layer.delete(featureId);
            if (action === "remove") addedTo(layerId).delete(featureId);
            _staleCounts.set(layerId, (_staleCounts.get(layerId) ?? 0) + 1);
            gone++;
        }
        if (gone > 0) withAnnouncer((say) => say.sayStale(layerId, gone, action === "remove"));
    }
}

/** The announcer, loaded with the first thing to say. */
let _announcer: Promise<typeof import("./stale-announce.js")> | null = null;

/**
 * Hands the announcer to `say`, loading it the first time. Unsaid when the chunk does not come.
 *
 * @param say - What to do with it.
 */
export function withAnnouncer(
    say: (announcer: typeof import("./stale-announce.js")) => void
): void {
    _announcer ??= import("./stale-announce.js").then(async (announcer) => {
        await announcer.wordsReady;
        return announcer;
    });
    void _announcer.then(say).catch(() => {
        // Forgotten, so that the next check tries again.
        _announcer = null;
    });
}

function _applyAction(
    layerId: string,
    featureId: string,
    action: string,
    idField: string | undefined
): void {
    const GeoJSON = _g.GeoLeaf?.GeoJSON;
    if (!GeoJSON) return;

    if (action === "remove") {
        _removeFeature(GeoJSON, layerId, featureId, idField);
        return;
    }

    if (action === "dim") {
        _mergeFeatureProps(GeoJSON, layerId, featureId, { _stale: true }, idField);
        return;
    }

    const handler = _customActions.get(action);
    if (handler) {
        const layerData = GeoJSON.getLayerData(layerId);
        const feature = layerData?.features.find(
            (f) => resolveFeatureId(f.properties, idField, (f as { id?: unknown }).id) === featureId
        );
        handler(layerId, featureId, feature?.properties ?? {});
        return;
    }

    log.warn(
        `[realtime-layer][stale] Unknown stale action "${action}" for layer "${layerId}". Feature "${featureId}" left unchanged.`
    );
}

function _removeFeature(
    GeoJSON: GeoLeafGeoJSON,
    layerId: string,
    featureId: string,
    idField: string | undefined
): void {
    const layerData = GeoJSON.getLayerData(layerId);
    if (!layerData) return;
    const features = layerData.features.filter(
        (f) => resolveFeatureId(f.properties, idField, (f as { id?: unknown }).id) !== featureId
    );
    GeoJSON.updateLayerData(layerId, { type: "FeatureCollection", features });
}

function _mergeFeatureProps(
    GeoJSON: GeoLeafGeoJSON,
    layerId: string,
    featureId: string,
    patch: Record<string, unknown>,
    idField: string | undefined
): void {
    const layerData = GeoJSON.getLayerData(layerId);
    if (!layerData) return;
    const features = layerData.features.map((f) => {
        const fid = resolveFeatureId(f.properties, idField, (f as { id?: unknown }).id);
        if (fid !== featureId) return f;
        return { ...f, properties: { ...(f.properties ?? undefined), ...patch } };
    });
    GeoJSON.updateLayerData(layerId, { type: "FeatureCollection", features });
}
