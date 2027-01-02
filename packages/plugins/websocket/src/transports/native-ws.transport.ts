/*!
 * @geoleaf-plugins/websocket
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * native-ws.transport.ts — NativeWsTransport implementation.
 *
 * Uses the browser's native WebSocket API. Backend-neutral — no knowledge of
 * application protocol beyond the minimal channel routing convention:
 *
 * Outgoing: JSON.stringify({ channel, payload })
 * Incoming: JSON.parse → dispatch to ChannelManager via the "channel" key.
 *           Messages without a "channel" key are silently ignored, those over
 *           `maxMessageBytes` are set aside before they are parsed.
 *
 * Ping/pong protocol (application-level):
 *   → send JSON { type: "ping" }
 *   ← expect JSON { type: "pong" } within timeoutMs
 *
 * Auth: Close code 1008 → onError({ code: "AUTH_FAILED" })
 */

import type {
    IWsTransport,
    MessageHandler,
    TransportConfig,
    TransportState,
    WsError,
} from "./i-ws-transport.js";
import type { DropReport } from "../drop-report.js";
import { MessageCeiling } from "../message-ceiling.js";

/** `channel` among the first members of a message, before any nested value; then as its last one. */
const CHANNEL_FIRST = /^\s*{[^{[]*?"channel"\s*:\s*"([^"\\]+)"/;
const CHANNEL_LAST = /"channel"\s*:\s*"([^"\\]+)"\s*}\s*$/;

/** A message as it arrives: an object, whose members are checked where they are used. */
type RawMessage = { channel?: unknown; type?: unknown; payload?: unknown };

const isRawMessage = (value: unknown): value is RawMessage =>
    typeof value === "object" && value !== null;

/**
 * How long an `error` waits for its `close` before the refusal is settled without it. Short: a
 * real close follows its error within the same task in every engine measured.
 */
const ERROR_WITHOUT_CLOSE_MS = 1000;

/**
 * Transport backed by the browser's native `WebSocket`.
 *
 * Backend-neutral: it knows nothing of the application protocol beyond the minimal channel
 * routing convention, which is what lets the same plugin sit in front of different servers.
 */

export class NativeWsTransport implements IWsTransport {
    private _ws: WebSocket | null = null;
    private _state: TransportState = "disconnected";
    private _handlers: Map<string, MessageHandler> = new Map();
    private _pingResolve: (() => void) | null = null;
    private _ceiling: MessageCeiling;

    /** @param _report - How a message set aside is said. */
    constructor(private readonly _report: DropReport) {
        this._ceiling = new MessageCeiling("native-ws", _report);
    }

    onConnected: (() => void) | null = null;
    onDisconnected: ((reason: string) => void) | null = null;
    onError: ((error: WsError) => void) | null = null;

    get state(): TransportState {
        return this._state;
    }

    connect(config: TransportConfig): Promise<void> {
        return new Promise<void>((resolve, reject) => {
            if (this._state === "connected" || this._state === "connecting") {
                resolve();
                return;
            }

            this._state = "connecting";
            this._ceiling = new MessageCeiling("native-ws", this._report, config.maxMessageBytes);

            let ws: WebSocket;
            try {
                ws = new WebSocket(config.url);
                this._ws = ws;
            } catch (err) {
                this._refuse(reject, err instanceof Error ? err.message : String(err));
                return;
            }

            this._setupWsHandlers(ws, resolve, reject);
        });
    }

    disconnect(reason = "manual"): void {
        if (this._ws && this._ws.readyState < WebSocket.CLOSING) {
            this._ws.close(1000, reason);
        }
        this._state = "disconnected";
        this._ws = null;
        // Discard any in-flight ping
        this._pingResolve = null;
    }

    subscribe(channel: string, handler: MessageHandler): () => void {
        this._handlers.set(channel, handler);
        return () => {
            const current = this._handlers.get(channel);
            if (current === handler) {
                this._handlers.delete(channel);
            }
        };
    }

    send(channel: string, payload: unknown): void {
        if (!this._ws || this._ws.readyState !== WebSocket.OPEN) {
            throw new Error(`[native-ws] Cannot send: not connected (state=${this._state})`);
        }
        this._ws.send(JSON.stringify({ channel, payload }));
    }

