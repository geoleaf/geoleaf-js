/*!
 * @geoleaf-plugins/websocket
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * mqtt.transport.ts — MQTT over a WebSocket: a channel is a topic, wildcards included.
 *
 * Fetched only when a configuration names `"mqtt"`. The reconnection, the offline queue and the
 * subscriptions of the library are off: the plugin has its own, and two would answer the same
 * outage. Its timers run in the page, never in a `blob:` worker a content policy would refuse.
 */

import mqtt, { type MqttClient } from "mqtt";
import type {
    IWsTransport,
    MessageHandler,
    MqttOptions,
    TransportConfig,
    TransportState,
    WsError,
} from "./i-ws-transport.js";
import { CONNECT_TIMEOUT_MS, HEARTBEAT_LOST, refusal } from "./library-transport.js";
import { covers, decode, encode } from "./topic-filter.js";
import { MessageCeiling } from "../message-ceiling.js";
import type { DropReport } from "../drop-report.js";

/** « Bad credentials » and « not authorized », in MQTT 3.1.1 then in MQTT 5. */
const DENIED = new Set([4, 5, 134, 135]);
/** From this value on, the server has refused the subscription. */
const REFUSED_QOS = 128;
const DEFAULT_KEEP_ALIVE_MS = 60_000;
/** How close the copies of one message arrive, when the server sends one per subscription. */
const COPIES_WITHIN_MS = 50;

/** The number the server gave with its refusal, when it did. */
function codeOf(cause: unknown): number | undefined {
    if (typeof cause !== "object" || cause === null || !("code" in cause)) return undefined;
    return typeof cause.code === "number" ? cause.code : undefined;
}

