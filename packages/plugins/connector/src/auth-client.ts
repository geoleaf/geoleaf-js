/*!
 * GeoLeaf Connector — Auth Client
 * HTTP calls to the authentication endpoint.
 * Credentials are never stored or logged.
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

import { jsonHeaders, bearer, fetchWithTimeout, HttpFetchError } from "@geoleaf/host-runtime";
import { anonymousInit } from "./request-mark.js";
import type { ReadRefusal } from "./config.js";

/**
 * What a server said of a refusal, when it said it as RFC 9457 problem details
 * (`application/problem+json`).
 *
 * The three members a client can show or branch on are kept only when they are non-empty
 * strings; `body` is the parsed answer as it came, for a host that reads its own extension
 * members. Nothing here is trusted: it is the server's text, to be rendered as text.
 */
interface AuthProblem {
    /** URI naming the kind of problem — what a host translates from. */
    readonly type?: string;
    /** Short summary of the kind of problem. */
    readonly title?: string;
    /** Explanation of this occurrence — what the login window shows first. */
    readonly detail?: string;
    /** The whole parsed body. */
    readonly body: Record<string, unknown>;
}

/** What a refusal carried, as {@link AuthError} keeps it. */
interface AuthRefusal {
    readonly status: number;
    readonly problem?: AuthProblem;
    /** Seconds to wait, from the `Retry-After` of a `429`. */
    readonly retryAfter?: number;
    /** The code and the message the host read in an answer that declared no problem. */
    readonly code?: string;
    readonly serverMessage?: string;
    /**
     * The parsed body, kept only when the caller asked for it (`auth.secondFactor` reads its
     * challenge there). Never copied onto {@link AuthError}: it may carry the challenge.
     */
    readonly body?: unknown;
}

/**
 * Thrown when a sign-in fails.
 *
 * Its message is the plugin's own wording, never the server's text, and never carries a
 * credential: what the server said is on `problem`, to be shown as text.
 */
export class AuthError extends Error {
    /** HTTP status of the server's answer; absent when the exchange never got one. */
    readonly status?: number;
    /** The problem the answer declared, when it declared one. */
    readonly problem?: AuthProblem;
    /**
     * The application's code for the refusal — the problem's `code` member, or its `error`
     * member (the shape of RFC 6749 §5.2), or what `auth.readRefusal` read — when it is a
     * non-empty string. What a host branches on: credentials refused, a second factor required,
     * an account locked.
     */
    readonly code?: string;
    /**
     * The server's message, as `auth.readRefusal` read it: the window shows it as text under its
     * own. Absent when the answer declared a problem, whose `detail` plays that part.
     */
    readonly serverMessage?: string;
    /**
     * Seconds before trying again, read from the `Retry-After` of a `429` (seconds or an HTTP
     * date); absent otherwise. The login window keeps its button disabled for that long.
     */
    readonly retryAfter?: number;

    constructor(message: string, answer?: AuthRefusal) {
        super(message);
        this.name = "AuthError";
        if (answer) {
            this.status = answer.status;
            if (answer.problem) this.problem = answer.problem;
            const code = codeOf(answer);
            if (code !== undefined) this.code = code;
            if (answer.serverMessage !== undefined) this.serverMessage = answer.serverMessage;
            if (answer.retryAfter !== undefined) this.retryAfter = answer.retryAfter;
        }
    }
}

/**
 * The application's code for a refusal: its problem's `code`, or its `error`, or what the host
 * read — `undefined` unless a non-empty string.
 */
export function codeOf(answer: AuthRefusal): string | undefined {
    if (answer.code !== undefined) return answer.code;
    for (const key of ["code", "error"]) {
        const value = answer.problem?.body[key];
        if (typeof value === "string" && value !== "") return value;
    }
    return undefined;
}

/** Past this many seconds a `Retry-After` is not believed: the button would stay dead. */
const RETRY_AFTER_MAX_S = 3600;

/**
 * The seconds a `Retry-After` header asks for — delta-seconds or an HTTP date (RFC 9110
 * §10.2.3) — or `undefined` when it is absent, unreadable, or past an hour.
 */
