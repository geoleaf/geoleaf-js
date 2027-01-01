/*!
 * @geoleaf-plugins/websocket
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * deferred-transport.ts — a transport whose code is fetched when it is first needed.
 *
 * Stands in for the real one from `init()` on, so that nothing else has to know about the wait:
 * a file that cannot be fetched is a connection that failed, retried like any other, and a
 * `destroy()` during the wait leaves no connection behind.
 */

import type {
    IWsTransport,
    MessageHandler,
    TransportConfig,
    TransportState,
    WsError,
} from "./i-ws-transport.js";

/** The transport of a factory that answers with a promise. */
export class DeferredTransport implements IWsTransport {
    private _inner: IWsTransport | null = null;
    private _isLoading = false;
    /** Changes at each connection asked for or given up: an answer of a former one is ignored. */
    private _turn = 0;

    onConnected: (() => void) | null = null;
    onDisconnected: ((reason: string) => void) | null = null;
    onError: ((error: WsError) => void) | null = null;
    onChannelRefused: ((channel: string, message: string) => void) | null = null;

    /**
     * @param _key - The name of the transport, for its errors.
     * @param _load - Asks the factory again.
     * @param _first - What it has already answered, used once.
     */
    constructor(
        private readonly _key: string,
        private readonly _load: () => Promise<IWsTransport>,
        private _first: Promise<IWsTransport> | null
    ) {}

    get state(): TransportState {
        return this._inner?.state ?? (this._isLoading ? "connecting" : "disconnected");
    }

    get usesAuth(): boolean {
        return this._inner?.usesAuth ?? false;
    }

    get hasOwnHeartbeat(): boolean {
        return this._inner?.hasOwnHeartbeat ?? false;
    }

    async connect(config: TransportConfig): Promise<void> {
        const turn = ++this._turn;
        if (!this._inner) {
            const pending = this._first ?? this._load();
            this._first = null;
            this._isLoading = true;
            const loaded = await pending.catch(() => null);
            if (turn !== this._turn) return;
            this._isLoading = false;
            if (!loaded) return this._fail();
            this._inner = this._adopt(loaded);
        }
        await this._inner.connect(config);
    }

    disconnect(reason?: string): void {
        this._turn++;
        this._isLoading = false;
        this._inner?.disconnect(reason);
    }

    subscribe(channel: string, handler: MessageHandler): () => void {
        // Before the code is there, nothing to do: every channel is subscribed again once connected.
        return this._inner?.subscribe(channel, handler) ?? ((): void => undefined);
    }

    send(channel: string, payload: unknown): void {
        if (!this._inner) throw new Error(`[${this._key}] Cannot send: transport not connected`);
        this._inner.send(channel, payload);
    }

    async ping(): Promise<void> {
        await this._inner?.ping();
    }

    private _fail(): Promise<never> {
        const error: WsError = {
            code: "CONNECTION_REFUSED",
            message:
                `The code of the "${this._key}" transport could not be loaded. ` +
                "Check that every file of the plugin's dist/ is served.",
            transport: this._key,
        };
        this.onError?.(error);
        return Promise.reject(error);
    }

    private _adopt(inner: IWsTransport): IWsTransport {
        inner.onConnected = () => this.onConnected?.();
        inner.onDisconnected = (reason) => this.onDisconnected?.(reason);
        inner.onError = (error) => this.onError?.(error);
        inner.onChannelRefused = (channel, message) => this.onChannelRefused?.(channel, message);
        return inner;
    }
}
