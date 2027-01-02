/*!
 * @geoleaf-plugins/realtime-layer
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * PollingSource — fetches a URL at a fixed interval and notifies handlers.
 *
 * - GeoJSON responses: forwarded as parsed JSON objects.
 * - Binary responses (GTFS-RT protobuf): forwarded as `ArrayBuffer`.
 * - Page visibility: polling is suspended when the tab is hidden and
 *   resumed when it becomes visible, avoiding unnecessary requests.
 * - Fallback URL: when provided, a snapshot served ONCE, and only while the
 *   primary has never answered (non-2xx or network error). After a first
 *   answer, an outage leaves the layer as it is: what was received is newer
 *   than any snapshot.
 * - Outage: said once, when the primary stops answering — a silence counts as one after
 *   15 seconds, or after the interval when it is longer, within a minute.
 * - One request at a time: a round that comes while the one before is still open is skipped.
 * - Never a copy: the primary is asked with `no-store`. The snapshot is a file of the profile, and
 *   may come from a cache: that is where it is found without a network.
 */

import type { IRealtimeSource } from "./i-realtime-source.js";
import { describeAddress, log } from "../log.js";
import { MAX_ANSWER_BYTES, pollingInterval } from "../polling-limits.js";
import { requestFeed } from "./feed-request.js";

/** How long a server may stay silent before it is said to be out… */
const SILENCE_MS = 15_000;
/** … and at most, however rare the rounds are. */
const MAX_SILENCE_MS = 60_000;

/**
 * Fetches a URL at a fixed interval and forwards each response to the handlers.
 *
 * The fallback transport: it needs nothing of the server beyond an HTTP endpoint, at the cost
 * of a latency bounded by the interval and of traffic that continues whether or not anything
 * changed. Prefer {@link SseSource} or {@link WebSocketSource} where the server supports them.
 */
export class PollingSource implements IRealtimeSource {
    private readonly _url: string;
    private readonly _intervalMs: number;
    private readonly _deadlineMs: number;
    private readonly _decoder: string;
    private readonly _fallbackUrl: string | undefined;

    private _handler: ((data: unknown, isFallback?: boolean) => void) | null = null;
    private _onOutage: (() => void) | null = null;
    private _onRecovery: (() => void) | null = null;
    /** The primary did not answer the last request. */
    private _isOut = false;
    private _timerId: ReturnType<typeof setInterval> | null = null;
    private _visibilityHandler: (() => void) | null = null;
    /**
     * The fallback snapshot has nothing left to bring: it was emitted already, or the
     * primary answered — and a snapshot served over an answer put back older values.
     */
    private _isFallbackSpent = false;

    /**
     * Cancellation of in-flight requests, carried by THIS source's lifecycle.
     *
     * 🛑 `stop()` did `clearInterval` + `removeEventListener` and **nothing
     * else**. It closed the front door — no more ticks, no more wake-ups on
     * `visibilitychange` — but not the request **already gone**: its
     * continuation calls `this._handler` back, which pushes data into a layer
     * the caller just stopped.
     *
     * 🛑 ONE CONTROLLER PER INSTANCE, AND THAT IS THE DIFFERENCE WITH
     * `legend.ts`. There the lifecycle owner is the **module** (one
     * controller, aborted by `_reset()`). Here it is the **instance**: two
     * `PollingSource`s on two different layers stop independently, and one
     * must not cancel the other's requests. The pattern is the same — *one
     * controller per lifecycle owner* — the owner is what changes.
     *
     * ⚠️ One per ROUND, and `null` between two: it also says that a request is
     * open, so that no second one is sent over a server that does not answer.
     * An aborted `AbortController` is aborted **for life**, and `start()`
     * after `stop()` is a NORMAL cycle here.
     */
    private _controller: AbortController | null = null;

    /**
     * @param url - The address asked at each round.
     * @param intervalMs - Time between two rounds, one second at least.
     * @param decoder - The name of the decoder the answers are for.
     * @param fallbackUrl - The snapshot shown while `url` has never answered.
     * @param _maxBytes - Largest answer read; a larger one counts as a failure.
     */
    constructor(
        url: string,
        intervalMs: number,
        decoder: string,
        fallbackUrl?: string,
        private readonly _maxBytes: number = MAX_ANSWER_BYTES
    ) {
        this._url = url;
        this._intervalMs = pollingInterval(intervalMs);
        this._deadlineMs = Math.min(Math.max(SILENCE_MS, this._intervalMs), MAX_SILENCE_MS);
        this._decoder = decoder;
        this._fallbackUrl = fallbackUrl;
    }