function retryAfterOf(response: Response, now: number = Date.now()): number | undefined {
    const raw = response.headers?.get("retry-after")?.trim();
    if (!raw) return undefined;
    let seconds: number;
    if (/^\d+$/.test(raw)) {
        seconds = Number(raw);
    } else {
        const at = Date.parse(raw);
        if (Number.isNaN(at)) return undefined;
        seconds = Math.ceil((at - now) / 1000);
    }
    if (seconds < 0) return 0;
    return seconds > RETRY_AFTER_MAX_S ? undefined : seconds;
}

/**
 * The refusal a non-2xx answer carries: its status, the problem it declared — or, when it declared
 * none, what the host reads in it — and the wait a `429` asked for. With `keepBody`, the parsed
 * body too, for a reader of the plugin's own (the second factor's challenge).
 *
 * The body is read once, and only when something reads it: an answer that declares no problem,
 * with no `auth.readRefusal` and no `keepBody`, is refused without waiting for its body.
 */
export async function refusalOf(
    response: Response,
    deadline: number,
    readRefusal?: ReadRefusal,
    keepBody = false
): Promise<AuthRefusal> {
    const declared = response.headers?.get("content-type") ?? "";
    const isProblem = PROBLEM_TYPE.test(declared);
    const text =
        isProblem || readRefusal || keepBody ? await _boundedText(response, deadline) : null;
    const problem = isProblem && text !== null ? problemOf(text) : undefined;
    const read =
        !problem && readRefusal && text !== null ? _hostReads(response, text, readRefusal) : {};
    const retryAfter = response.status === 429 ? retryAfterOf(response) : undefined;
    const body = keepBody && text !== null ? _jsonOrText(text) : undefined;
    return {
        status: response.status,
        ...(problem && { problem }),
        ...read,
        ...(retryAfter !== undefined && { retryAfter }),
        ...(body !== undefined && { body }),
    };
}

/**
 * The body of a refusal, read within the exchange's budget — `null` when it stalls, fails, or
 * is longer than a refusal needs to be.
 */
async function _boundedText(response: Response, deadline: number): Promise<string | null> {
    try {
        const text = await readWithin(response, deadline);
        return text.length > PROBLEM_MAX_CHARS ? null : text;
    } catch {
        return null;
    }
}

/**
 * What `auth.readRefusal` reads in an answer, checked: only non-empty strings are kept. The host's
 * code runs on the server's text — its failure, or its absence of an answer, costs nothing.
 */
function _hostReads(
    response: Response,
    text: string,
    readRefusal: ReadRefusal
): { code?: string; serverMessage?: string } {
    try {
        const read = readRefusal({
            status: response.status,
            contentType: response.headers?.get("content-type") ?? "",
            body: _jsonOrText(text),
        });
        const code = _nonEmpty(read?.code);
        const serverMessage = _nonEmpty(read?.message);
        return {
            ...(code !== undefined && { code }),
            ...(serverMessage !== undefined && { serverMessage }),
        };
    } catch (error) {
        console.warn("[GeoLeaf Connector] auth.readRefusal could not read the refusal:", error);
        return {};
    }
}

/** The parsed value of a JSON text, or the text. */
function _jsonOrText(text: string): unknown {
    try {
        const parsed: unknown = JSON.parse(text);
        return parsed;
    } catch {
        return text;
    }
}

function _nonEmpty(value: unknown): string | undefined {
    return typeof value === "string" && value !== "" ? value : undefined;
}

/** The plugin's wording for a refused sign-in — shared by the two contracts. */
export function signInRefusal(answer: AuthRefusal): AuthError {
    const status = answer.status;
    if (status === 401) return new AuthError("Invalid credentials", answer);
    if (status === 404) return new AuthError("Endpoint not found (404)", answer);
    if (status === 429) return new AuthError("Too many attempts", answer);
    if (status >= 500) return new AuthError("Server error (" + status + ")", answer);
    return new AuthError("Authentication failed (" + status + ")", answer);
}

/** The statuses that send a client to another address. */
const REDIRECT_STATUSES: ReadonlySet<number> = new Set([301, 302, 303, 307, 308]);

