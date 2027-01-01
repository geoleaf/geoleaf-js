/*!
 * @geoleaf-plugins/websocket
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * socket-io.transport.ts — a Socket.IO connection: a channel is the name of an event.
 *
 * Fetched only when a configuration names `"socket.io"`. The reconnection of the library is off:
 * the plugin has its own, and two would answer the same outage.
 */

import { io, type Socket } from "socket.io-client";
import type {
    IWsTransport,
    JwtAuth,
    CredentialsAuth,
    MessageHandler,
    TransportConfig,
    TransportState,
    WsError,
} from "./i-ws-transport.js";
import { CONNECT_TIMEOUT_MS, HEARTBEAT_LOST, refusal } from "./library-transport.js";

/** Names the library keeps for itself: one of them is not a channel. */
const RESERVED = new Set([
    "connect",
    "connect_error",
    "disconnect",
    "disconnecting",
    "newListener",
    "removeListener",
]);

/** What the server reads as `socket.handshake.auth`. */
function handshakeOf(auth: JwtAuth | CredentialsAuth | undefined): Record<string, string> {
    if (!auth) return {};
    if (auth.type === "jwt") return { token: auth.token };
    return { username: auth.username, password: auth.password };
}

function addressOf({ url, socketIo }: TransportConfig): string {
    if (socketIo?.namespace === undefined) return url;
    return new URL(`/${socketIo.namespace.replace(/^\/+/, "")}`, url).href;
}

/** Transport on top of `socket.io-client`. */
export class SocketIoTransport implements IWsTransport {
    readonly usesAuth = true;
    /** The server pings, the library answers, and closes when the pings stop. */
    readonly hasOwnHeartbeat = true;

    private _socket: Socket | null = null;

    onConnected: (() => void) | null = null;
    onDisconnected: ((reason: string) => void) | null = null;
    onError: ((error: WsError) => void) | null = null;
    onChannelRefused: ((channel: string, message: string) => void) | null = null;

    get state(): TransportState {
        if (!this._socket) return "disconnected";
        return this._socket.connected ? "connected" : "connecting";
    }

    connect(config: TransportConfig): Promise<void> {
        if (this._socket) return Promise.resolve();
        return new Promise((resolve, reject) => {
            const socket = io(addressOf(config), {
                autoConnect: false,
                forceNew: true,
                reconnection: false,
                timeout: CONNECT_TIMEOUT_MS,
                transports: config.socketIo?.polling ? ["polling", "websocket"] : ["websocket"],
                auth: handshakeOf(config.auth),
                ...(config.socketIo?.path !== undefined && { path: config.socketIo.path }),
            });
            this._socket = socket;
            socket.on("connect", () => {
                if (this._socket !== socket) return;
                this.onConnected?.();
                resolve();
            });
            socket.on("connect_error", (cause: Error) => {
                if (this._socket !== socket) return;
                const error = this._refusal(socket, cause, config);
                this.disconnect();
                this.onError?.(error);
                reject(error);
            });
            socket.on("disconnect", (reason: string) => {
                if (this._socket !== socket) return;
                this._socket = null;
                this.onDisconnected?.(reason === "ping timeout" ? HEARTBEAT_LOST : reason);
            });
            socket.connect();
        });
    }

    disconnect(): void {
        const socket = this._socket;
        this._socket = null;
        socket?.disconnect();
    }

    subscribe(channel: string, handler: MessageHandler): () => void {
        const socket = this._socket;
        if (RESERVED.has(channel)) {
            this.onChannelRefused?.(channel, "Socket.IO keeps this name for itself.");
            return () => undefined;
        }
        const listener = (payload: unknown): void => handler(payload);
        socket?.on(channel, listener);
        return () => void socket?.off(channel, listener);
    }

    send(channel: string, payload: unknown): void {
        if (!this._socket?.connected) {
            throw new Error("[socket.io] Cannot send: transport not connected");
        }
        this._socket.emit(channel, payload);
    }

    /** Never asked: the connection has its own heartbeat. */
    ping(): Promise<void> {
        return Promise.resolve();
    }

    /**
     * A server that answers « no » has closed the socket (`active` is false): that is a refusal of
     * the handshake. Anything else is a server that could not be reached, and is tried again — a
     * namespace it does not know included.
     */
    private _refusal(socket: Socket, cause: Error, config: TransportConfig): WsError {
        const isDenied = !socket.active && cause.message !== "Invalid namespace";
        return isDenied
            ? refusal(config, {
                  code: "AUTH_FAILED",
                  message: `Refused by the server: ${cause.message}`,
                  transport: "socket.io",
              })
            : refusal(config, {
                  code: "CONNECTION_REFUSED",
                  message: cause.message,
                  transport: "socket.io",
              });
    }
}
