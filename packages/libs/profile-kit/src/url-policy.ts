/*!
 * @geoleaf/profile-kit — which addresses a profile may name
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
 * - a key the address carries (`?apikey=…`, `/token/…`, a value in the published form of a
 *   provider's keys) is accepted with a warning, since most tile services work that way, and the
 *   address is masked wherever an editor shows it in a message.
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
          /** What names an access key: parameters of the query or the fragment, a path segment. */
          readonly keyParams: readonly string[];
      }
    | { readonly ok: false; readonly reason: string };

/**
 * Parameter names that carry a credential, by the conventions tile, data and routing services
 * use: a key, a token, a signature, a password, an application's or a subscription's identifier.
 * One list for the warning, the mask and every refusal — a name known to one and not to another
 * would be published by the one that does not know it. Each name stands for its spellings: `api-key`
 * is also `api_key`, `apikey` and `APIKey`. The names that end in one of {@link KEY_ENDING}'s words
 * need no entry here.
 *
 * The application's log redacts them too: `key-names.parity.test.ts` holds the two lists
 * together. It redacts more — `code`, any path segment after `key` — which, refused in an address,
 * would make too many sources unusable: a `code` parameter is, far more often, an area's.
 */
const KEY_PARAM_NAMES: readonly string[] = [
    "key",
    "api-key",
    "x-api-key",
    "access-key",
    "app-key",
    "map-key",
    "user-key",
    "auth-key",
    "secret-key",
    "license-key",
    "licence-key",
    "subscription-key",
    "ocp-apim-subscription-key",
    "token",
    "access-token",
    "auth",
    "authorization",
    "bearer",
    "jwt",
    "signature",
    "sig",
    "sas",
    "secret",
    "client-secret",
    "client-id",
    "app-code",
    "app-id",
    "password",
    "passwd",
    "pwd",
    "pass",
    "session-id",
    "credential",
    "credentials",
];

/** A parameter name as it is compared: without case, and without the `-` or `_` between its words. */
function bare(name: string): string {
    return name.toLowerCase().replace(/[-_]/g, "");
}

const KEY_NAMES = new Set(KEY_PARAM_NAMES.map(bare));

/**
 * The last word of a name that carries a credential whatever stands before it: `auth_token`,
 * `X-Amz-Signature`, `maps-api-key`. Not `key` alone: `sort_key` and `primary_key` name a column.
 */
const KEY_ENDING = /(?:token|signature|credentials?|apikey)$/;

/** Tokens that place a reader in a list of pages, and open nothing. */
const PAGING_TOKEN = /(?:page|next|continuation|cursor|sync)token$/;

/**
 * Whether a parameter name is one of {@link KEY_PARAM_NAMES}, however its words are joined, or ends
 * as a credential's does.
 */
function isKeyName(name: string): boolean {
    const compact = bare(name);
    return KEY_NAMES.has(compact) || (KEY_ENDING.test(compact) && !PAGING_TOKEN.test(compact));
}

/**
 * A key written in the path after the segment that names it: `/key/<value>`, `/token/<value>/…`.
 * The names are the ones the application's log knows there. The value must look drawn — sixteen
 * characters or more, a digit and a letter among them, no dot: after `/key/`, a folder or a file
 * name is the ordinary case.
 */