/**
 * `init` for a request that carries a password, a code or a token: a redirection is not followed.
 *
 * On a `307` or a `308`, `fetch` sends the body again to the address the answer names, whatever
 * its origin. `"manual"` rather than `"error"`: nothing is sent in either case, but `"error"` ends
 * as a network failure, and the user of a misconfigured server was told to check their connection.
 *
 * @param init - The request's own init, left as it is.
 * @returns A copy that does not follow redirections; read the answer with {@link isRedirected}.
 */
export function withoutRedirect(init: RequestInit): RequestInit {
    return { ...init, redirect: "manual" };
}

/**
 * Whether the server answered with a redirection, which {@link withoutRedirect} left unfollowed.
 * Says it in the console: the address configured has to be the final one.
 *
 * @param response - The answer. A browser hides everything of a redirection but its `type`.
 * @returns `true` for a redirection.
 */
export function isRedirected(response: Response): boolean {
    if (response.type !== "opaqueredirect" && !REDIRECT_STATUSES.has(response.status)) return false;
    console.warn(
        "[GeoLeaf Connector] the authentication server answered with a redirection, which is not " +
            "followed: it would receive the credentials. Configure the final address."
    );
    return true;
}

interface AuthResponse {
    token: string;
    expiresIn: number;
}

/**
 * How long one exchange with the authentication endpoint may take.
 *
 * ⚠️ It bounds the WHOLE exchange, body included — a renewal and a sign-in alike.
 * `fetchWithTimeout` stops its clock once the headers arrive, and a body that stalls after them
 * held the renewal — hence every request that joins it — or the login window, for as long as
 * the connection stayed open.
 *
 * The token store also reads it as the pause between two renewal attempts during an outage:
 * one attempt per exchange window, a figure that is the exchange's own and not a second one.
 */
export const EXCHANGE_TIMEOUT_MS = 15000;

/**
 * The statuses after which a renewal is worth trying again — the server is there and says
 * "not now".
 *
 * ⚠️ **Written twice, and held equal by a guard.** The core's write drain waits out the same
 * statuses (`TRANSIENT_SERVER_STATUSES`, `capabilities/offline/write/push-engine.ts`), and
 * neither side may import the other: this plugin never imports the core, and the core does not
 * import `@geoleaf/host-runtime`. The core guard `renewal-transient-statuses.guard.test.ts`
 * fails the day the two lists differ. `501` is absent on purpose: "not implemented" does not
 * pass with time.
 */
export const TRANSIENT_RENEWAL_STATUSES: ReadonlySet<number> = new Set([
    408, 429, 500, 502, 503, 504,
]);

/**
 * What a renewal attempt concluded — the session's fate is decided from it.
 *
 * - `renewed` — a readable 2xx: the new token and its lifetime.
 * - `unavailable` — the exchange did not conclude IN TRANSIT: no network, the time budget
 *   spent, a body cut or stalled, a redirection (never followed), or one of
 *   {@link TRANSIENT_RENEWAL_STATUSES}. Waiting may fix it, so the session is kept.
 * - `refused` — the server answered and the answer cannot renew: any other non-2xx (401, 403,
 *   404 when no renewal is offered, 501…), or a 2xx received whole but unusable — HTML,
 *   another JSON shape, an `expiresIn` that is not a positive number. Under HTTPS such a body
 *   comes from the server or its proxy: a permanent misconfiguration, which waiting will not
 *   fix — keeping the session would lock the device out with no login window.
 */
type RefreshResult =
    | { readonly verdict: "renewed"; readonly token: string; readonly expiresIn: number }
    | {
          readonly verdict: "refused";
          readonly status: number;
          readonly reason: string;
          /** The application's code, when the refusal declared one. */
          readonly code?: string;
      }
    | { readonly verdict: "unavailable"; readonly reason: string };

// ─── Internal helpers ─────────────────────────────────────────────────────────

/**
 * Reads what a sign-in answered, within what is left of the exchange's budget.
 *
 * The body is held to the rules of a renewal ({@link _sessionFrom}): a token that is not a
 * string, or a lifetime that is not a positive number, would be stored already expired.
 */
