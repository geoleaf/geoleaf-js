/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description Secret redaction for text that leaves the application: what the log prints, what
 * it records, and the diagnostic built from that record.
 *
 * ## Why at write time
 *
 * Log lines carry what the application handled: a tile URL with its key, an `Authorization`
 * header, a signed query, a payload with a password field. Redacting only when the record was
 * READ kept the diagnostic clean and left the console raw — and the console is read too: by a
 * remote debugger, by a kiosk's log collector, over a shared screen. A line is therefore
 * redacted when it is written, for both sinks ({@link redactLogArgs} for the console,
 * {@link redactSecrets} for the record).
 *
 * ## Why this module imports nothing
 *
 * `kernel/security` would be the natural neighbour, but it logs through `utils/log`: the log
 * importing it back would close an import cycle.
 *
 * ⚠️ Pattern-based redaction removes the shapes listed on {@link redactSecrets} — it is a net,
 * not a proof. A secret written in a sentence with none of those markers stays.
 */

const REDACTED = "[redacted]";

/** `scheme://user:password@host` — the whole userinfo part. */
const URL_CREDENTIALS = /\b([a-z][a-z0-9+.-]*:\/\/)[^\s/?#@]+@/gi;

/**
 * A query, fragment or space-separated parameter whose NAME says secret. The `t` cache token is
 * not one of them: it names the deployment that answered, and support needs it.
 */
const SECRET_PARAMETER =
    /(^|[?&#;\s])((?:[a-z0-9_-]*(?:token|secret|passw(?:or)?d|pwd|signature|credentials?|api[_-]?key|session[_-]?id|(?:access|app|auth|licen[cs]e|map|secret|subscription|user)key|[_-]key)|key|pass|code|sig|sas|auth|authorization|bearer|jwt|client[_-]?id|app[_-]?(?:code|id))=)[^&#\s"'<>]+/gim;

/**
 * A key carried in the PATH of an absolute URL: the segment that follows one naming it
 * (`/key/<value>/`, `/token/<value>`). Only the first such segment of a URL is redacted, and a
 * relative path is left alone — a folder named `key` in a source tree holds files, not a
 * credential.
 */
const SECRET_PATH_SEGMENT =
    /(\b[a-z][a-z0-9+.-]*:\/\/[^\s?#"'<>]*?\/(?:api[_-]?key|access[_-]?token|key|token|secret|signature)\/)[^/?#\s"'<>]+/gi;

/**
 * The key of NASA FIRMS, which its services take as a folder that no segment names: thirty-two
 * hexadecimal digits. Told by the host — the same digits elsewhere are a dataset or a build.
 */
const FIRMS_KEY =
    /(\bhttps?:\/\/firms\d?\.modaps\.eosdis\.nasa\.gov[:\d]*\/[^\s?#"'<>]*?\/)[\da-f]{32}(?![^/?#\s"'<>])/gi;

/** A `Cookie` or `Set-Cookie` header line: everything after the colon, to the end of the line. */
const COOKIE_HEADER = /\b((?:set-)?cookie\s*:\s*)[^\r\n"]+/gi;

/** `Bearer <token>` — that scheme name is never prose. */
const BEARER = /\b([Bb]earer)\s+[A-Za-z0-9._~+/=-]+/g;

/** `Basic <base64>` — the token is judged by {@link _looksEncoded}: "Basic authentication" stays. */
const BASIC = /\b([Bb]asic)\s+([A-Za-z0-9+/]{8,}={0,2})(?![A-Za-z0-9+/=])/g;

/** A JSON Web Token: three base64url segments, the first one a JSON header (`eyJ`). */
const JWT = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g;

/**
 * A JSON member: its key, the colon, and its value when that is a string or a scalar. An object
 * or array value is left unconsumed (empty third group), so the members inside it are visited.
 */
const JSON_MEMBER = /"([^"\\]{1,80})"(\s*:\s*)("(?:[^"\\]|\\.)*"|[^\s,{}[\]]+|(?=[{[]))/g;

/** A JSON key that names a secret. */
const SECRET_KEY =
    /passw(?:or)?d|pwd|secret|token|api[_-]?key|authorization|credential|cookie|session[_-]?id/i;

/** An e-mail address — not a high-density asset name such as `sprite@2x.png`. */
const EMAIL = /\b[A-Za-z0-9._%+-]+@(?!\d+x\.)[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

/** A digit, `+`, `/` or `=`, or a capital letter past the first character: base64, not a word. */
function _looksEncoded(token: string): boolean {
    return /[0-9+/=]|.[A-Z]/.test(token);
}

/**
 * Removes from a piece of text the secrets this module knows the shape of.
 *
 * Redacted: the userinfo of a URL (`https://user:password@host`); query, fragment or
 * space-separated parameters whose name says secret (`key`, `pass`, `code`, `sig`, `sas`, `auth`,
 * `authorization`, `bearer`, `jwt`, `client_id`, `app_id`, `app_code`, and any name ending in
 * `token`, `secret`, `password`, `signature`, `credential`, `credentials`, `apikey`, `sessionid`,
 * `accesskey`, `appkey`, `authkey`, `licensekey`, `licencekey`, `mapkey`, `secretkey`,
 * `subscriptionkey`, `userkey`, `-key` or `_key` —
 * `subscription-key`, `access_key`);
 * the path segment of an absolute URL that follows one naming a key (`/key/<value>/`,
 * `/token/<value>`), and the one NASA FIRMS takes unnamed; the value of a `Cookie` or `Set-Cookie` header; `Bearer` credentials, and
 * `Basic` ones that look encoded; JSON Web Tokens; JSON members whose key names a secret
 * (`password`, `apiKey`, `authorization`, `cookie`…); e-mail addresses. The `t` cache token is
 * kept.
 *
 * @param text - Any text: a log message, a serialised diagnostic.
 * @returns The text, each secret replaced by a `[redacted…]` marker.
 */
export function redactSecrets(text: string): string {
    return text
        .replace(JWT, "[redacted-jwt]")
        .replace(BEARER, `$1 ${REDACTED}`)
        .replace(BASIC, (match: string, scheme: string, token: string) =>
            _looksEncoded(token) ? `${scheme} ${REDACTED}` : match
        )
        .replace(URL_CREDENTIALS, `$1${REDACTED}@`)
        .replace(SECRET_PATH_SEGMENT, `$1${REDACTED}`)
        .replace(FIRMS_KEY, `$1${REDACTED}`)
        .replace(COOKIE_HEADER, `$1${REDACTED}`)
        .replace(SECRET_PARAMETER, `$1$2${REDACTED}`)
        .replace(JSON_MEMBER, (member: string, key: string, colon: string, value: string) =>
            value !== "" && SECRET_KEY.test(key) ? `"${key}"${colon}"${REDACTED}"` : member
        )
        .replace(EMAIL, "[redacted-email]");
}

/** An `Error` as text — name, message and stack — when either carries a secret; else `null`. */
function _redactedError(error: Error): string | null {
    const message = String(error.message);
    const stack = typeof error.stack === "string" ? error.stack : "";
    const cleanMessage = redactSecrets(message);
    const cleanStack = redactSecrets(stack);
    if (cleanMessage === message && cleanStack === stack) return null;
    const header = `${error.name}: ${cleanMessage}`;
    // Engines that repeat the message at the top of the stack get it once.
    return cleanStack.startsWith(header) || cleanStack === ""
        ? cleanStack || header
        : `${header}\n${cleanStack}`;
}

/** A plain object or an array — what `JSON.stringify` gives back whole. */
function _isPlainData(value: unknown): value is object {
    if (typeof value !== "object" || value === null) return false;
    if (Array.isArray(value)) return true;
    const proto: unknown = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
}

/**
 * A redacted copy of a plain object or array when it carries a secret; else `null`.
 *
 * The object is read as JSON text, the text is redacted, and the copy is parsed back: the
 * console still gets something to unfold. `null` as well for what cannot be serialised (a
 * cycle, a `BigInt`), which is then handed over as it is.
 */
function _redactedData(value: object): unknown {
    let text: string | undefined;
    try {
        text = JSON.stringify(value);
    } catch {
        return null;
    }
    if (typeof text !== "string") return null;
    const clean = redactSecrets(text);
    if (clean === text) return null;
    try {
        const copy: unknown = JSON.parse(clean);
        return copy;
    } catch {
        // The redaction broke the JSON: the text is still the redacted one.
        return clean;
    }
}

/**
 * The values of one log call, as the console may receive them.
 *
 * - A **string** is redacted ({@link redactSecrets}).
 * - An **`Error`** whose message or stack carries a secret is replaced by its redacted text —
 *   name, message, stack. One that carries none is handed over untouched, so the console keeps
 *   its own rendering of it (expandable stack, source links).
 * - A **plain object or an array** that carries a secret, at any depth, is replaced by a
 *   redacted COPY, built from its JSON text: what JSON does not carry (a function, an
 *   `undefined` member) is absent from that copy. One that carries none is handed over
 *   untouched, live.
 * - **Any other value** is handed over untouched.
 *
 * ⚠️ That last point is a limit: a `Map`, a class instance, a DOM node or an object holding a
 * cycle reaches the console as it is, secret included. The log's RECORD has no such limit — it
 * formats every value into text first, and redacts that text.
 *
 * @param args - The values of a log call.
 * @returns A fresh array, in the same order.
 */
export function redactLogArgs(args: readonly unknown[]): unknown[] {
    return args.map((arg) => {
        if (typeof arg === "string") return redactSecrets(arg);
        if (arg instanceof Error) return _redactedError(arg) ?? arg;
        if (_isPlainData(arg)) return _redactedData(arg) ?? arg;
        return arg;
    });
}
