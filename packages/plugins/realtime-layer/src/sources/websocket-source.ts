/*!
 * @geoleaf-plugins/realtime-layer
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * WebSocketSource — bridges `GeoLeaf.Ws.subscribe()` into the IRealtimeSource
 * interface.
 *
 * Requires `@geoleaf-plugins/websocket` to be loaded and initialised before
 * this plugin boots. A clear error is raised at start() if the plugin is absent.
 */

import type { IRealtimeSource } from "./i-realtime-source.js";
import { log } from "../log.js";
import { OutageWatch } from "./outage-watch.js";

interface GeoLeafWs {
    subscribe(
        channel: string,
        handler: (data: unknown) => void,
        options: { fromProfile: boolean }
    ): () => void;
    readonly state?: string;
}

/** How long a first reconnection may stay without an answer before the outage is said. */
const SLOW_RETURN_MS = 3_000;

const _g = globalThis as { GeoLeaf?: { Ws?: GeoLeafWs } };

/** The rank of an attempt to reconnect, as the event says it; `0` when it does not. */
function _attemptOf(detail: unknown): number {
    if (typeof detail !== "object" || detail === null || !("attempt" in detail)) return 0;
    return typeof detail.attempt === "number" ? detail.attempt : 0;
}

/** The channel an event is about; `null` when the event does not say it. */
function _channelOf(detail: unknown): unknown {
    return typeof detail === "object" && detail && "channel" in detail ? detail.channel : null;
}

/**
 * Bridges `GeoLeaf.Ws.subscribe()` into the {@link IRealtimeSource} interface.
 *
 * ⚠️ Owns no socket: it rides the shared connection managed by the websocket plugin, so that
 * plugin must be mounted. One socket serves every layer that uses this source. It reports an outage
 * from what that plugin publishes: a reconnection that failed or does not come, the end of the
 * attempts, this channel refused while the connection and the others go on, or one of its messages
 * set aside for its size. The last two end with the next message: a connection that comes back
 * says nothing of them.
 */
export class WebSocketSource implements IRealtimeSource {
    private readonly _channel: string;

    private _handler: ((data: unknown) => void) | null = null;
    private _unsubscribe: (() => void) | null = null;
    private readonly _outage = new OutageWatch();
    private _slowReturn: ReturnType<typeof setTimeout> | undefined;
    /** This channel was refused, or lost a message, and nothing was heard of it since. */
    private _isDeaf = false;

    constructor(channel: string) {
        this._channel = channel;
    }

    onData(handler: (data: unknown) => void): void {
        this._handler = handler;
    }

    onOutage(handler: () => void): void {
        this._outage.onOutage(handler);
    }

    onRecovery(handler: () => void): void {
        this._outage.onRecovery(handler);
    }

    start(): boolean {
        const ws = _g.GeoLeaf?.Ws;
        if (!ws || typeof ws.subscribe !== "function") {
            log.error(
                `[realtime-layer][websocket] @geoleaf-plugins/websocket is not loaded or not ` +
                    `initialised. Cannot subscribe to channel "${this._channel}". ` +
                    `Ensure the WebSocket plugin is loaded and GeoLeaf.Ws.init() has been called ` +
                    `before GeoLeaf.boot().`
            );
            return false;
        }
        if (!this._handler) return true;
        document.addEventListener("geoleaf:ws:connected", this._onConnected);
        document.addEventListener("geoleaf:ws:reconnecting", this._onReconnecting);
        document.addEventListener("geoleaf:ws:failed", this._onFailed);
        document.addEventListener("geoleaf:ws:channel-refused", this._onDeaf);
        document.addEventListener("geoleaf:ws:message-dropped", this._onDeaf);
        // The channel is written in a profile, which the plugin trusts less than the application:
        // a wildcard there is refused unless the application allows it.
        this._unsubscribe = ws.subscribe(this._channel, this._onMessage, { fromProfile: true });
        // The attempts were over before this layer opened: no event will say so again.
        if (ws.state === "failed") this._onFailed();
        return true;
    }

    stop(): void {
        if (this._unsubscribe) {
            this._unsubscribe();
            this._unsubscribe = null;
        }
        document.removeEventListener("geoleaf:ws:connected", this._onConnected);
        document.removeEventListener("geoleaf:ws:reconnecting", this._onReconnecting);
        document.removeEventListener("geoleaf:ws:failed", this._onFailed);
        document.removeEventListener("geoleaf:ws:channel-refused", this._onDeaf);
        document.removeEventListener("geoleaf:ws:message-dropped", this._onDeaf);
        this._heard();
    }

    private readonly _onMessage = (data: unknown): void => {
        if (this._isDeaf) this._heard();
        this._handler?.(data);
    };

    private readonly _onConnected = (): void => {
        clearTimeout(this._slowReturn);
        if (!this._isDeaf) this._outage.reset();
    };

    /** The channel speaks, or the layer stops: nothing is awaited any more. */
    private _heard(): void {
        this._isDeaf = false;
        clearTimeout(this._slowReturn);
        this._outage.reset();
    }

    private readonly _onFailed = (): void => this._outage.failed(true);

    private readonly _onDeaf = (event: Event): void => {
        const detail: unknown = event instanceof CustomEvent ? event.detail : null;
        if (_channelOf(detail) !== this._channel) return;
        this._isDeaf = true;
        this._outage.failed(true);
    };

    /**
     * The first attempt follows any cut, and most succeed at once. From the second on, coming back
     * has failed; and a first one still pending after a moment is a server that does not answer,
     * which a browser may take minutes to give up on.
     */
    private readonly _onReconnecting = (event: Event): void => {
        const detail: unknown = event instanceof CustomEvent ? event.detail : null;
        clearTimeout(this._slowReturn);
        if (_attemptOf(detail) > 1) this._outage.failed(false);
        else this._slowReturn = setTimeout(() => this._outage.failed(false), SLOW_RETURN_MS);
    };
}
