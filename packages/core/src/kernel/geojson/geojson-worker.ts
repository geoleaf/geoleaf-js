/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf GeoJSON Web Worker
 * Executes fetch + JSON parse off the main thread.
 *
 * Protocole de messages :
 *   → { type: "fetch", url, layerId, chunkSize, maxBytes }
 *   ← { type: "chunk",    layerId, features: [...], index, total }
 *   ← { type: "done",     layerId, featureCount }
 *   ← { type: "error",    layerId, message, tooLarge? }
 *
 * Every answer is read under a byte ceiling (`maxBytes`, 50 MiB when the message carries
 * none): past it the read is cancelled and the error carries `tooLarge: { url, limit }`.
 *
 * When the Service Worker (core or full) is registered, the requests
 * fetch() requests here will be intercepted by the SW cache-first strategy.
 *
 * Version: __GEOLEAF_VERSION__
 */
// Worker globals (self, postMessage, importScripts…) are provided via the
// `**/geojson-worker.ts` override in eslint.config.mjs. The legacy
// `/* eslint-env worker */` directive is unsupported in flat config (error in ESLint 10).
"use strict";

/** Default chunk size (number of features per message) */
const DEFAULT_CHUNK_SIZE = 500;

/** Allowed protocols for fetch requests */
const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);

/**
 * Validates a URL before handing it to fetch().
 * Blocks dangerous protocols (javascript:, data:, file:, blob:, etc.).
 *
 * @param {string} url - URL to validate
 * @returns {string} Validated URL
 * @throws {Error} When the URL is invalid or uses a forbidden protocol
 */
function validateWorkerUrl(url: unknown): string {
    if (!url || typeof url !== "string") {
        throw new Error("URL must be a non-empty string");
    }

    const trimmed = url.trim();

    // Relative URLs are allowed (resolved against worker origin).
    // This includes paths starting with /, ./, ../ OR bare relative paths (e.g. "profiles/tourism/...").
    // A relative URL has no protocol separator "://" so it cannot contain a dangerous scheme.
    if (!trimmed.includes("://")) {
        return trimmed;
    }

    try {
        const parsed = new URL(trimmed);
        if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
            throw new Error(
                'Protocol "' +
                    parsed.protocol +
                    '" not allowed. Only http: and https: are permitted.'
            );
        }
        return parsed.href;
    } catch (e: unknown) {
        throw new Error("Invalid URL: " + (e instanceof Error ? e.message : String(e)), {
            cause: e,
        });
    }
}

/** Shape of an inbound worker message (fetch / fetch-text / ping). */
interface WorkerInMessage {
    type?: string;
    url?: unknown;
    layerId?: unknown;
    chunkSize?: unknown;
    /** Byte ceiling of the answer; anything but a positive finite number takes the default. */
    maxBytes?: unknown;
    headers?: Record<string, string>;
}

// ─── Byte ceiling ───────────────────────────────────────────────────────────────
//
// 🛑 A COPY, and it has to be one: this file is emitted as a standalone script, transpiled
// alone, and can import nothing. Its sibling is `response-ceiling.ts`, in this directory — the
// two must move together (same default, same counting, same message).

/** Ceiling applied when the message carries none: 50 MiB per answer. */
const DEFAULT_MAX_RESPONSE_BYTES = 50 * 1024 * 1024;

/** An answer larger than its ceiling: what the main thread needs to rebuild the named error. */
class WorkerResponseTooLarge extends Error {
    readonly tooLarge: { url: string; limit: number };

    constructor(url: string, limit: number) {
        let address = "(unreadable address)";
        try {
            const parsed = new URL(url, "http://relative.invalid");
            address =
                parsed.host === "relative.invalid"
                    ? parsed.pathname
                    : parsed.origin + parsed.pathname;
        } catch {
            /* keep the placeholder */
        }
        super('[GeoLeaf] The answer of "' + address + '" exceeds the ' + limit + "-byte ceiling.");
        this.tooLarge = { url: address, limit: limit };
    }
}

/**
 * Reads an answer as text under the message's byte ceiling.
 *
 * @param response - The answer, body not yet consumed.
 * @param url - The address it came from, for the error.
 * @param maxBytes - The ceiling the message carries.
 * @returns The text, or `null` when the answer has no body readable as a stream — the caller
 *   then reads it by `json()` / `text()`, unbounded.
 * @throws {WorkerResponseTooLarge} When the answer announces or serves more than the ceiling.
 */
