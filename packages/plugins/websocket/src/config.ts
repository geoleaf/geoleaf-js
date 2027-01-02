/*!
 * @geoleaf-plugins/websocket
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * config.ts — WsPluginConfig definition, defaults, and validation.
 */

import type {
    CredentialsAuth,
    JwtAuth,
    MqttOptions,
    SocketIoOptions,
    WsError,
    WsErrorCode,
} from "./transports/i-ws-transport.js";

// ─── Sub-configs ──────────────────────────────────────────────────────────────

/** Reconnection backoff configuration. */
export interface ReconnectConfig {
    /** Initial delay before first retry. Default: 1000 ms. */
    initialDelayMs?: number;
    /** Maximum delay cap (exponential backoff ceiling). Default: 30000 ms. */
    maxDelayMs?: number;
    /** Maximum retry count. 0 = infinite (suitable for offline-first PWAs). Default: 10. */
    maxRetries?: number;
}

/** Heartbeat keep-alive configuration. */
export interface HeartbeatConfig {
    /** Enable or disable heartbeat entirely. */
    enabled: boolean;
    /** Ping interval in ms. Default: 25000. */
    intervalMs?: number;
    /** Timeout to wait for pong before declaring the connection lost. Default: 5000. Must be < intervalMs. */
    timeoutMs?: number;
}

// ─── Main config ──────────────────────────────────────────────────────────────

/** Full plugin configuration passed to GeoLeaf.Ws.init(). */
export interface WsPluginConfig {
    /**
     * Transport key. Built-in: "native-ws", "socket.io", "mqtt".
     * Custom transports registered via registerTransport() are also valid.
     */
    transport: string;
    /**
     * Endpoint URL: wss://, or https:// for "socket.io". Plain ws:// or http:// in development
     * only, and never with a credential unless the server is this machine.
     */
    url: string;
    /**
     * Auth configuration, given by the application at run time: never written in a profile. Used
     * by "socket.io" and "mqtt"; "native-ws" says it ignores it.
     */
    auth?: JwtAuth | CredentialsAuth;
    /** Options of "socket.io". */
    socketIo?: SocketIoOptions;
    /** Options of "mqtt". */
    mqtt?: MqttOptions;
    /** Reconnection strategy. */
    reconnect?: ReconnectConfig;
    /** Heartbeat keep-alive. */
    heartbeat?: HeartbeatConfig;
    /** Queue outgoing messages during disconnection. Default: true. */
    queueOnDisconnect?: boolean;
    /** Maximum messages held in the send queue. Default: 100. */
    maxQueueSize?: number;
    /**
     * Largest message read, in bytes; a larger one is set aside with a warning and
     * `geoleaf:ws:message-dropped`. Default: 32 MiB.
     * "socket.io" does not apply it: its library hands over messages already decoded.
     */
    maxMessageBytes?: number;
    /**
     * Lets the channels written in a profile hold wildcards (`+`, `#`, `$share/`), through which a
     * layer listens to every channel the account may read. Default: false. The application's own
     * subscriptions are not concerned.
     */
    allowProfileWildcards?: boolean;
}

// ─── Defaults ─────────────────────────────────────────────────────────────────

/** Fully-resolved plugin config with all defaults applied. */
export interface ResolvedWsConfig {
    transport: string;
    url: string;
    auth?: WsPluginConfig["auth"];
    socketIo?: SocketIoOptions;
    mqtt?: MqttOptions;
    reconnect: Required<ReconnectConfig>;
    heartbeat: { enabled: boolean; intervalMs: number; timeoutMs: number };
    queueOnDisconnect: boolean;
    maxQueueSize: number;
    /** As declared: what measures the messages judges it, and holds the default. */
    maxMessageBytes?: number;
    allowProfileWildcards: boolean;
}

/** Apply defaults to a validated WsPluginConfig. */
export function applyDefaults(config: WsPluginConfig): ResolvedWsConfig {
    const { reconnect, heartbeat } = config;
    return {
        transport: config.transport,
        url: config.url,
        auth: config.auth,
        ...(config.socketIo && { socketIo: config.socketIo }),
        ...(config.mqtt && { mqtt: config.mqtt }),
        reconnect: {
            initialDelayMs: reconnect?.initialDelayMs ?? 1000,
            maxDelayMs: reconnect?.maxDelayMs ?? 30000,
            maxRetries: reconnect?.maxRetries ?? 10,
        },
        heartbeat: {
            enabled: heartbeat?.enabled ?? false,
            intervalMs: heartbeat?.intervalMs ?? 25000,
            timeoutMs: heartbeat?.timeoutMs ?? 5000,
        },
        queueOnDisconnect: config.queueOnDisconnect ?? true,
        maxQueueSize: config.maxQueueSize ?? 100,
        ...(config.maxMessageBytes !== undefined && { maxMessageBytes: config.maxMessageBytes }),
        allowProfileWildcards: config.allowProfileWildcards === true,
    };
}

