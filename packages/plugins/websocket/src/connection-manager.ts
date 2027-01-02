/*!
 * @geoleaf-plugins/websocket
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * connection-manager.ts — Connection lifecycle, reconnection, and backoff.
 *
 * Implements the 5-state machine:
 *   DISCONNECTED → CONNECTING → CONNECTED
 *   CONNECTED → DISCONNECTED → RECONNECTING → CONNECTED
 *   RECONNECTING → FAILED (when maxRetries > 0 and all attempts exhausted)
 *
 * After successful reconnection:
 *   1. ChannelManager.resubscribeAll() — re-activates all channel handlers.
 *   2. SendQueue.flush() → transport.send() — delivers queued messages in order.
 *
 * backoff formula: delay = min(initialDelayMs × 2^(attempt-1), maxDelayMs), of which a random part
 * between half and the whole is waited — so that the clients of a server that comes back do not
 * all knock at once.
 * The attempts are counted from the last connection that held 30 s: a server that accepts and
 * closes at once is retried like one that refuses, and given up like it.
 * Once given up, they start again when the network comes back (`online`), or by reconnect().
 * maxRetries: 0 = infinite retries (suitable for offline-first PWAs).
 */

import type {
    IWsTransport,
    JwtAuth,
    TransportConfig,
    TransportState,
    WsError,
} from "./transports/i-ws-transport.js";
import type { ResolvedWsConfig } from "./config.js";
import type { ChannelManager } from "./channel-manager.js";
import type { SendQueue } from "./send-queue.js";
import type { MetricsCollector } from "./metrics-collector.js";
import type { HeartbeatManager } from "./heartbeat-manager.js";
import {
    emitChannelRefused,
    emitConnected,
    emitDisconnected,
    emitFailed,
    emitHeartbeatTimeout,
    emitReconnecting,
    emitAuthRequired,
    emitMetricsUpdated,
} from "./event-bus-bridge.js";

/**
 * A connection that has held this long was a good one: the attempts are counted afresh, and a token
 * refused later is a new refusal.
 */
const HELD_MS = 30_000;

/** What the transports read of the configuration: all of it, and how often to ask for an answer. */
function transportConfigOf(config: ResolvedWsConfig): TransportConfig {
    const { auth, heartbeat, ...rest } = config;
    return {
        ...rest,
        ...(auth && { auth }),
        ...(heartbeat.enabled && { keepAliveMs: heartbeat.intervalMs }),
    };
}

/**
 * Owns the connection lifecycle: the five-state machine, reconnection and backoff.
 *
 * DISCONNECTED → CONNECTING → CONNECTED, plus the reconnecting and closed states. Backoff
 * grows between attempts so a server that is down is not hammered; a deliberate close leaves
 * the machine in a terminal state rather than retrying.
 */
export class ConnectionManager {
    private _transport: IWsTransport | null = null;
    private _config: ResolvedWsConfig | null = null;
    private _channelManager: ChannelManager | null = null;
    private _sendQueue: SendQueue | null = null;
    private _metrics: MetricsCollector | null = null;
    private _heartbeat: HeartbeatManager | null = null;

    private _state: TransportState = "disconnected";
    private _attempt = 0;
    private _reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    private _destroyed = false;
    /** True when the current connect() call is a reconnect attempt (not the initial connect). */
    private _isReconnect = false;
    /** The token was renewed, and no connection has held since. */
    private _hasRenewed = false;
    private _isRenewing = false;
    private _connectedSince: number | null = null;

    /** Current connection state. */
    get state(): TransportState {
        return this._state;
    }

    /** Connected, or about to be: there is nothing to start. */
    private get _isUp(): boolean {
        return this._state === "connected" || this._state === "connecting";
    }

