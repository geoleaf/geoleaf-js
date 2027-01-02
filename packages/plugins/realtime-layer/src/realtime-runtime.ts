/*!
 * @geoleaf-plugins/realtime-layer
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * RealtimeManager — orchestrates realtime layer sources.
 *
 * - Scans all loaded GeoLeaf layer configs for `data.realtime.enabled: true`
 *   at boot time, then again whenever a layer is loaded later (theme change,
 *   layer switched on), and stops the feed of a layer that is no longer loaded.
 * - Suspends the feed of a layer switched off, and resumes it when switched on again.
 * - Instantiates sources and decoders via the factories.
 * - Manages `start()` / `stop()` lifecycle per layer.
 * - Reports status via `getStatus()`.
 */

import type { IDecoder } from "./decoders/i-decoder.js";
import type { IRealtimeSource } from "./sources/i-realtime-source.js";
import type { RealtimeConfig } from "./config.js";
import { validateRealtimeConfig, resolveTargetLayerId } from "./config.js";
import { createSource, loadSource } from "./source-factory.js";
import type { JsonDecoder } from "./decoders/json-decoder.js";
// NB: GtfsRtDecoder is NOT imported statically — it pulls in
// `gtfs-realtime-bindings` → `protobufjs` → `long`, whose module-init probes
// WebAssembly (a benign, fully-caught CSP `wasm-eval` violation under a strict
// `script-src`). A static import would run that probe at boot for every page,
// even those with no GTFS-RT layer. It is loaded on demand in `_startEntry`.
import type { applyUpdates } from "./layer-updater.js";
import { forgetOrigins, forgetWarnings, isOnEarth, isOverBytes, warnOnce } from "./feed-limits.js";
import { startTracking, stopTracking, getStaleCount, withAnnouncer } from "./stale-tracking.js";
import { resolveProfileUrl } from "./url-resolver.js";
import { log } from "./log.js";

// ── GeoLeaf API surface used by this module ───────────────────────────────────

interface GeoLeafAPI {
    GeoJSON?: {
        /** `visible` is the layer's switch (user or theme), not what a zoom range paints. */
        getAllLayers(): Array<{ id: string; visible?: boolean }>;
        getLayerData(id: string): { config?: Record<string, unknown> } | null;
    };
    Config?: {
        get(key: string): unknown;
    };
}

const _g = globalThis as { GeoLeaf?: GeoLeafAPI };

/** Active profile id carried on the layer config by the core loader. */
function _profileIdOf(layerConfig: unknown): string | undefined {
    if (layerConfig && typeof layerConfig === "object") {
        const v = (layerConfig as Record<string, unknown>)["_profileId"];
        if (typeof v === "string") return v;
    }
    return undefined;
}

/**
 * Return a copy of the config with `url` / `fallbackUrl` resolved against the
 * active profile base path. Profile-relative URLs (`data/…`) would otherwise be
 * fetched relative to the page and 404 in deployment (the snapshot lives under
 * `/profiles/<id>/data/`). Absolute URLs are left untouched.
 */
function _resolveConfigUrls(config: RealtimeConfig, profileId: string | undefined): RealtimeConfig {
    const dataCfg = _g.GeoLeaf?.Config?.get?.("data") as { profilesBasePath?: string } | undefined;
    const profilesBasePath = dataCfg?.profilesBasePath ?? "profiles";
    // Conditional rewrite ON TOP of the spread: here the keys do intersect
    // the target's, so re-setting `url: config.url` when absent would add a
    // key worth `undefined` where `...config` had put none.
    return {
        ...config,
        ...(config.url && { url: resolveProfileUrl(config.url, profileId, profilesBasePath) }),
        ...(config.fallbackUrl && {
            fallbackUrl: resolveProfileUrl(config.fallbackUrl, profileId, profilesBasePath),
        }),
    };
}

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * What one layer's realtime feed is currently doing.
 *
 * ⚠️ `active` means a source is running, **not** that data is arriving: a polling source with
 * an unreachable endpoint stays active with `lastUpdateAt` frozen. Read the two together.
 */
export interface RealtimeStatus {
    /** A source is started for this layer. Says nothing about data actually arriving. */
    active: boolean;
    /** Transport in use — `"polling"`, `"sse"` or `"websocket"`. */
    source: string;
    /**
     * Epoch ms of the last answer of the live source — an empty one included — or `null` if none
     * has arrived yet. A `fallbackUrl` snapshot is not an answer, and does not count.
     */
    lastUpdateAt: number | null;
    /** Features currently past their stale timeout. */
    staleCount: number;
    /**
     * The live source was reported as no longer answering, and has not answered since. Never for a
     * device without network, which is no outage of the server.
     */
    isOut: boolean;
}