const KEY_SEGMENT =
    /(\/(api[_-]?key|access[_-]?token|key|token|secret|signature)\/)(?=[^/?#]*\d)(?=[^/?#]*[a-z])[\w~=-]{16,}(?=[/?#]|$)/gi;

/**
 * A key alone in the path, for the one provider of the sources guide that writes it there: NASA
 * FIRMS, whose services take a `MAP_KEY` of 32 hexadecimal digits as a folder
 * (`/api/area/csv/<key>/…`, `/mapserver/wms/fires/<key>/`). Neither a name nor a shape gives it
 * away — 32 digits are a dataset's identifier elsewhere —, so the host does.
 */
const FIRMS_KEY =
    /^(https?:\/\/firms\d?\.modaps\.eosdis\.nasa\.gov[:\d]*\/[^?#]*?\/)[\da-f]{32}(?=[/?#]|$)/i;

/**
 * A key known by its own shape, wherever it stands and whatever names it: the forms their
 * providers document, each with a fixed head — a JSON Web Token and Mapbox's, a Google API key, an
 * AWS access key id, an ArcGIS API key. No measure of randomness: a public dataset's identifier is
 * drawn at random too, and an address refused for it would be a source lost.
 */
const KEY_SHAPES: readonly RegExp[] = [
    /\b(?:[pst]k\.)?eyJ[\w-]{8,}\.[\w.-]{8,}/g,
    /\bAIza[\w-]{35}(?![\w-])/g,
    /\bA(?:KIA|SIA)[A-Z0-9]{16}\b/g,
    /\bAAP[KT][\w.-]{40,}/g,
];

/** Whether a text holds a key known by its shape. `search` ignores where a pattern last stopped. */
function holdsShapedKey(text: string): boolean {
    return KEY_SHAPES.some((shape) => text.search(shape) >= 0);
}

/** The parameters of an address: its query's, and its fragment's when written as one. */
function paramsOf(parsed: URL): [name: string, value: string][] {
    const fragment = parsed.hash.includes("=") ? new URLSearchParams(parsed.hash.slice(1)) : [];
    return [...parsed.searchParams, ...fragment];
}

/**
 * Whether an address carries an access key: a parameter of its query, or of a fragment written as
 * a query, by the names {@link checkUrl} warns about; a path segment after one that names a key,
 * or where NASA FIRMS writes its own; or a value in the published form of a provider's keys, wherever it stands.
 *
 * @param url - An absolute address.
 * @returns `true` when it does; `false` for a relative or malformed address. A key under a name of
 *   the service's own, or alone in the path, is seen only when its shape gives it away.
 * @example
 * carriesKey("https://tiles.example.org/{z}/{x}/{y}.png?api_key=abc"); // true
 * carriesKey("https://tiles.example.org/style.json#access_token=abc"); // true
 * carriesKey("https://tiles.example.org/key/0a1b2c3d4e5f6a7b/{z}/{x}/{y}.png"); // true
 * carriesKey("https://data.example.org/datasets/2ne0caym1gcwtbpsdtb3u511"); // false
 */
export function carriesKey(url: string): boolean {
    try {
        const parsed = new URL(url);
        return (
            paramsOf(parsed).some(([name]) => isKeyName(name)) ||
            parsed.pathname.search(KEY_SEGMENT) >= 0 ||
            FIRMS_KEY.test(parsed.href) ||
            holdsShapedKey(url)
        );
    } catch {
        return false;
    }
}

/**
 * Whether an address carries a user name or a password before its host.
 *
 * @param url - An address, as a profile writes it.
 * @returns `true` for `https://user:secret@host/…` and for an address the parser refuses that is
 *   written so; `false` otherwise.
 * @example
 * hasUserInfo("https://user:secret@tiles.example.org/{z}/{x}/{y}.png"); // true
 * hasUserInfo("https://tiles.example.org/@2x/{z}/{x}/{y}.png"); // false
 */
export function hasUserInfo(url: string): boolean {
    try {
        const parsed = new URL(url);
        return parsed.username !== "" || parsed.password !== "";
    } catch {
        return /^[a-z][a-z\d+.-]*:\/\/[^/?#]*@/i.test(url);
    }
}

/** Characters that never belong in an address as written in a profile. */
// eslint-disable-next-line no-control-regex -- control characters are exactly what is refused
const UNSAFE_CHARS = /[\s\u0000-\u001f\u007f]/;

/** What holds a key in an address, by name: its parameters, then the path segment. */
function keyHolders(parsed: URL): string[] {
    const params = paramsOf(parsed);
    const named = params.filter(([name]) => isKeyName(name));
    const shaped = params.filter(([, value]) => holdsShapedKey(value));
    const segment =
        parsed.pathname.matchAll(KEY_SEGMENT).next().value?.[2] ??
        (FIRMS_KEY.test(parsed.href) ? "MAP_KEY" : undefined);
    const names = [...named, ...shaped].map(([name]) => name);
    return [...new Set(segment ? [...names, segment] : names)];
}

/**
 * Checks an address typed for a source or a basemap.
 *
 * @param raw - The address as typed.
 * @param use - What it is for; `wss:` is admitted for `"websocket"` alone.
 * @returns The address and what names a key in it (parameters of its query or of a fragment written
 *   as one, a path segment), or the translation key of the refusal.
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
    return { ok: true, url, keyParams: keyHolders(parsed) };
}

/**
 * Masks the keys an address carries, for any message that shows it.
 *
 * @param address - An address checked by {@link checkUrl}.
 * @returns The address with each key {@link carriesKey} sees replaced by `•••`, in its path, in its
 *   query and in a fragment written as one; the address itself when it has none.
 * @example
 * maskUrl("https://tiles.example.org/{z}/{x}/{y}.png?apikey=s3cr3t&lang=fr");
 * // "https://tiles.example.org/{z}/{x}/{y}.png?apikey=•••&lang=fr"
 */
export function maskUrl(address: string): string {
    const url = KEY_SHAPES.reduce(
        (text, shape) => text.replace(shape, "•••"),
        address.replace(FIRMS_KEY, "$1•••")
    );
    const hash = url.indexOf("#");
    const head = hash < 0 ? url : url.slice(0, hash);
    const fragment = hash < 0 ? "" : `#${maskPairs(url.slice(hash + 1))}`;
    const query = head.indexOf("?");
    const path = (query < 0 ? head : head.slice(0, query)).replace(KEY_SEGMENT, "$1•••");
    if (query < 0) return `${path}${fragment}`;
    return `${path}?${maskPairs(head.slice(query + 1))}${fragment}`;
}

/** The `name=value` pairs of a query or a fragment, the value of each key parameter masked. */
function maskPairs(pairs: string): string {
    return pairs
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
            return eq >= 0 && isKeyName(decoded) ? `${name}=•••` : pair;
        })
        .join("&");
}
