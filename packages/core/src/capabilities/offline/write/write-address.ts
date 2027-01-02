/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description The address of a write: judged once, then built, never concatenated.
 *
 * A write names the row it touches through the QUERY of its address (`?id=eq.42`). Glued onto
 * the declared endpoint as text, that filter goes wherever the endpoint's own punctuation sends
 * it: after a `#` it is a fragment, which never leaves the browser, and after a `?` it joins
 * parameters nobody chose. The request that reaches the server is then an unfiltered `DELETE` or
 * `PATCH` on the whole collection — and a stray `#` at the end of a line of JSON is enough.
 *
 * Two rules close the class:
 *
 * - **An endpoint carries neither a query nor a fragment.** One that does is refused, by name,
 *   and the layer is not writable: nothing is sent. It is not repaired — dropping a `?select=…`
 *   the author wrote would send a request they did not describe.
 * - **A filter is appended through `URL.searchParams`**, which encodes it and cannot put it
 *   anywhere else than the query.
 *
 * A third one is the host's to switch on: the list of origins the page may write to
 * (`kernel/shared/write-origins-seam.ts`). Without a list every origin is written to, and a
 * write that leaves the page's own origin is said once in the log; with one, an origin outside
 * it is refused.
 */

import { Log } from "../../../utils/log/index.js";
import { WriteOriginsContract } from "../../../kernel/shared/write-origins-seam.js";

/**
 * Why an endpoint is not written to:
 * - `unreadable` — it is not an `http(s)` address, absolute or relative to the page;
 * - `query` — it carries a `?`;
 * - `fragment` — it carries a `#`;
 * - `origin` — the host listed the origins it writes to, and this one is not among them.
 */
export type WriteAddressRefusal = "unreadable" | "query" | "fragment" | "origin";

/** What judging an endpoint gives: the absolute address to build requests on, or the refusal. */
type WriteAddress =
    | { readonly ok: true; readonly href: string; readonly origin: string }
    | { readonly ok: false; readonly reason: WriteAddressRefusal };

/** Origins already reported as written to without a list — once each. */
const _saidOrigins = new Set<string>();

/** The address a relative endpoint is resolved against: the document's, as `fetch` does. */
function _pageBase(): string | undefined {
    const scope = globalThis as { document?: { baseURI?: string }; location?: { href?: string } };
    return scope.document?.baseURI ?? scope.location?.href;
}

/** The origin of the page, or `null` outside a page. */
function _pageOrigin(): string | null {
    const base = _pageBase();
    if (!base) return null;
    try {
        return new URL(base).origin;
    } catch {
        return null;
    }
}

/** The endpoint as an `http(s)` URL, or `null` when it cannot be read as one. */
function _parse(endpoint: string): URL | null {
    try {
        const url = new URL(endpoint, _pageBase());
        return url.protocol === "https:" || url.protocol === "http:" ? url : null;
    } catch {
        return null;
    }
}

/** Whether the host's list, if any, lets the page write to `origin`. Says a first crossing. */
function _originAllowed(origin: string): boolean {
    const page = _pageOrigin();
    if (origin === page) return true;
    const listed = WriteOriginsContract._get();
    if (listed !== null) return listed.includes(origin);
    if (page !== null && !_saidOrigins.has(origin)) {
        _saidOrigins.add(origin);
        Log.warn(
            `[Offline.Write] captures are written to another origin than the page's: ${origin}. ` +
                "No list of write origins is set (GeoLeaf.Sync.setWriteOrigins): every origin a " +
                "profile names is accepted."
        );
    }
    return true;
}

/**
 * Judges the endpoint a layer declares for its writes.
 *
 * The text is looked at before it is parsed: `new URL("https://host/rows#")` reports an empty
 * fragment, and the `#` that sends a filter astray is exactly that one.
 *
 * @param endpoint - `write.endpoint` as declared: absolute, or relative to the page.
 * @returns The absolute address and its origin, or the reason it is refused.
 * @example
 * judgeWriteAddress("https://api.example.org/rows");  // { ok: true, href: "https://api.example.org/rows", origin: "https://api.example.org" }
 * judgeWriteAddress("https://api.example.org/rows#"); // { ok: false, reason: "fragment" }
 */
export function judgeWriteAddress(endpoint: string): WriteAddress {
    if (typeof endpoint !== "string" || endpoint.trim() === "") {
        return { ok: false, reason: "unreadable" };
    }
    const url = _parse(endpoint);
    if (!url) return { ok: false, reason: "unreadable" };
    if (endpoint.includes("#")) return { ok: false, reason: "fragment" };
    if (endpoint.includes("?")) return { ok: false, reason: "query" };
    if (!_originAllowed(url.origin)) return { ok: false, reason: "origin" };
    return { ok: true, href: url.href, origin: url.origin };
}

/**
 * Builds the address of a request that filters the rows it touches.
 *
 * @param href - A judged address ({@link judgeWriteAddress}): absolute, no query, no fragment.
 * @param filters - `[name, value]` pairs, appended to the query in this order and encoded.
 * @returns The absolute address, filters in its query.
 * @example
 * filteredUrl("https://api.example.org/rows", [["id", "eq.42"]]);
 * // "https://api.example.org/rows?id=eq.42"
 */
export function filteredUrl(
    href: string,
    filters: ReadonlyArray<readonly [name: string, value: string]>
): string {
    const url = new URL(href);
    for (const [name, value] of filters) url.searchParams.append(name, value);
    return url.href;
}

/**
 * How a write treats a redirection, as a fragment to spread into its `init`.
 *
 * 🛑 Once the host has listed the origins it writes to, an address nobody judged is not written
 * to: a `307` or a `308` hands the whole capture to the address it names, and the browser says
 * which only once the capture is there. The request then fails as a network that does not
 * answer, and the capture stays queued. Without a list every origin is accepted, and a
 * redirection is followed.
 *
 * @returns `{ redirect: "error" }` when there is a list, else nothing.
 */
export function redirectRule(): { redirect?: "error" } {
    return WriteOriginsContract._get() === null ? {} : { redirect: "error" };
}

/** Test seam: forget which origins were already reported. */
export function _resetWriteAddressWarnings(): void {
    _saidOrigins.clear();
}