interface ActiveEntry {
    /** Its source was reported as no longer answering, and has not answered since. */
    isOut: boolean;
    source: IRealtimeSource;
    decoder: IDecoder;
    config: RealtimeConfig;
    lastUpdateAt: number | null;
}

// ── Decoder registry ──────────────────────────────────────────────────────────

const _decoderRegistry = new Map<string, IDecoder>();
// "json" and "gtfs-rt" are not in here at first: their code comes with the first layer that names
// them. One registered by the application under either name is used in their place.

// ── Active layer entries ──────────────────────────────────────────────────────

const _active = new Map<string, ActiveEntry>();

/**
 * Loaded layers whose live source answered at least once. Kept across a stop: a feed resumed on a
 * source that refuses must not put a snapshot over what the layer received before.
 */
const _answered = new Set<string>();

/** Layers whose decoder, or source, is still being loaded: started, not yet in `_active`. */
const _starting = new Set<string>();

/**
 * Extract the `realtime` block from a layer config, supporting both the
 * canonical profile schema (`config.data.realtime`) and the legacy/flat
 * test schema (`config.realtime`). Returns `undefined` when neither is set.
 */
function _extractRealtime(config: unknown): unknown {
    if (!config || typeof config !== "object") return undefined;
    const c = config as Record<string, unknown>;
    const data = c["data"];
    if (data && typeof data === "object") {
        const fromData = (data as Record<string, unknown>)["realtime"];
        if (fromData !== undefined) return fromData;
    }
    return c["realtime"];
}

// ── Public manager API ────────────────────────────────────────────────────────

/** Register a custom decoder by name. Must be called before `GeoLeaf.boot()`. */
export function registerDecoder(name: string, decoder: IDecoder): void {
    _decoderRegistry.set(name, decoder);
}

/**
 * Start real-time updates for a single layer.
 * If already active, this is a no-op.
 */
export function start(layerId: string): void {
    if (_active.has(layerId) || _starting.has(layerId)) return;

    const GeoJSON = _g.GeoLeaf?.GeoJSON;
    if (!GeoJSON) {
        log.warn(`[realtime-layer] GeoLeaf.GeoJSON not available — cannot start "${layerId}"`);
        return;
    }

    const layerData = GeoJSON.getLayerData(layerId);
    const rawConfig = _extractRealtime(layerData?.config);
    if (!rawConfig) {
        log.warn(`[realtime-layer] No data.realtime config found for layer "${layerId}"`);
        return;
    }

    let config: RealtimeConfig;
    try {
        config = validateRealtimeConfig(rawConfig, layerId);
    } catch (err) {
        log.error(String(err));
        return;
    }

    config = _resolveConfigUrls(config, _profileIdOf(layerData?.config));
    _startEntry(layerId, config);
}

/**
 * Stop real-time updates for a single layer. A feed suspended because its layer is switched
 * off is not resumed either.
 */
export function stop(layerId: string): void {
    _suspended.delete(layerId);
    _starting.delete(layerId);
    const entry = _active.get(layerId);
    if (!entry) return;
    entry.source.stop();
    // Stale state is keyed on the TARGET layer (where features land), not the
    // config's own layer — release it under the same key startTracking used, or
    // the timestamp map for the target leaks after stop.
    const targetId = resolveTargetLayerId(entry.config, layerId);
    stopTracking(targetId);
    forgetWarnings(layerId);
    forgetWarnings(targetId);
    _active.delete(layerId);
}

/** Stop all active realtime layers, and forget the suspended ones. */
export function stopAll(): void {
    _suspended.clear();
    _starting.clear();
    for (const layerId of Array.from(_active.keys())) {
        stop(layerId);
    }
}

/** Current status of a realtime layer. */
export function getStatus(layerId: string): RealtimeStatus {
    const entry = _active.get(layerId);
    if (!entry) {
        return { active: false, source: "none", lastUpdateAt: null, staleCount: 0, isOut: false };
    }
    return {
        active: true,
        source: entry.config.source,
        lastUpdateAt: entry.lastUpdateAt,
        staleCount: getStaleCount(resolveTargetLayerId(entry.config, layerId)),
        isOut: entry.isOut,
    };
}