async function _parseAuthResponse(
    response: Response,
    deadline: number,
    readRefusal: ReadRefusal | undefined
): Promise<AuthResponse> {
    if (!response.ok) throw signInRefusal(await refusalOf(response, deadline, readRefusal));
    let text: string;
    try {
        text = await readWithin(response, deadline);
    } catch {
        // Cut or stalled in transit: the same class as a network error.
        throw new AuthError("Network unavailable");
    }
    const session = _sessionFrom(text);
    if (!session) {
        throw new AuthError("Invalid server response: missing token or expiresIn");
    }
    return session;
}

/** Past this many characters a problem body is not read as one: a refusal names a motive. */
const PROBLEM_MAX_CHARS = 16_384;

/** The media type of RFC 9457 problem details. */
const PROBLEM_TYPE = /^\s*application\/problem\+json\s*(;|$)/i;

/**
 * The problem a refusal declared — `undefined` unless its body, already read from an answer that
 * says it is `application/problem+json`, is a JSON object.
 *
 * Optional for the server and harmless when absent: a refusal without it fails exactly as
 * before. The read shares the exchange's time budget, so a problem body that stalls delays
 * the refusal by what is left of it and no more, and is then dropped.
 */
function problemOf(text: string): AuthProblem | undefined {
    let data: unknown;
    try {
        data = JSON.parse(text);
    } catch {
        return undefined;
    }
    if (typeof data !== "object" || data === null || Array.isArray(data)) return undefined;
    const body = data as Record<string, unknown>;
    const type = _nonEmpty(body["type"]);
    const title = _nonEmpty(body["title"]);
    const detail = _nonEmpty(body["detail"]);
    return {
        ...(type !== undefined && { type }),
        ...(title !== undefined && { title }),
        ...(detail !== undefined && { detail }),
        body,
    };
}

/**
 * Reads the whole body within what is left of the exchange's budget.
 *
 * ⚠️ It does not cancel a body that stalls — `text()` holds the stream's lock — it stops
 * WAITING for it. The race keeps the late read handled, so its eventual rejection cannot
 * surface as an unhandled one.
 */
export async function readWithin(response: Response, deadline: number): Promise<string> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const expired = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(
            () => reject(new HttpFetchError("timeout", "response body timed out")),
            Math.max(0, deadline - Date.now())
        );
    });
    try {
        return await Promise.race([response.text(), expired]);
    } finally {
        clearTimeout(timer);
    }
}

/**
 * The session a body carries — `null` when it carries none a client could use. One rule for
 * the two exchanges: what a renewal refuses, a sign-in refuses too.
 */