    /**
     * Attach all required collaborators.
     * Must be called before connect().
     */
    attach(
        transport: IWsTransport,
        config: ResolvedWsConfig,
        channelManager: ChannelManager,
        sendQueue: SendQueue,
        metrics: MetricsCollector,
        heartbeat: HeartbeatManager
    ): void {
        this._transport = transport;
        this._config = config;
        this._channelManager = channelManager;
        this._sendQueue = sendQueue;
        this._metrics = metrics;
        this._heartbeat = heartbeat;
        this._destroyed = false;

        // Wire transport callbacks
        transport.onConnected = () => this._onConnected();
        transport.onDisconnected = (reason) => this._onDisconnected(reason);
        transport.onError = (err) => this._onError(err);
        transport.onChannelRefused = (channel, message) =>
            emitChannelRefused({ transport: config.transport, channel, message });
    }

    /**
     * Initiate the connection.
     * No-op if already connected or connecting.
     */
    async connect(): Promise<void> {
        if (!this._transport || !this._config) return;
        if (this._isUp) return;

        this._setState("connecting");
        try {
            await this._transport.connect(transportConfigOf(this._config));
        } catch (_err) {
            // Transport rejected — error will be routed via onError callback.
            // Guard: if onError was not called (e.g. transport threw synchronously),
            // fall back to scheduling a reconnect. Cast to bypass TS control-flow narrowing
            // across the async boundary — the runtime check is valid.
            if ((this._state as string) === "connecting") {
                this._scheduleReconnect();
            }
        }
    }

    /**
     * Force a reconnection. Resets the retry counter.
     * No-op if already connected or connecting.
     */
    reconnect(): void {
        if (this._isUp) return;
        if (this._isRenewing) return;
        this._hasRenewed = false;
        this._attempt = 0;
        this._isReconnect = true;
        this._clearReconnectTimer();
        void this.connect();
    }

    /**
     * Disconnect gracefully and stop all reconnect timers.
     */
    disconnect(reason = "manual"): void {
        this._clearReconnectTimer();
        this._heartbeat?.stop();
        this._transport?.disconnect(reason);
        this._setState("disconnected");
    }

    /**
     * Tear down completely — clears all state.
     */
    destroy(): void {
        this._destroyed = true;
        this._clearReconnectTimer();
        this._heartbeat?.detach();
        this._transport?.disconnect("plugin-destroyed");
        this._channelManager?.clear();
        this._sendQueue?.clear();
        this._setState("disconnected");
        this._transport = null;
        this._config = null;
    }

    // ─── Transport callbacks ───────────────────────────────────────────────────

    private _onConnected(): void {
        if (this._destroyed) return;

        const wasReconnect = this._isReconnect;
        this._isReconnect = false;
        this._connectedSince = performance.now();
        this._setState("connected");

        this._metrics?.touchConnected();
        if (wasReconnect) {
            this._metrics?.touchReconnect();
        }

        // Re-subscribe channels after reconnection
        this._channelManager?.resubscribeAll();

        // Flush send queue
        for (const msg of this._sendQueue?.flush() ?? []) {
            try {
                this._transport!.send(msg.channel, msg.payload);
                this._metrics?.touchMessageSent();
            } catch {
                // Failed to flush — discard silently (transport just reconnected)
            }
        }

        // Update metrics snapshot
        this._updateMetrics();

        emitConnected({
            transport: this._config?.transport ?? "native-ws",
            channels: this._channelManager?.getSubscriptions() ?? [],
        });

        // Start heartbeat
        this._heartbeat?.start();
    }

    private _onDisconnected(reason: string): void {
        if (this._destroyed) return;
        if (this._state === "disconnected" || this._state === "failed") return;

        this._endConnection();
        const transport = this._config?.transport ?? "native-ws";
        if (reason === "heartbeat-timeout" && this._transport?.hasOwnHeartbeat) {
            emitHeartbeatTimeout({ transport });
        }
        emitDisconnected({ transport, reason });

        this._scheduleReconnect();
    }

    private _onError(err: WsError): void {
        if (this._destroyed) return;

        this._endConnection();

        // Auth errors → one renewal of the token when there is a way to, else FAILED, no retry
        if (err.code === "AUTH_FAILED" || err.code === "AUTH_EXPIRED") {
            this._clearReconnectTimer();
            void this._renewToken(err);
            return;
        }

        // Other errors — let reconnect logic handle
        this._scheduleReconnect();
    }