/**
 * Layers the automatic start has already looked at since the last boot scan. A layer is
 * started on its own ONCE per boot: a feed stopped by hand (`stop()`) is not started again by
 * the next visibility change, and a config refused once is not reported at every toggle.
 */
const _autoStarted = new Set<string>();

/**
 * Layers whose feed was running when they were switched off: stopped, and started again as
 * soon as they are switched on. A feed stopped by hand is not in here.
 */
const _suspended = new Set<string>();

type GeoJSONApi = NonNullable<GeoLeafAPI["GeoJSON"]>;

/**
 * Brings ONE loaded layer's feed in line with its switch. Switched off (by the user or by a
 * theme — a zoom range does not switch a layer off): a running feed is stopped and remembered.
 * Otherwise: a remembered feed is started again, any other layer goes through the automatic
 * start. A core that reports no switch leaves every layer to the automatic start.
 */
function _follow(id: string, visible: boolean | undefined, GeoJSON: GeoJSONApi): void {
    if (visible === false) {
        if (!_active.has(id) && !_starting.has(id)) return;
        stop(id);
        _suspended.add(id);
    } else if (_suspended.delete(id)) start(id);
    else _autoStart(id, GeoJSON);
}

/** Start one loaded layer if it declares `enabled: true` — at most once per boot scan. */
function _autoStart(id: string, GeoJSON: GeoJSONApi): void {
    if (_autoStarted.has(id)) return;
    const layerData = GeoJSON.getLayerData(id);
    // Not in the store: nothing is remembered, it is looked at again once loaded.
    if (!layerData) return;
    _autoStarted.add(id);
    if (_active.has(id) || _starting.has(id)) return;

    const rawRealtime = _extractRealtime(layerData.config);
    if (!rawRealtime || typeof rawRealtime !== "object") return;
    const rt = rawRealtime as Record<string, unknown>;
    // RT-03: `enabled` is a boolean. A string `"true"` used to switch the layer off without
    // a word — said now, the layer staying off.
    if (rt["enabled"] !== undefined && typeof rt["enabled"] !== "boolean") {
        log.warn(
            `[realtime-layer] "${id}": data.realtime.enabled must be a boolean, got ` +
                `${JSON.stringify(rt["enabled"])} — the layer is not started.`
        );
        return;
    }
    if (rt["enabled"] !== true) return;

    let config: RealtimeConfig;
    try {
        config = validateRealtimeConfig(rawRealtime, id);
    } catch (err) {
        log.error(String(err));
        return;
    }
    config = _resolveConfigUrls(config, _profileIdOf(layerData.config));
    _startEntry(id, config);
}

/** Stop the feeds of layers that left the store, and forget those layers. */
function _stopUnloaded(GeoJSON: GeoJSONApi): void {
    for (const id of new Set([..._autoStarted, ..._active.keys(), ..._answered])) {
        if (GeoJSON.getLayerData(id)) continue;
        stop(id);
        _autoStarted.delete(id);
        _answered.delete(id);
    }
    forgetOrigins((id) => GeoJSON.getLayerData(id) !== null);
}

/**
 * Called at boot — scans all loaded layers for `data.realtime.enabled: true` and starts the
 * sources of those that are switched on (see {@link syncLoadedLayers} for the others). A layer
 * whose feed is already running is left alone: calling this twice does not start a second
 * source. A feed stopped by hand since the previous scan is started again.
 */
export function bootFromProfile(): void {
    _autoStarted.clear();
    syncLoadedLayers();
}

/**
 * Brings the feeds in line with the layers loaded NOW: starts every loaded, switched-on layer
 * declaring `data.realtime.enabled: true` that has not been looked at since the boot scan,
 * stops the feed of every layer that is no longer loaded, suspends the feed of every layer
 * switched off and resumes it — with a request at once — when the layer is switched on again.
 * A feed stopped by hand stays stopped.
 */
export function syncLoadedLayers(): void {
    const GeoJSON = _g.GeoLeaf?.GeoJSON;
    if (!GeoJSON) return;
    _stopUnloaded(GeoJSON);
    for (const { id, visible } of GeoJSON.getAllLayers()) _follow(id, visible, GeoJSON);
}

/**
 * Same as {@link syncLoadedLayers} for ONE layer — the one an event just named: its feed is
 * suspended if the layer is switched off, resumed or started if it is switched on. Does nothing
 * for a layer that is not loaded, or that is switched on and was already looked at or does not
 * enable realtime.
 */