    ping(): Promise<void> {
        return new Promise<void>((resolve) => {
            if (!this._ws || this._ws.readyState !== WebSocket.OPEN) {
                // Resolve immediately — HeartbeatManager will handle the disconnect path
                resolve();
                return;
            }
            // Store resolve — called when pong arrives in _handleMessage
            this._pingResolve = resolve;
            try {
                this._ws.send(JSON.stringify({ type: "ping" }));
            } catch {
                this._pingResolve = null;
                resolve();
            }
        });
    }

    // ─── Private ──────────────────────────────────────────────────────────────

    /**
     * Wire onopen / onclose / onerror / onmessage on a freshly created WebSocket.
     * Extracted from connect() to keep that method under 50 lines.
     */
    private _setupWsHandlers(
        ws: WebSocket,
        resolve: () => void,
        reject: (err: WsError) => void
    ): void {
        let settled = false;

        ws.onopen = () => {
            clearGrace();
            if (settled) return;
            settled = true;
            this._state = "connected";
            this.onConnected?.();
            resolve();
        };

        ws.onclose = (ev) => {
            clearGrace();
            const wasSettled = settled;
            settled = true;
            const reason = ev.reason || `close code ${ev.code}`;
            if (ev.code === 1008) {
                this._refuse(reject, "Authentication rejected (close code 1008).", "AUTH_FAILED");
            } else if (wasSettled) {
                this._state = "disconnected";
                this.onDisconnected?.(reason);
            } else {
                this._refuse(reject, `WebSocket closed during handshake: ${reason}`);
            }
        };

        // 🛑 `onerror` is NOT always followed by `onclose`. Refused by the page's CSP, Chromium
        // fires `error` and never `close`: the connection stayed « connecting » forever, and
        // `init()` never settled. A short grace lets a real `close` speak first; past it, the
        // refusal is settled here.
        let errorGrace: ReturnType<typeof setTimeout> | null = null;
        const clearGrace = (): void => {
            if (errorGrace !== null) clearTimeout(errorGrace);
            errorGrace = null;
        };
        const settleRefused = (): void => {
            errorGrace = null;
            if (settled) return;
            settled = true;
            this._refuse(reject, "WebSocket refused before the handshake (CSP, network).");
        };
        ws.onerror = () => {
            if (settled || errorGrace !== null) return;
            errorGrace = setTimeout(settleRefused, ERROR_WITHOUT_CLOSE_MS);
        };

        ws.onmessage = (ev) => {
            this._handleMessage(ev);
        };
    }

    /** Reports a refusal, and settles `connect()` when it is still waited for. */
    private _refuse(
        reject: (err: WsError) => void,
        message: string,
        code: WsError["code"] = "CONNECTION_REFUSED"
    ): void {
        this._state = "disconnected";
        const error: WsError = { code, message, transport: "native-ws" };
        this.onError?.(error);
        reject(error);
    }

    /**
     * The channel of a message that is not parsed: read at either end of it, where a server writes
     * it. Not found, any of the channels may have missed the message, and all are named.
     */
    private _channelsOf(text: string): string[] {
        const found = CHANNEL_FIRST.exec(text.slice(0, 999)) ?? CHANNEL_LAST.exec(text.slice(-999));
        return found?.[1] ? [found[1]] : [...this._handlers.keys()];
    }

    private _handleMessage(ev: MessageEvent): void {
        const data: unknown = ev.data;
        if (typeof data !== "string") return;
        if (this._ceiling.isOver(data, () => this._channelsOf(data))) return;
        // JSON that is not an object (`null`, a number) has neither member read below.
        let message: RawMessage | null;
        try {
            const parsed: unknown = JSON.parse(data);
            message = isRawMessage(parsed) ? parsed : null;
        } catch {
            // Non-JSON message — silently ignored, like one without a channel
            return;
        }

        // Pong response to our ping
        if (message?.type === "pong" && this._pingResolve) {
            this._pingResolve();
            this._pingResolve = null;
            return;
        }

        // Channel-routed message. No handler → silently ignored (per spec §5.2)
        const channel = message?.channel;
        if (typeof channel === "string") this._handlers.get(channel)?.(message?.payload);
    }
}
