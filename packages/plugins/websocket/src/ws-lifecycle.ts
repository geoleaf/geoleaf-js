/*!
 * @geoleaf-plugins/websocket
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * ws-lifecycle.ts — the collaborators behind `GeoLeaf.Ws`, and their lifecycle.
 *
 * Split out of `public-api.ts`, which held the module singletons, the
 * init/destroy sequence and the send routing — everything except the shape of the API
 * object. INV-FACADE puts the implementation here and leaves the facade delegating.
 *
 * The singletons are module-level and REPLACED on each `init()` rather than mutated in
 * place: that is what lets one `buildPublicApi()` result stay valid across repeated
 * init()/destroy() cycles, which the facade's contract promises.
 */
import { Log } from "@geoleaf/host-runtime";
import type { WsPluginConfig } from "./config.js";
import type { MessageHandler, TransportState, WsMetrics } from "./transports/i-ws-transport.js";
import { validateConfig, applyDefaults } from "./config.js";
import { ConnectionManager } from "./connection-manager.js";
import { ChannelManager, type SubscribeOptions } from "./channel-manager.js";
import { HeartbeatManager } from "./heartbeat-manager.js";
import { SendQueue } from "./send-queue.js";
import { MetricsCollector } from "./metrics-collector.js";
import { createTransport } from "./transports/transport-registry.js";
import { emitChannelRefused, emitSendDropped } from "./event-bus-bridge.js";

// ─── Module-level mutable singletons ─────────────────────────────────────────
// Reset on each init() call — allows the API object to survive multiple cycles.

let _connectionManager: ConnectionManager = new ConnectionManager();
let _metrics: MetricsCollector = new MetricsCollector();
// Read at each message: `init()` replaces the collector, never the channel manager.
const _channelManager: ChannelManager = new ChannelManager(
    () => _metrics.touchMessageReceived(),
    (channel, message) => {
        Log.warn(`[websocket] The channel "${channel}" was refused. ${message}`);
        emitChannelRefused({ transport: _transportKey, channel, message });
    }
);
/** The transport in use, for the events. */
let _transportKey = "";
let _heartbeatManager: HeartbeatManager = new HeartbeatManager();
let _sendQueue: SendQueue | null = null;
let _initialized = false;
/** Direct reference to transport.send, captured during init(). */
let _sendDirect: ((channel: string, payload: unknown) => void) | null = null;

/** Initialize the plugin: build collaborators, wire them, and connect. */
export async function wsInit(config: WsPluginConfig): Promise<void> {
    if (_initialized) {
        wsDestroy();
    }

    validateConfig(config);
    const resolved = applyDefaults(config);
    if (resolved.auth && resolved.transport === "native-ws") {
        Log.warn(
            '[websocket] "native-ws" does not use `auth`. Use a cookie, or another transport.'
        );
    }
    _initialized = true;

    _connectionManager = new ConnectionManager();
    // 🛑 The channel manager is NOT replaced: a `subscribe()` made before `init()` lived in it,
    // and a fresh one dropped it — the handler never fired. `wsDestroy()` clears it; the
    // connection re-subscribes everything it holds once connected (`resubscribeAll`).
    _metrics = new MetricsCollector();
    _heartbeatManager = new HeartbeatManager((ms) => _metrics.touchPingMs(ms));
    _sendQueue = new SendQueue(resolved.maxQueueSize, resolved.queueOnDisconnect);

    const transport = createTransport(resolved.transport);

    // Capture direct send reference — avoids coupling to ConnectionManager internals
    _sendDirect = (channel, payload) => {
        transport.send(channel, payload);
        _metrics.touchMessageSent();
    };

    _transportKey = resolved.transport;
    _channelManager.allowProfileWildcards(resolved.allowProfileWildcards);
    _channelManager.attach(transport);
    _heartbeatManager.attach(transport, resolved.heartbeat, resolved.transport);
    _connectionManager.attach(
        transport,
        resolved,
        _channelManager,
        _sendQueue,
        _metrics,
        _heartbeatManager
    );

    await _connectionManager.connect();
}

/** Disconnect gracefully, clear all subscriptions, reset metrics. Idempotent. */
export function wsDestroy(): void {
    _connectionManager.destroy();
    _channelManager.clear();
    _heartbeatManager.detach();
    _metrics.reset();
    _sendQueue?.clear();
    _sendQueue = null;
    _sendDirect = null;
    _initialized = false;
}

/** Force a reconnection. Resets retry counter. No-op if already connected. */
export function wsReconnect(): void {
    _connectionManager.reconnect();
}

/** Current connection state. */
export function wsState(): TransportState {
    return _connectionManager.state;
}

/**
 * Subscribe to a named channel, beside its other subscribers. Returns an idempotent unsubscribe
 * function, which removes this one only.
 */
export function wsSubscribe(
    channel: string,
    handler: MessageHandler,
    options?: SubscribeOptions
): () => void {
    return _channelManager.subscribe(channel, handler, options);
}

/** Unsubscribe the application from a channel by name. No-op if not subscribed. */
export function wsUnsubscribe(channel: string): void {
    _channelManager.unsubscribe(channel);
}

/** Send a message on a channel — direct when connected, queued otherwise. */
export function wsSend(channel: string, payload: unknown): void {
    const state = _connectionManager.state;
    if (state === "connected" && _sendDirect) {
        _sendDirect(channel, payload);
    } else if (_sendQueue) {
        _sendQueue.enqueue(channel, payload);
    } else {
        // Before `init()` there is no queue: the message used to vanish without a word. It is
        // reported as dropped, the event an integrator already listens to for an overflow.
        emitSendDropped({ channel });
    }
}

/** Returns all currently active subscription channel names. */
export function wsGetSubscriptions(): string[] {
    return _channelManager.getSubscriptions();
}

/** Returns a metrics snapshot. Safe to call before init(). */
export function wsGetMetrics(): WsMetrics {
    return _metrics.getSnapshot();
}