async function readWithin(
    response: Response,
    url: string,
    maxBytes: unknown
): Promise<string | null> {
    const body = response.body;
    if (!body || typeof body.getReader !== "function") return null;
    const limit =
        typeof maxBytes === "number" && Number.isFinite(maxBytes) && maxBytes > 0
            ? maxBytes
            : DEFAULT_MAX_RESPONSE_BYTES;

    const announced = Number(response.headers?.get?.("content-length") ?? Number.NaN);
    if (Number.isFinite(announced) && announced > limit) {
        void body.cancel().catch(() => undefined);
        throw new WorkerResponseTooLarge(url, limit);
    }

    const reader = body.getReader();
    const decoder = new TextDecoder();
    let received = 0;
    let text = "";
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        received += value.byteLength;
        if (received > limit) {
            void reader.cancel().catch(() => undefined);
            throw new WorkerResponseTooLarge(url, limit);
        }
        text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
}

/** Posts a failure, with what names an answer cut at its ceiling when that is the cause. */
function postFailure(layerId: unknown, err: unknown): void {
    self.postMessage({
        type: "error",
        layerId: layerId,
        message: (err instanceof Error ? err.message : String(err)) || String(err),
        ...(err instanceof WorkerResponseTooLarge && { tooLarge: err.tooLarge }),
    });
}

function _normalizeFeatures(data: unknown): unknown[] {
    const d = data as { type?: string; features?: unknown[] } | null | undefined;
    if (d?.type === "FeatureCollection" && Array.isArray(d.features)) return d.features;
    if (d?.type === "Feature") return [d];
    if (Array.isArray(data)) return data;
    return Array.isArray(d?.features) ? d.features : [];
}

/**
 * Handles a "fetch" message: downloads, parses and returns the data in chunks.
 *
 * @param {Object} msg - Received message data
 */
async function handleFetch(msg: WorkerInMessage) {
    const { url, layerId, chunkSize } = msg;
    const size = typeof chunkSize === "number" && chunkSize > 0 ? chunkSize : DEFAULT_CHUNK_SIZE;

    try {
        const validatedUrl = validateWorkerUrl(url);
        const response = await fetch(
            validatedUrl,
            msg.headers ? { headers: msg.headers } : undefined
        );
        if (!response.ok) {
            throw new Error("HTTP " + response.status + " for " + url);
        }

        const body = await readWithin(response, validatedUrl, msg.maxBytes);
        const data: unknown = body === null ? await response.json() : JSON.parse(body);

        // Normaliser en FeatureCollection
        const features = _normalizeFeatures(data);

        const total = features.length;

        // Send the features in chunks so postMessage never blocks
        for (let i = 0; i < total; i += size) {
            const chunk = features.slice(i, i + size);
            self.postMessage({
                type: "chunk",
                layerId: layerId,
                features: chunk,
                index: Math.floor(i / size),
                total: total,
            });
        }

        // Signal de fin
        self.postMessage({
            type: "done",
            layerId: layerId,
            featureCount: total,
        });
    } catch (err: unknown) {
        postFailure(layerId, err);
    }
}

/**
 * Handles a "fetch-text" message: downloads a text file (e.g. GPX) and returns it.
 * Perf 6.3.1: off-load the GPX network call to the Worker — DOMParser parsing stays on the main thread.
 *
 * @param {Object} msg - Received message data
 */
async function handleFetchText(msg: WorkerInMessage) {
    const { url, layerId } = msg;

    try {
        const validatedUrl = validateWorkerUrl(url);
        const response = await fetch(
            validatedUrl,
            msg.headers ? { headers: msg.headers } : undefined
        );
        if (!response.ok) {
            throw new Error("HTTP " + response.status + " for " + url);
        }

        const text =
            (await readWithin(response, validatedUrl, msg.maxBytes)) ?? (await response.text());

        self.postMessage({
            type: "text-done",
            layerId: layerId,
            text: text,
        });
    } catch (err: unknown) {
        postFailure(layerId, err);
    }
}

/**
 * Listnsur de messages main.
 */
self.onmessage = function (event: MessageEvent) {
    const msg = event.data as WorkerInMessage;
    if (!msg || !msg.type) return;

    switch (msg.type) {
        case "fetch":
            // Both handlers wrap their whole body in try/catch and report failures via
            // `self.postMessage({ type: "error", … })`, so they cannot reject. A message
            // dispatcher has nothing to await either — the reply travels by postMessage.
            void handleFetch(msg);
            break;

        case "fetch-text":
            // Perf 6.3.1: Fetch GPX text off-thread (see the note above on `void`)
            void handleFetchText(msg);
            break;

        case "ping":
            self.postMessage({ type: "pong" });
            break;

        default:
            self.postMessage({
                type: "error",
                layerId: msg.layerId || null,
                message: "Unknown message type: " + msg.type,
            });
    }
};
