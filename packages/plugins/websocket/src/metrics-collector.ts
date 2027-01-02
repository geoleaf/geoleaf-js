/*!
 * @geoleaf-plugins/websocket
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * metrics-collector.ts — Connection and message metrics for GeoLeaf.Ws.
 *
 * Maintains internal mutable state and exposes immutable snapshots via getSnapshot().
 * WsMetrics is defined in i-ws-transport.ts and re-exported here for convenience.
 */

import type { WsMetrics } from "./transports/i-ws-transport.js";

/** What is measured before anything happens. */
const none = (): WsMetrics => ({
    connectedAt: null,
    reconnectCount: 0,
    messagesSent: 0,
    messagesReceived: 0,
    lastPingMs: null,
    activeChannels: [],
    queueLength: 0,
});

/**
 * Counts connections and messages, and hands out immutable snapshots.
 *
 * State is mutable internally but never exposed: `getSnapshot()` returns a copy, so a caller
 * holding a snapshot sees a fixed instant rather than a value that drifts under it.
 */
export class MetricsCollector {
    private _now = none();

    /** Record a successful connection. */
    touchConnected(): void {
        this._now.connectedAt = new Date().toISOString();
    }

    /** Increment reconnect counter. */
    touchReconnect(): void {
        this._now.reconnectCount++;
    }

    /** Increment sent messages counter. */
    touchMessageSent(): void {
        this._now.messagesSent++;
    }

    /** Increment received messages counter. */
    touchMessageReceived(): void {
        this._now.messagesReceived++;
    }

    /** Record the last round-trip ping latency in ms. */
    touchPingMs(ms: number): void {
        this._now.lastPingMs = ms;
    }

    /** Update the active channel list (snapshot of current subscriptions). */
    setActiveChannels(channels: string[]): void {
        this._now.activeChannels = channels.slice();
    }

    /** Update the current send queue length. */
    setQueueLength(length: number): void {
        this._now.queueLength = length;
    }

    /**
     * Returns an immutable snapshot of the current metrics.
     * Always returns a valid WsMetrics object — safe to call before init().
     */
    getSnapshot(): WsMetrics {
        return { ...this._now, activeChannels: this._now.activeChannels.slice() };
    }

    /** Reset all metrics to their initial values. */
    reset(): void {
        this._now = none();
    }
}
