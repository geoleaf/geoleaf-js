/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Byte ceiling on a remote answer.
 *
 * A layer's data comes from a host the profile names: its size is not ours to trust. `json()`
 * and `text()` read whatever the host sends, to the end, into memory — a host that never stops
 * sending takes the tab with it. The readers here count the bytes as they arrive, cancel the
 * stream at the ceiling and raise a NAMED error, so the failure reads as what it is.
 *
 * ⚠️ `Content-Length` is a shortcut, never the guard: an answer announcing more than the
 * ceiling is refused before a byte is read, but one announcing less is still counted.
 *
 * ⚠️ The ceiling is not a profile setting, on purpose: the profile is the party that names the
 * host. Callers pass a value they own, or take the default.
 *
 * 🛑 `geojson-worker.ts` carries its OWN copy of this read. It is emitted as a standalone
 * script, transpiled alone, and can import nothing: the two must move together.
 */

/** Ceiling applied when a caller passes none: 50 MiB per answer. */
export const DEFAULT_MAX_RESPONSE_BYTES = 50 * 1024 * 1024;

/**
 * A remote answer larger than its ceiling. The read was cancelled; nothing of it is kept.
 */
export class ResponseTooLargeError extends Error {
    /** The ceiling that was passed, in bytes. */
    readonly limit: number;
    /** Where the answer came from: origin and path only, never the query or credentials. */
    readonly url: string;

    /**
     * @param url - The address read, as requested; it is reduced before being kept.
     * @param limit - The ceiling, in bytes.
     */
    constructor(url: string, limit: number) {
        const address = _addressOf(url);
        super(`[GeoLeaf] The answer of "${address}" exceeds the ${limit}-byte ceiling.`);
        this.name = "ResponseTooLargeError";
        this.limit = limit;
        this.url = address;
    }
}

/** Origin and path of an address — what may be written in a message or a log. */
function _addressOf(url: string): string {
    try {
        const parsed = new URL(url, "http://relative.invalid");
        const path = parsed.pathname;
        return parsed.host === "relative.invalid" ? path : `${parsed.origin}${path}`;
    } catch {
        return "(unreadable address)";
    }
}

/**
 * The ceiling a read runs under: the caller's positive finite number, or the default — a
 * ceiling cannot be switched off.
 */
function _resolveMaxBytes(value: unknown): number {
    return typeof value === "number" && Number.isFinite(value) && value > 0
        ? value
        : DEFAULT_MAX_RESPONSE_BYTES;
}

/** Drops a stream the caller will not read, whatever the stream thinks of it. */
function _drop(body: ReadableStream<Uint8Array>): void {
    void body.cancel().catch(() => undefined);
}

/**
 * Reads a body as text under the ceiling.
 *
 * @returns The text, or `null` when the answer has no body readable as a stream.
 * @throws {ResponseTooLargeError} When the answer announces or serves more than `limit`.
 */
async function _readStream(response: Response, url: string, limit: number): Promise<string | null> {
    const body = response.body;
    if (!body || typeof body.getReader !== "function") return null;

    const announced = Number(response.headers?.get?.("content-length") ?? Number.NaN);
    if (Number.isFinite(announced) && announced > limit) {
        _drop(body);
        throw new ResponseTooLargeError(url, limit);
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
            // Counted BEFORE it is decoded: the chunk that crosses the ceiling is never kept.
            void reader.cancel().catch(() => undefined);
            throw new ResponseTooLargeError(url, limit);
        }
        text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
}

/**
 * Reads an answer as text, under a byte ceiling.
 *
 * An answer whose body cannot be read as a stream — an engine without `Response.body`, a test
 * double — is read by its own `text()`, unbounded: there is nothing to count.
 *
 * @param response - The answer, body not yet consumed.
 * @param url - The address it came from, for the error.
 * @param maxBytes - The ceiling, in bytes. Anything but a positive finite number takes
 *   {@link DEFAULT_MAX_RESPONSE_BYTES}.
 * @returns The decoded text. The promise rejects with a {@link ResponseTooLargeError} when the
 *   answer announces or serves more than the ceiling.
 * @example
 * const response = await fetch(url, { signal });
 * const gpx = await readTextWithin(response, url);
 */
export async function readTextWithin(
    response: Response,
    url: string,
    maxBytes?: number
): Promise<string> {
    const text = await _readStream(response, url, _resolveMaxBytes(maxBytes));
    return text ?? response.text();
}

/**
 * Reads an answer as JSON, under a byte ceiling.
 *
 * Same fallback as {@link readTextWithin}: without a body readable as a stream, the answer's
 * own `json()` is used, unbounded.
 *
 * @param response - The answer, body not yet consumed.
 * @param url - The address it came from, for the error.
 * @param maxBytes - The ceiling, in bytes. Anything but a positive finite number takes
 *   {@link DEFAULT_MAX_RESPONSE_BYTES}.
 * @returns The parsed value. The promise rejects with a {@link ResponseTooLargeError} when the
 *   answer announces or serves more than the ceiling, and with a `SyntaxError` when the text is
 *   not JSON.
 * @example
 * const response = await fetch(url, { signal });
 * const collection = await readJsonWithin(response, url);
 */
export async function readJsonWithin(
    response: Response,
    url: string,
    maxBytes?: number
): Promise<unknown> {
    const text = await _readStream(response, url, _resolveMaxBytes(maxBytes));
    if (text === null) return response.json();
    const parsed: unknown = JSON.parse(text);
    return parsed;
}
