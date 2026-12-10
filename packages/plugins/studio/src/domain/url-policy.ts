/*!
 * @geoleaf-plugins/studio — which addresses a profile may name
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A profile is published: every address it names is fetched by every visitor of the map. The
 * studio therefore takes an address only when it is absolute and served over `https:` — or
 * `wss:` for a WebSocket realtime feed, the one use the page's policy opens it for. Any other
 * scheme (`http:`, `javascript:`, `data:`, `file:`…) is refused when the source is tested or
 * declared.
 *
 * Two more refusals and one warning protect what the address carries:
 * - a user name or a password in the address is refused — it would be published with the map;
 * - control characters and spaces are refused — what is written must be what is fetched;
 * - a query parameter named like a key (`apikey`, `token`…) is accepted with a warning, since
 *   most tile services work that way, and the address is masked wherever the studio shows it in
 *   a message.
 *
 * The address is kept as typed, not as the URL parser re-serializes it: a tile template's
 * `{z}/{x}/{y}` must survive, and the parser would escape it.
 */

/** What an address is for: a resource fetched over HTTPS, or a WebSocket realtime feed. */
type UrlUse = "https" | "websocket";

/** The outcome of checking an address. */
type UrlCheck =
    | {
          readonly ok: true;
          /** The address, trimmed, as typed. */
          readonly url: string;
          /** Query parameters that look like an access key, by name. */
          readonly keyParams: readonly string[];
      }
    | { readonly ok: false; readonly reason: string };

/** Query parameter names that carry a credential, by the conventions tile and data services use. */
const KEY_PARAM =
    /^(?:api[-_]?key|key|token|access[-_]?token|auth|authorization|signature|sig|secret|password|client[-_]?secret)$/i;

/**
 * Whether an address carries a credential in its query, by the names {@link checkUrl} warns about.
 *
 * @param url - An absolute address.
 * @returns `true` when a query parameter is named like a key; `false` for a relative or
 *   malformed address.
 * @example
 * hasKeyParam("https://tiles.example.org/{z}/{x}/{y}.png?api_key=abc"); // true
 */
export function hasKeyParam(url: string): boolean {
    try {
        return [...new URL(url).searchParams.keys()].some((k) => KEY_PARAM.test(k));
    } catch {
        return false;
    }
}

/** Characters that never belong in an address as written in a profile. */
// eslint-disable-next-line no-control-regex -- control characters are exactly what is refused
const UNSAFE_CHARS = /[\s\u0000-\u001f\u007f]/;

/**
 * Checks an address typed for a source or a basemap.
 *
 * @param raw - The address as typed.
 * @param use - What it is for; `wss:` is admitted for `"websocket"` alone.
 * @returns The address and its key parameters, or the translation key of the refusal.
 * @example
 * checkUrl("https://example.org/wfs?outputFormat=application/json", "https");
 * // { ok: true, url: "https://example.org/wfs?outputFormat=application/json", keyParams: [] }
 * checkUrl("javascript:alert(1)", "https"); // { ok: false, reason: "studio.url.scheme" }
 */
export function checkUrl(raw: string, use: UrlUse): UrlCheck {
    const url = raw.trim();
    if (!url) return { ok: false, reason: "studio.url.empty" };
    if (UNSAFE_CHARS.test(url)) return { ok: false, reason: "studio.url.chars" };
    let parsed: URL;
    try {
        parsed = new URL(url);
    } catch {
        return { ok: false, reason: "studio.url.relative" };
    }
    const allowed = use === "websocket" ? "wss:" : "https:";
    if (parsed.protocol !== allowed) {
        return { ok: false, reason: use === "websocket" ? "studio.url.wss" : "studio.url.scheme" };
    }
    if (parsed.username || parsed.password) return { ok: false, reason: "studio.url.credentials" };
    if (!parsed.hostname) return { ok: false, reason: "studio.url.relative" };
    const keyParams = [
        ...new Set([...parsed.searchParams.keys()].filter((k) => KEY_PARAM.test(k))),
    ];
    return { ok: true, url, keyParams };
}

/**
 * Masks the values of the key parameters of an address, for any message that shows it.
 *
 * @param url - An address checked by {@link checkUrl}.
 * @returns The address with each key value replaced by `•••`; the address itself when it has none
 *   or does not parse.
 * @example
 * maskUrl("https://tiles.example.org/{z}/{x}/{y}.png?apikey=s3cr3t&lang=fr");
 * // "https://tiles.example.org/{z}/{x}/{y}.png?apikey=•••&lang=fr"
 */
export function maskUrl(url: string): string {
    const query = url.indexOf("?");
    if (query < 0) return url;
    const hash = url.indexOf("#", query);
    const end = hash < 0 ? url.length : hash;
    const masked = url
        .slice(query + 1, end)
        .split("&")
        .map((pair) => {
            const eq = pair.indexOf("=");
            const name = eq < 0 ? pair : pair.slice(0, eq);
            let decoded = name;
            try {
                decoded = decodeURIComponent(name);
            } catch {
                // An undecodable name is compared as written.
            }
            return eq >= 0 && KEY_PARAM.test(decoded) ? `${name}=•••` : pair;
        })
        .join("&");
    return `${url.slice(0, query + 1)}${masked}${url.slice(end)}`;
}