/** A name for this connection that says nothing of the device or its user. */
function randomClientId(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(8));
    return `gl-${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/** MQTT 3.1.1 refuses a password without a name: a token travels as the password of one. */
function credentialsOf({ auth, mqtt: options }: TransportConfig): {
    username?: string;
    password?: string;
} {
    if (!auth) return {};
    if (auth.type === "jwt") return { username: options?.username ?? "jwt", password: auth.token };
    return { username: auth.username, password: auth.password };
}

function open(config: TransportConfig): MqttClient {
    const keepAlive = config.keepAliveMs ?? DEFAULT_KEEP_ALIVE_MS;
    return mqtt.connect(config.url, {
        clientId: config.mqtt?.clientId ?? randomClientId(),
        ...credentialsOf(config),
        protocolVersion: config.mqtt?.protocolVersion ?? 4,
        keepalive: Math.max(1, Math.round(keepAlive / 1000)),
        clean: true,
        connectTimeout: CONNECT_TIMEOUT_MS,
        reconnectPeriod: 0,
        resubscribe: false,
        queueQoSZero: false,
        timerVariant: "native",
        // The library writes each packet, password included, to whoever turns its traces on.
        log: () => undefined,
    });
}

/** Transport on top of `mqtt`. */
export class MqttTransport implements IWsTransport {
    readonly usesAuth = true;
    /** The library sends `PINGREQ`, and closes when no answer comes. */
    readonly hasOwnHeartbeat = true;

    private _client: MqttClient | null = null;
    private _options: MqttOptions = {};
    private _ceiling: MessageCeiling;
    private readonly _handlers = new Map<string, MessageHandler>();
    /** Copies still expected of a message already delivered. */
    private readonly _copies = new Map<string, { left: number; until: number }>();

    /** @param _report - How a message set aside is said. */
    constructor(private readonly _report: DropReport) {
        this._ceiling = new MessageCeiling("mqtt", _report);
    }

    onConnected: (() => void) | null = null;
    onDisconnected: ((reason: string) => void) | null = null;
    onError: ((error: WsError) => void) | null = null;
    onChannelRefused: ((channel: string, message: string) => void) | null = null;

    get state(): TransportState {
        if (!this._client) return "disconnected";
        return this._client.connected ? "connected" : "connecting";
    }

    connect(config: TransportConfig): Promise<void> {
        if (this._client) return Promise.resolve();
        this._options = config.mqtt ?? {};
        this._ceiling = new MessageCeiling("mqtt", this._report, config.maxMessageBytes);
        return new Promise((resolve, reject) => {
            const client = open(config);
            this._client = client;
            let hasConnected = false;
            let lost = "connection closed";
            const isCurrent = (): boolean => this._client === client;
            const refuse = (error: WsError): void => {
                this.disconnect();
                this.onError?.(error);
                reject(error);
            };
            client.on("connect", () => {
                if (!isCurrent()) return;
                hasConnected = true;
                this.onConnected?.();
                resolve();
            });
            client.on("error", (cause) => {
                if (!isCurrent()) return;
                // Once connected, the library closes after an error: `close` says it once.
                if (hasConnected) lost = /keepalive/i.test(cause.message) ? HEARTBEAT_LOST : lost;
                else refuse(this._refusal(cause, config));
            });
            client.on("close", () => {
                if (!isCurrent()) return;
                if (!hasConnected) {
                    refuse(this._refusal(new Error("The server closed the connection."), config));
                    return;
                }
                this.disconnect();
                this.onDisconnected?.(lost);
            });
            client.on("message", (topic, bytes) => {
                if (isCurrent()) this._deliver(topic, bytes);
            });
        });
    }

    disconnect(): void {
        const client = this._client;
        this._client = null;
        this._copies.clear();
        client?.end(true);
    }

    subscribe(channel: string, handler: MessageHandler): () => void {
        const client = this._client;
        this._handlers.set(channel, handler);
        if (client?.connected) {
            client.subscribe(channel, { qos: this._qosOf(channel) }, (error, granted) => {
                const isRefused = granted?.some(({ qos }) => qos >= REFUSED_QOS) ?? false;
                if (this._client !== client || !client.connected || !(error || isRefused)) return;
                this.onChannelRefused?.(channel, error?.message ?? "Subscription refused.");
            });
        }
        return () => {
            if (this._handlers.get(channel) !== handler) return;
            this._handlers.delete(channel);
            if (this._client === client && client?.connected) client.unsubscribe(channel);
        };
    }

    send(channel: string, payload: unknown): void {
        if (!this._client?.connected) {
            throw new Error("[mqtt] Cannot send: transport not connected");
        }
        if (/[+#]/.test(channel)) {
            throw new Error(`[mqtt] Cannot send to "${channel}": a topic holds no wildcard`);
        }
        this._client.publish(channel, encode(payload), { qos: this._qosOf(channel) });
    }

    /** Never asked: the connection has its own heartbeat. */
    ping(): Promise<void> {
        return Promise.resolve();
    }

    private _qosOf(channel: string): 0 | 1 | 2 {
        return this._options.qosByTopic?.[channel] ?? this._options.qos ?? 0;
    }

    private _deliver(topic: string, bytes: Uint8Array): void {
        const handlers = [...this._handlers].filter(([filter]) => covers(filter, topic));
        if (handlers.length === 0) return;
        if (this._ceiling.isOver(bytes, () => handlers.map(([filter]) => filter))) return;
        const payload = decode(bytes);
        if (handlers.length > 1 && this._isCopy(topic, String(bytes), handlers.length)) return;
        for (const [, handler] of handlers) handler(payload, topic);
    }

    /**
     * Subscriptions that overlap (`sensors/#` and `sensors/12`): MQTT lets the server send the
     * message once, or once per subscription. The first copy is given to every receiver; the
     * others, which follow it at once, are dropped.
     */
    private _isCopy(topic: string, bytes: string, receivers: number): boolean {
        const now = performance.now();
        for (const [key, { until }] of this._copies) if (until < now) this._copies.delete(key);
        const key = `${topic}\n${bytes}`;
        const known = this._copies.get(key);
        if (known && known.left > 0) {
            known.left--;
            return true;
        }
        this._copies.set(key, { left: receivers - 1, until: now + COPIES_WITHIN_MS });
        return false;
    }

    private _refusal(cause: Error, config: TransportConfig): WsError {
        const isDenied = DENIED.has(codeOf(cause) ?? 0);
        const code = isDenied ? "AUTH_FAILED" : "CONNECTION_REFUSED";
        const message = cause.message || "The server could not be reached.";
        return refusal(config, { code, message, transport: "mqtt" });
    }
}