    // ─── Authentication ────────────────────────────────────────────────────────

    /** Stops asking, and notes whether the connection that ends had held: nothing is counted then. */
    private _endConnection(): void {
        this._heartbeat?.stop();
        const since = this._connectedSince;
        this._connectedSince = null;
        if (since === null || performance.now() - since < HELD_MS) return;
        this._hasRenewed = false;
        this._attempt = 0;
    }

    private _failAuth(error: WsError): void {
        this._setState("failed");
        emitAuthRequired({ transport: error.transport });
        emitFailed({ transport: error.transport, error });
    }

    /** The token in use, when the transport reads it and it was not renewed already. */
    private _renewableToken(): JwtAuth | null {
        const auth = this._config?.auth;
        const canRenew = Boolean(this._transport?.usesAuth) && !this._hasRenewed;
        return canRenew && auth?.type === "jwt" ? auth : null;
    }

    /** Asks the application for a fresh token and connects with it, once per refusal. */
    private async _renewToken(refused: WsError): Promise<void> {
        const config = this._config;
        const auth = this._renewableToken();
        if (!config || !auth?.refreshCallback) {
            this._failAuth(refused);
            return;
        }
        this._hasRenewed = true;
        this._isRenewing = true;
        this._setState("reconnecting");
        // Its error is the application's own, and may hold anything: it is not passed on.
        const token = await Promise.resolve()
            .then(auth.refreshCallback)
            .catch(() => "");
        this._isRenewing = false;
        if (this._destroyed) return;
        if (!token) {
            this._failAuth({ ...refused, message: "The token could not be renewed." });
            return;
        }
        this._config = { ...config, auth: { ...auth, token } };
        void this.connect();
    }

    // ─── Reconnect backoff ─────────────────────────────────────────────────────

    /** The connection is down: waits for the next attempt, or gives up. */
    private _scheduleReconnect(): void {
        this._setState("disconnected");
        if (!this._config || this._destroyed) return;

        const { maxRetries, initialDelayMs, maxDelayMs } = this._config.reconnect;

        // maxRetries > 0 and exceeded → FAILED
        if (maxRetries > 0 && this._attempt >= maxRetries) {
            this._setState("failed");
            const { transport } = this._config;
            const error: WsError = {
                code: "MAX_RETRIES_EXCEEDED",
                message: `Reconnection failed after ${maxRetries} attempts.`,
                transport,
                attempt: this._attempt,
            };
            addEventListener("online", this._onOnline);
            emitFailed({ transport, error });
            return;
        }

        this._attempt++;
        const full = Math.min(initialDelayMs * Math.pow(2, this._attempt - 1), maxDelayMs);
        const delay = Math.floor(full * (0.5 + Math.random() / 2));

        this._setState("reconnecting");
        emitReconnecting({ attempt: this._attempt, nextDelayMs: delay });

        this._reconnectTimer = setTimeout(() => {
            this._isReconnect = true;
            void this.connect();
        }, delay);
    }

    /** The network came back after the attempts were over: what ended them may be gone. */
    private readonly _onOnline = (): void => this.reconnect();

    private _clearReconnectTimer(): void {
        removeEventListener("online", this._onOnline);
        clearTimeout(this._reconnectTimer);
    }

    // ─── State helpers ─────────────────────────────────────────────────────────

    private _setState(state: TransportState): void {
        this._state = state;
        this._updateMetrics();
    }

    private _updateMetrics(): void {
        if (!this._metrics) return;
        const channels = this._channelManager?.getSubscriptions() ?? [];
        const queueLength = this._sendQueue?.length ?? 0;
        this._metrics.setActiveChannels(channels);
        this._metrics.setQueueLength(queueLength);
        emitMetricsUpdated(this._metrics.getSnapshot());
    }
}