function _sessionFrom(text: string): AuthResponse | null {
    let data: unknown;
    try {
        data = JSON.parse(text);
    } catch {
        return null;
    }
    if (typeof data !== "object" || data === null) return null;
    const { token, expiresIn } = data as { token?: unknown; expiresIn?: unknown };
    if (typeof token !== "string" || token === "") return null;
    if (typeof expiresIn !== "number" || !Number.isFinite(expiresIn) || expiresIn <= 0) return null;
    return { token, expiresIn };
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * The two exchanges with the authentication endpoint — sign-in and renewal.
 *
 * Pairs with {@link TokenStore}, which holds what this obtains: this module talks to the
 * network and never persists, the store persists and never talks to the network. The split
 * is what lets a token be restored at boot without a round trip. Signing out needs no
 * exchange: it is the store's erasure (`logout()` in `connector-api.ts`).
 */
export const AuthClient = {
    /**
     * Authenticates with login + password against the endpoint.
     * Returns the token and expiresIn so the caller can store via TokenStore.save().
     *
     * The whole exchange is bounded by {@link EXCHANGE_TIMEOUT_MS}, body included, and the
     * answer is held to the rules of a renewal: a non-string token, or a lifetime that is not
     * a positive number, is refused rather than stored.
     *
     * @throws AuthError `"Invalid credentials"` on a 401, `"Network unavailable"` when the
     *   exchange does not conclude in time or in transit, `"Redirection refused"` when the server
     *   answers with a redirection — never followed: the password would go with it —, another
     *   message otherwise. A refusal
     *   — any non-2xx answer — carries its `status`, and the `problem` it declared as
     *   `application/problem+json` when it declared one.
     *
     * Security: the function drops its reference to the password before it returns. A
     * JavaScript string is immutable: the value typed is not erased from memory, it stops
     * being held here.
     */
    async login(
        endpoint: string,
        login: string,
        password: string,
        readRefusal?: ReadRefusal
    ): Promise<AuthResponse> {
        const deadline = Date.now() + EXCHANGE_TIMEOUT_MS;
        let pwd = password;
        try {
            let response: Response;
            try {
                response = await fetchWithTimeout(
                    fetch,
                    endpoint,
                    withoutRedirect(
                        anonymousInit({
                            method: "POST",
                            headers: jsonHeaders(),
                            body: JSON.stringify({ login, password: pwd }),
                        })
                    ),
                    EXCHANGE_TIMEOUT_MS
                );
            } catch {
                throw new AuthError("Network unavailable");
            }
            if (isRedirected(response)) throw new AuthError("Redirection refused");
            return await _parseAuthResponse(response, deadline, readRefusal);
        } finally {
            // Drop the reference to the password after use (OWASP A02). ⚠️ It does NOT
            // overwrite it: a JavaScript string is immutable, and the value stays in
            // memory until collected — this bounds how long this function holds it.
            // The write has no data-flow purpose — nothing reads `pwd` afterwards,
            // which is exactly what `no-useless-assignment` detects — so removing it
            // would drop a hygiene measure the rule cannot see. Directive must stay glued to the statement below.
            // eslint-disable-next-line no-useless-assignment
            pwd = "";
        }
    },

    /**
     * Renews a token via `POST {endpoint}/refresh`, and says what the attempt concluded.
     *
     * 🛑 **It never throws, and it never answers with a bare `null`.** Every failure used to
     * come back as the same `null` — a network error, a 503 and a refusal alike — and the
     * caller erased the session on it: one minute of an unavailable authentication server
     * signed the device out. The caller now decides from a {@link RefreshResult}, where only a
     * refusal ends a session.
     *
     * @param endpoint - The authentication endpoint; `/refresh` is appended.
     * @param currentToken - The token presented for renewal. Expired or not, the server decides.
     * @param readRefusal - `auth.readRefusal`, when the host declared it.
     * @returns The verdict, with the new token when renewed.
     */
    async refresh(
        endpoint: string,
        currentToken: string,
        readRefusal?: ReadRefusal
    ): Promise<RefreshResult> {
        const deadline = Date.now() + EXCHANGE_TIMEOUT_MS;
        let response: Response;
        try {
            response = await fetchWithTimeout(
                fetch,
                `${endpoint}/refresh`,
                withoutRedirect(
                    anonymousInit({
                        method: "POST",
                        headers: jsonHeaders({ authorization: bearer(currentToken) }),
                    })
                ),
                EXCHANGE_TIMEOUT_MS
            );
        } catch (error) {
            return {
                verdict: "unavailable",
                reason: error instanceof HttpFetchError ? error.kind : "network",
            };
        }

        // The server did not refuse the token: it was asked at the wrong address.
        if (isRedirected(response)) return { verdict: "unavailable", reason: "redirect" };
        if (TRANSIENT_RENEWAL_STATUSES.has(response.status)) {
            return { verdict: "unavailable", reason: `status ${response.status}` };
        }
        if (!response.ok) {
            const code = codeOf(await refusalOf(response, deadline, readRefusal));
            return {
                verdict: "refused",
                status: response.status,
                reason: `status ${response.status}`,
                ...(code !== undefined && { code }),
            };
        }

        let text: string;
        try {
            text = await readWithin(response, deadline);
        } catch {
            // Cut or stalled in transit: the same class as a network error.
            return { verdict: "unavailable", reason: "body" };
        }
        const renewal = _sessionFrom(text);
        if (!renewal) {
            return { verdict: "refused", status: response.status, reason: "unusable body" };
        }
        return { verdict: "renewed", token: renewal.token, expiresIn: renewal.expiresIn };
    },
};
