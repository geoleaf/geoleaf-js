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
    subscribe(channel: string, handler: (data: unknown) => void): () => void;
    readonly state?: string;
}

const _g = globalThis as { GeoLeaf?: { Ws?: GeoLeafWs } };

/** The rank of an attempt to reconnect, as the event says it; `0` when it does not. */
function _attemptOf(detail: unknown): number {
    if (typeof detail !== "object" || detail === null || !("attempt" in detail)) return 0;
    return typeof detail.attempt === "number" ? detail.attempt : 0;
}

/**
 * Bridges `GeoLeaf.Ws.subscribe()` into the {@link IRealtimeSource} interface.
 *
 * ⚠️ Owns no socket: it rides the shared connection managed by the websocket plugin, so that
 * plugin must be mounted. One socket serves every layer that uses this source. It reports an outage
 * from what that plugin publishes: a reconnection that failed, or the end of the attempts.
 */
export class WebSocketSource implements IRealtimeSource {
    private readonly _channel: string;

    private _handler: ((data: unknown) => void) | null = null;
    private _unsubscribe: (() => void) | null = null;
    private readonly _outage = new OutageWatch();

    constructor(channel: string) {
        this._channel = channel;
    }

    onData(handler: (data: unknown) => void): void {
        this._handler = handler;
    }

    onOutage(handler: () => void): void {
        this._outage.onOutage(handler);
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
        this._unsubscribe = ws.subscribe(this._channel, (data) => {
            this._handler?.(data);
        });
        document.addEventListener("geoleaf:ws:connected", this._onConnected);
        document.addEventListener("geoleaf:ws:reconnecting", this._onReconnecting);
        document.addEventListener("geoleaf:ws:failed", this._onFailed);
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
        this._outage.reset();
    }

    private readonly _onConnected = (): void => this._outage.reset();

    private readonly _onFailed = (): void => this._outage.failed(true);

    /** The first attempt follows any cut; from the second on, coming back has failed. */
    private readonly _onReconnecting = (event: Event): void => {
        const detail: unknown = event instanceof CustomEvent ? event.detail : null;
        if (_attemptOf(detail) > 1) this._outage.failed(false);
    };
}
