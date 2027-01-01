/*!
 * @geoleaf-plugins/realtime-layer
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * SseSource — consumes an SSE (`text/event-stream`) endpoint using the native
 * `EventSource` browser API and notifies handlers for each incoming `message`
 * event.
 *
 * The raw event data string is forwarded as-is to the registered handler;
 * the decoder (usually `JsonDecoder`) is responsible for parsing it.
 */

import type { IRealtimeSource } from "./i-realtime-source.js";
import { describeAddress, log } from "../log.js";
import { OutageWatch } from "./outage-watch.js";

/** `EventSource.CLOSED`: the browser gave up, it will not reconnect. */
const CLOSED = 2;

/**
 * Consumes a `text/event-stream` endpoint through the browser's native `EventSource`.
 *
 * Server-push without the bidirectionality of a socket — the right choice when updates only
 * ever flow server → client. Reconnection is handled by `EventSource` itself, which is why
 * this source carries no retry logic of its own. It reports an outage when the browser gave up, or
 * when an attempt to reconnect failed too: a stream the server closes and reopens is not one.
 */
export class SseSource implements IRealtimeSource {
    private readonly _url: string;

    private _handler: ((data: unknown) => void) | null = null;
    private _es: EventSource | null = null;
    private readonly _outage = new OutageWatch();
    /** The stream was cut, and has not been opened since. */
    private _isCut = false;

    constructor(url: string) {
        this._url = url;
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
        if (this._es) return true;
        if (typeof EventSource === "undefined") {
            log.error(
                `[realtime-layer][sse] EventSource is not available in this environment. ` +
                    `Cannot open SSE connection to ${describeAddress(this._url)}.`
            );
            return false;
        }
        const es = new EventSource(this._url);
        this._es = es;

        es.onmessage = (ev: MessageEvent) => {
            if (this._handler) this._handler(ev.data);
        };

        es.onopen = () => this._answers();

        es.onerror = () => {
            const isClosed = es.readyState === CLOSED;
            log.warn(
                `[realtime-layer][sse] Connection error for ${describeAddress(this._url)}. ` +
                    (isClosed
                        ? `The browser closed the stream and will not reconnect.`
                        : `EventSource will attempt to reconnect automatically.`)
            );
            if (isClosed || this._isCut) this._outage.failed(isClosed);
            this._isCut = true;
        };
        return true;
    }

    stop(): void {
        if (this._es) {
            this._es.close();
            this._es = null;
        }
        this._answers();
    }

    /** Nothing is cut any more: the next error is the first of a new outage. */
    private _answers(): void {
        this._isCut = false;
        this._outage.reset();
    }
}
