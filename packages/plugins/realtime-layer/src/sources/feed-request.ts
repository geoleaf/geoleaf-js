/*!
 * @geoleaf-plugins/realtime-layer
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * feed-request — one request to a feed: bounded in time and in size, and never answered by a copy.
 */

/** How a decoder wants the body. */
type BodyKind = "bytes" | "json" | "text";

/** What a request to a feed is made under. */
interface FeedRequest {
    /** Time given to the whole answer, body included, in milliseconds. */
    deadlineMs: number;
    /** Largest body read, in bytes. */
    maxBytes: number;
    /** The cancellation of the caller. */
    signal: AbortSignal;
    /** The name of the decoder the body is for. */
    decoder: string;
    /** Refuses every stored copy, the browser's and the service worker's. */
    isLive: boolean;
}

/** What came back: the body, or the status of a refusal. */
type FeedAnswer = { ok: true; data: unknown } | { ok: false; status: number };

/**
 * Asks a feed for its data.
 *
 * ⚠️ `no-store` is what makes a feed live. A service worker keeps what a page fetches, to serve it
 * without a network: asked for plainly, a feed whose server is down goes on delivering its last
 * answer as if it had just arrived, and nothing says it is out.
 *
 * @returns The answer. The promise rejects when the network fails, when the time is over, when the
 *   body is over the ceiling or cannot be read, and with an `AbortError` when the caller cancels.
 */
export async function requestFeed(url: string, request: FeedRequest): Promise<FeedAnswer> {
    const { signal: cancelled, deadlineMs } = request;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancel = (): void => undefined;
    // Raced rather than left to the signal alone: reading a body may not listen to it.
    const ended = new Promise<never>((_resolve, reject) => {
        const end = (reason: Error): void => {
            controller.abort();
            reject(reason);
        };
        cancel = () => end(new DOMException("Cancelled", "AbortError"));
        cancelled.addEventListener("abort", cancel, { once: true });
        timer = setTimeout(
            () => end(new Error(`no complete answer within ${deadlineMs} ms`)),
            deadlineMs
        );
    });
    try {
        return await Promise.race([_ask(url, request, controller.signal), ended]);
    } finally {
        clearTimeout(timer);
        cancelled.removeEventListener("abort", cancel);
        // Done with it, whatever the outcome: what is still arriving is not wanted.
        controller.abort();
    }
}

async function _ask(url: string, request: FeedRequest, signal: AbortSignal): Promise<FeedAnswer> {
    const live: RequestInit = request.isLive ? { cache: "no-store" } : {};
    const response = await fetch(url, { ...live, signal });
    if (!response.ok) return { ok: false, status: response.status };
    return { ok: true, data: await _readBody(response, request) };
}

/**
 * The body as the decoder needs it: bytes for GTFS-RT, parsed JSON for the JSON decoder and
 * for any JSON response, raw TEXT otherwise.
 *
 * ⚠️ A third-party decoder used to receive only parsed JSON, which made the « proprietary
 * format » `registerDecoder` advertises impossible over polling. A JSON response still
 * arrives parsed, so a decoder written for JSON keeps working.
 */
async function _readBody(response: Response, request: FeedRequest): Promise<unknown> {
    const kind = _kindOf(response, request.decoder);
    const bytes = await _readWithin(response, request.maxBytes);
    if (bytes === null) {
        // No stream to count: an engine without `Response.body`.
        if (kind === "bytes") return response.arrayBuffer();
        return kind === "json" ? response.json() : response.text();
    }
    if (kind === "bytes") return bytes.buffer;
    const text = new TextDecoder().decode(bytes);
    if (kind === "text") return text;
    const parsed: unknown = JSON.parse(text);
    return parsed;
}

function _kindOf(response: Response, decoder: string): BodyKind {
    if (decoder === "gtfs-rt") return "bytes";
    const type = response.headers?.get?.("content-type") ?? "";
    return decoder === "json" || type.includes("json") || type === "" ? "json" : "text";
}

/** Reads a body, counting it as it arrives; `null` when it cannot be read as a stream. */
async function _readWithin(
    response: Response,
    maxBytes: number
): Promise<Uint8Array<ArrayBuffer> | null> {
    const reader = response.body?.getReader?.();
    if (!reader) return null;
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
        const { done: isDone, value } = await reader.read();
        if (isDone) break;
        size += value.byteLength;
        if (size > maxBytes) {
            void reader.cancel().catch(() => undefined);
            throw new Error(`the answer is over ${maxBytes} bytes`);
        }
        chunks.push(value);
    }
    const whole = new Uint8Array(size);
    let at = 0;
    for (const chunk of chunks) {
        whole.set(chunk, at);
        at += chunk.byteLength;
    }
    return whole;
}
