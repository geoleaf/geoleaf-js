/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Network read of a join table — the URL check, the request, and a body read under a byte limit.
 *
 * - The URL is `https:`, or a path relative to the page that stays on its origin. Anything
 *   else (`javascript:`, `data:`, `file:`, `http:`, a protocol-relative `//host`) is refused
 *   BEFORE any request.
 * - The request carries no credentials: no cookie, no `Authorization` header. A table that
 *   needs a key is out of reach of a delivered page, which carries no secret.
 * - The byte limit is checked on `Content-Length` when there is one, then counted on the stream
 *   itself — a missing or lying header does not get around it.
 * - A timeout aborts a table that does not arrive.
 */

import { validateUrl } from "../../kernel/security/index.js";
import { JoinTableError, TABLE_TIMEOUT_MS } from "./table-limits.js";

const _SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** Checks a table URL and resolves it against the page; throws `url` on refusal. */
function _resolveTableUrl(url: string): string {
    const text = typeof url === "string" ? url.trim() : "";
    let href: string;
    try {
        href = validateUrl(text, undefined, { httpsOnly: _SCHEME.test(text) });
    } catch (err) {
        throw new JoinTableError("url", (err as Error).message);
    }
    const parsed = new URL(href);
    if (_SCHEME.test(text)) {
        if (parsed.protocol !== "https:") {
            throw new JoinTableError("url", `Only https: tables are read, not ${parsed.protocol}`);
        }
        return href;
    }
    const origin = globalThis.location?.origin;
    if (!origin || parsed.origin !== origin) {
        throw new JoinTableError("url", "A relative table URL must stay on the page's origin");
    }
    return href;
}

async function _readCapped(response: Response, maxBytes: number): Promise<Uint8Array> {
    const declared = Number(response.headers.get("content-length"));
    if (Number.isFinite(declared) && declared > maxBytes) {
        throw new JoinTableError("limit", `Table declares ${declared} bytes, over ${maxBytes}`);
    }
    if (!response.body) {
        const whole = new Uint8Array(await response.arrayBuffer());
        if (whole.byteLength > maxBytes) {
            throw new JoinTableError("limit", `Table is over ${maxBytes} bytes`);
        }
        return whole;
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
            await reader.cancel().catch(() => undefined);
            throw new JoinTableError("limit", `Table is over ${maxBytes} bytes`);
        }
        chunks.push(value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return bytes;
}

async function _request(href: string, signal: AbortSignal): Promise<Response> {
    try {
        return await fetch(href, { credentials: "omit", signal });
    } catch (err) {
        const reason = signal.aborted ? "timed out" : (err as Error).message;
        throw new JoinTableError("network", `Table request failed: ${reason}`);
    }
}

/**
 * Fetches a table and returns its text, decoded as UTF-8 (a byte-order mark is dropped).
 *
 * @param url - The declared `join.table.url`.
 * @param maxBytes - The byte limit of the layer.
 * @param timeoutMs - How long the table may take; defaults to {@link TABLE_TIMEOUT_MS}.
 * @returns The table's text.
 * @throws {JoinTableError} `url`, `network`, `http-status` or `limit`.
 * @example
 * const text = await fetchTableText("https://example.org/t.csv", 20 * 1024 * 1024);
 */
export async function fetchTableText(
    url: string,
    maxBytes: number,
    timeoutMs: number = TABLE_TIMEOUT_MS
): Promise<string> {
    const href = _resolveTableUrl(url);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const response = await _request(href, controller.signal);
        if (!response.ok) {
            throw new JoinTableError("http-status", `Table answered HTTP ${response.status}`);
        }
        const bytes = await _readCapped(response, maxBytes);
        return new TextDecoder("utf-8").decode(bytes);
    } catch (err) {
        if (err instanceof JoinTableError) throw err;
        throw new JoinTableError("network", `Table read failed: ${(err as Error).message}`);
    } finally {
        clearTimeout(timer);
    }
}