// ─── Validation ───────────────────────────────────────────────────────────────

/** Addresses that travel in clear. */
const IN_CLEAR = /^(ws|http|mqtt|tcp):$/i;
/** The names of this machine: what is sent there does not leave it. */
const LOOPBACK = /^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost)$/i;
/** A parameter of an address that carries a credential. */
const CREDENTIAL_KEY =
    /^(access_?token|token|jwt|auth|authorization|api_?key|key|secret|password)$/i;
/** The only addresses a page reaches an MQTT server by. */
const WEBSOCKET = /^\s*wss?:\/\//i;

/** Thrown when the provided WsPluginConfig fails validation. */
export class WsConfigError extends Error {
    readonly wsError: WsError;
    constructor(code: WsErrorCode, message: string, transport: string) {
        super(message);
        this.name = "WsConfigError";
        this.wsError = { code, message, transport };
    }
}

/** The address as the browser will read it, blanks and page included; `null` when it cannot. */
function readAddress(url: string): URL | null {
    try {
        return new URL(url, typeof location === "undefined" ? undefined : location.href);
    } catch {
        return null;
    }
}

/** Whether the configuration sends a credential: its own member, or one written in the address. */
function carriesCredential(config: WsPluginConfig, address: URL): boolean {
    if (config.auth || address.username || address.password) return true;
    return [...address.searchParams.keys()].some((key) => CREDENTIAL_KEY.test(key));
}

/**
 * Refuses an address in clear where it must not be used: in production, on an https page, and with
 * a credential anywhere but on this machine.
 */
function assertEncrypted(config: WsPluginConfig, transport: string): void {
    const address = readAddress(config.url);
    if (!address || !IN_CLEAR.test(address.protocol)) return;
    const expected = `Use ${transport === "socket.io" ? "https://" : "wss://"} URL.`;
    // ⚠️ The `process` test is inert in a browser bundle (no `process` there): alone, it never
    // refused anything where it mattered. A `ws://` endpoint under an https page is refused by
    // the browser anyway, or silently upgraded by the page's `upgrade-insecure-requests` — said
    // here, with the reason, instead.
    const isHttpsPage = typeof location !== "undefined" && location.protocol === "https:";
    const isProduction = typeof process !== "undefined" && process.env["NODE_ENV"] === "production";
    if (isProduction || isHttpsPage) refuse(`TLS required in production. ${expected}`, transport);
    if (carriesCredential(config, address) && !LOOPBACK.test(address.hostname)) {
        refuse(`A credential would travel in clear. ${expected}`, transport);
    }
}

/** Refuses a configuration, and says why. */
function refuse(message: string, transport: string): never {
    throw new WsConfigError("CONNECTION_REFUSED", message, transport);
}

/**
 * Validate a WsPluginConfig.
 * Throws WsConfigError on the first rule violation.
 * Does NOT check if the transport key is registered — that is the responsibility
 * of TransportRegistry at create() time.
 *
 * Rules:
 *   1. url in clear ("ws://", "http://", "mqtt://") in production, on an https page, or with a
 *      credential unless the server is this machine (localhost, 127.0.0.1, ::1, *.localhost), and
 *      any address but a WebSocket's for "mqtt" → CONNECTION_REFUSED
 *   2. heartbeat enabled + timeoutMs >= intervalMs → CONNECTION_REFUSED
 */
export function validateConfig(config: WsPluginConfig): void {
    const transport = config.transport ?? "unknown";

    // Rule 1 — TLS
    assertEncrypted(config, transport);
    if (transport === "mqtt" && !WEBSOCKET.test(config.url)) {
        refuse("A page reaches MQTT over WebSocket only. Use wss:// URL.", transport);
    }

    // Rule 2 — heartbeat timeoutMs < intervalMs
    const { enabled, intervalMs, timeoutMs } = applyDefaults(config).heartbeat;
    if (enabled && timeoutMs >= intervalMs) {
        refuse("heartbeat.timeoutMs must be less than intervalMs.", transport);
    }
}