    onData(handler: (data: unknown, isFallback?: boolean) => void): void {
        this._handler = handler;
    }

    onOutage(handler: () => void): void {
        this._onOutage = handler;
    }

    onRecovery(handler: () => void): void {
        this._onRecovery = handler;
    }

    start(): void {
        if (this._timerId !== null) return;
        // Fetch immediately on start, then on each interval
        void this._round();
        this._timerId = setInterval(() => {
            if (document.visibilityState === "hidden") return;
            void this._round();
        }, this._intervalMs);

        // Suspend/resume on tab visibility change
        this._visibilityHandler = () => {
            if (document.visibilityState === "visible") {
                void this._round();
            }
        };
        document.addEventListener("visibilitychange", this._visibilityHandler);
    }

    stop(): void {
        if (this._timerId !== null) {
            clearInterval(this._timerId);
            this._timerId = null;
        }
        if (this._visibilityHandler) {
            document.removeEventListener("visibilitychange", this._visibilityHandler);
            this._visibilityHandler = null;
        }
        // The request already gone: the one `clearInterval` could not reach.
        if (this._controller) {
            this._controller.abort();
            this._controller = null;
        }
        this._endOutage();
    }

    /** The primary answers, or nothing is asked of it any more. */
    private _endOutage(): void {
        if (!this._isOut) return;
        this._isOut = false;
        this._onRecovery?.();
    }

    /** One round, unless the one before is still open. */
    private async _round(): Promise<void> {
        if (!this._handler || this._controller) return;
        const controller = new AbortController();
        this._controller = controller;
        try {
            await this._fetch(controller.signal);
        } finally {
            // Stopped, and maybe started again: the round in progress is then another one.
            if (this._controller === controller) this._controller = null;
        }
    }

    private async _fetch(signal: AbortSignal): Promise<void> {
        const primaryOk = await this._fetchOne(this._url, false, signal);
        if (primaryOk) {
            this._isFallbackSpent = true;
            this._endOutage();
            return;
        }
        // Stopped meanwhile: the request was cancelled, not refused.
        if (signal.aborted) return;
        // A device without network says so itself; every feed of the map would repeat it.
        if (!this._isOut && navigator.onLine) {
            this._isOut = true;
            this._onOutage?.();
        }
        if (this._fallbackUrl && !this._isFallbackSpent) {
            if (await this._fetchOne(this._fallbackUrl, true, signal)) this._isFallbackSpent = true;
        }
    }

    /**
     * Fetch a single URL, decode the payload and forward it to the handler.
     *
     * @returns `true` when the fetch returned 2xx and the handler was invoked.
     */
    private async _fetchOne(
        url: string,
        isFallback: boolean,
        signal: AbortSignal
    ): Promise<boolean> {
        const tag = isFallback ? "[fallback]" : "";
        try {
            const answer = await requestFeed(url, {
                deadlineMs: this._deadlineMs,
                maxBytes: this._maxBytes,
                signal,
                decoder: this._decoder,
                isLive: !isFallback,
            });
            if (!answer.ok) {
                log.warn(
                    `[realtime-layer][polling]${tag} ${describeAddress(url)} — HTTP ${answer.status}`
                );
                return false;
            }
            // 🛑 SECOND GUARD, AND IT IS NOT REDUNDANT WITH THE SIGNAL. Between
            // the response and this line there are TWO `await`s — reading the
            // body is itself asynchronous. `stop()` can land in that gap, and
            // `abort()` can no longer do anything: the request is done.
            // Without this test, `this._handler` would push data into a
            // stopped layer. ⚠️ Testing `this._handler` is NOT enough —
            // `stop()` does not reset it to `null`, and nulling it would break
            // the `stop()` → `start()` cycle.
            if (signal.aborted) return false;
            this._handler!(answer.data, isFallback);
            if (isFallback) {
                log.info(
                    `[realtime-layer][polling] using fallback snapshot ${describeAddress(url)}`
                );
            }
            return true;
        } catch (err) {
            // A cancellation is not a transport error: logging it as one
            // would surface a warning at every normal `stop()`.
            if ((err as Error | undefined)?.name === "AbortError") return false;
            log.warn(
                `[realtime-layer][polling]${tag} fetch error for ${describeAddress(url)}:`,
                err
            );
            return false;
        }
    }
}