export function syncLayer(layerId: string): void {
    const GeoJSON = _g.GeoLeaf?.GeoJSON;
    if (!GeoJSON) return;
    const visible = GeoJSON.getAllLayers().find((l) => l.id === layerId)?.visible;
    _follow(layerId, visible, GeoJSON);
}

// ── Internal helpers ──────────────────────────────────────────────────────────

/** What writes the updates into a layer, once {@link _loadFeed} brought it. */
let _apply: typeof applyUpdates | null = null;

/** The JSON decoder, once {@link _loadFeed} brought it. */
let _Json: typeof JsonDecoder | null = null;

/**
 * Brings what a feed runs on: its source, its JSON decoder, what writes into the layer. None is in the
 * plugin's entry, which every page downloads, live layer or not.
 *
 * @returns A promise to await before {@link _wire}, or `null` when all is there.
 */
function _loadFeed(config: RealtimeConfig): Promise<unknown> | null {
    const missing: Array<Promise<void>> = [];
    const source = loadSource(config.source);
    if (source) missing.push(source);
    if (!_apply) {
        missing.push(
            import("./layer-updater.js").then((loaded) => {
                _apply = loaded.applyUpdates;
            })
        );
    }
    if (!_Json && config.decoder === "json") {
        missing.push(
            import("./decoders/json-decoder.js").then((loaded) => {
                _Json = loaded.JsonDecoder;
            })
        );
    }
    return missing.length > 0 ? Promise.all(missing) : null;
}

function _startEntry(layerId: string, config: RealtimeConfig): void {
    const code = _loadFeed(config);
    if (code) {
        _startOnceLoaded(layerId, code, config);
        return;
    }
    // A layer that declares its key gets a JSON decoder of its own: the shared one cannot know
    // which property each layer names.
    const { decoder: name, idField } = config;
    if (name === "json" && _Json && (idField || !_decoderRegistry.has(name))) {
        _wire(layerId, config, new _Json(idField ? { idField } : {}));
        return;
    }
    const cached = _decoderRegistry.get(name);
    if (cached) {
        _wire(layerId, config, cached);
        return;
    }
    // Lazily pull in the GTFS-RT decoder (and its protobufjs/long graph) only
    // when a layer actually uses it — keeps the WebAssembly probe, and the
    // resulting CSP `wasm-eval` violation, off the boot path. The decoder is
    // cached under "gtfs-rt" so subsequent layers reuse it (existing behaviour).
    if (config.decoder === "gtfs-rt") {
        _startOnceLoaded(
            layerId,
            _loadGtfsRtDecoder(config).then((decoder) => {
                _decoderRegistry.set("gtfs-rt", decoder);
            }),
            config
        );
        return;
    }
    log.error(
        `[realtime-layer] "${layerId}": unknown decoder "${config.decoder}". ` +
            `Register it with GeoLeaf.RealtimeLayer.registerDecoder() before boot.`
    );
}

/**
 * Starts a feed again once the code it lacks is there. Stopped meanwhile, it is not opened after
 * all. When the code does not come — the network was down —, the feed is suspended: it resumes
 * with the network, or at the next look at the layers.
 */
function _startOnceLoaded(layerId: string, code: Promise<unknown>, config: RealtimeConfig): void {
    _starting.add(layerId);
    code.then(
        () => {
            if (_starting.delete(layerId)) _startEntry(layerId, config);
        },
        (err: unknown) => {
            log.error(`[realtime-layer] "${layerId}": its code did not load: ${String(err)}`);
            if (!_starting.delete(layerId)) return;
            _suspended.add(layerId);
            globalThis.addEventListener("online", syncLoadedLayers, { once: true });
        }
    );
}

/**
 * Dynamically import the GTFS-RT decoder. The dynamic `import()` is what keeps
 * `gtfs-realtime-bindings`/`protobufjs`/`long` out of the boot bundle's eager
 * evaluation (Rollup inlines the chunk but defers its module-init side effects).
 */
async function _loadGtfsRtDecoder(config: RealtimeConfig): Promise<IDecoder> {
    const { GtfsRtDecoder } = await import("./decoders/gtfs-rt-decoder.js");
    return new GtfsRtDecoder(config.mapping);
}

/** Whether a payload is a whole set of features with nothing in it, parsed or still text. */
function _isEmptySet(raw: unknown): boolean {
    if (typeof raw === "string") return /"features"\s*:\s*\[\s*\]/.test(raw);
    const isSet = typeof raw === "object" && raw !== null && "features" in raw;
    const list = isSet ? raw.features : raw;
    return Array.isArray(list) && list.length === 0;
}

/**
 * What a frame says, or `null` when it says nothing.
 *
 * One frame the decoder cannot read is one frame lost, and it is said as such. Thrown from here,
 * it surfaced in the source's own handler: a polling source reported it as a fetch error, for an
 * answer that had arrived whole.
 *
 * An answer without a feature is an answer: the last one left the feed's window, and `replace`
 * takes it off the map. A frame the decoder made nothing of is not.
 *
 * An entity whose position does not exist is set aside, whatever decoder read it. When none is
 * left the frame says nothing: `replace` would otherwise empty the layer for a faulty sensor.
 */
function _decodeFrame(
    layerId: string,
    decoder: IDecoder,
    raw: unknown
): ReturnType<IDecoder["decode"]> | null {
    let updates: ReturnType<IDecoder["decode"]>;
    try {
        updates = decoder.decode(raw);
    } catch (err) {
        log.warn(`[realtime-layer] A frame of "${layerId}" could not be decoded: ${String(err)}`);
        return null;
    }
    if (!Array.isArray(updates) || (updates.length === 0 && !_isEmptySet(raw))) return null;
    const placed = updates.filter(({ geometry }) => !geometry || isOnEarth(geometry));
    if (placed.length === updates.length) return updates;
    warnOnce(layerId, "position", "entities whose position does not exist were set aside.");
    return placed.length > 0 ? placed : null;
}

/** Wire a resolved source + decoder into the active registry and start streaming. */
function _wire(layerId: string, config: RealtimeConfig, decoder: IDecoder): void {
    let source: IRealtimeSource;
    try {
        source = createSource(config, layerId);
    } catch (err) {
        log.error(String(err));
        return;
    }

    const entry: ActiveEntry = {
        source,
        decoder,
        config,
        lastUpdateAt: null,
        isOut: false,
    };
    _active.set(layerId, entry);

    // Determine target layer (gtfs-rt may target a different layer). Feature writes
    // AND stale tracking both key on this — see resolveTargetLayerId. Keying the two
    // on different ids (target for writes, source for tracking) makes stale eviction
    // a silent no-op whenever a mapping redirects to another layer.
    const targetLayerId = resolveTargetLayerId(config, layerId);

    const sayOutage = (): void => {
        entry.isOut = true;
        withAnnouncer((say) => say.sayOutage(layerId, entry.lastUpdateAt));
    };
    source.onOutage?.(sayOutage);
    const endOutage = (): void => {
        if (entry.isOut) withAnnouncer((say) => say.endOutage(layerId));
        entry.isOut = false;
    };
    source.onRecovery?.(endOutage);

    source.onData((rawData, isFallback) => {
        if (isFallback && _answered.has(layerId)) return;
        // The layer left the store (removed, or its application unmounted): nothing listens to
        // this feed any more, and no event says so — the feed stops itself here.
        if (_g.GeoLeaf?.GeoJSON && !_g.GeoLeaf.GeoJSON.getLayerData(layerId)) {
            stop(layerId);
            _answered.delete(layerId);
            return;
        }
        const maxBytes = config.maxMessageBytes ?? Infinity;
        if (isOverBytes(rawData, maxBytes)) {
            const text = `a message over ${maxBytes} bytes (maxMessageBytes) was set aside.`;
            warnOnce(layerId, "size", text);
            // What the feed says no longer reaches the map: an outage, for who looks at it.
            if (!isFallback && !entry.isOut) sayOutage();
            return;
        }
        const updates = _decodeFrame(layerId, decoder, rawData);
        if (!updates) return;
        if (!isFallback) {
            _answered.add(layerId);
            entry.lastUpdateAt = Date.now();
            endOutage();
        }
        _apply?.(layerId, updates, config, targetLayerId);
    });

    if (config.staleTimeoutMs) {
        startTracking(targetLayerId, config);
    }

    // 🛑 A source that could not open is not an active layer: `getStatus` said `active: true`
    // for an SSE source without `EventSource` and a websocket source without `GeoLeaf.Ws`.
    if (source.start() === false) {
        _active.delete(layerId);
        if (config.staleTimeoutMs) stopTracking(targetLayerId);
    }
}
