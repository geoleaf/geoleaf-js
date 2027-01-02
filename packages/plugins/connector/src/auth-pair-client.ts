/*!
 * GeoLeaf Connector — Auth Client, "pair" contract
 * HTTP calls for an access token + single-use refresh token pair.
 * Credentials are never stored or logged.
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The three exchanges of `auth.contract: "pair"`: sign-in, renewal, revocation.
 *
 * The answer has the shape of RFC 6749 §5.1 — `access_token`, `refresh_token`, `expires_in`,
 * and optionally `refresh_expires_in` — and the revocation follows the spirit of RFC 7009. What
 * this module adds to the `"token"` contract's client is one rule, and it shapes everything:
 * **the refresh token changes at every renewal, and presenting a used one again may revoke the
 * whole family on the server** — the user signed out everywhere. This module only talks to the
 * network; the one-at-a-time rule is `pair-session.ts`'s.
 *
 * It reuses the `"token"` client's budget, statuses and readers (`auth-client.ts`) rather than
 * restating them: the two contracts must fail the same way in transit.
 */

import { jsonHeaders, fetchWithTimeout, HttpFetchError } from "@geoleaf/host-runtime";
import {
    AuthError,
    EXCHANGE_TIMEOUT_MS,
    TRANSIENT_RENEWAL_STATUSES,
    codeOf,
    isRedirected,
    readWithin,
    refusalOf,
    signInRefusal,
    withoutRedirect,
} from "./auth-client.js";
import { anonymousInit } from "./request-mark.js";
import type { ReadRefusal } from "./config.js";
import { bodyCodeOf, challengeOf, secondStepBody } from "./second-factor.js";
import type { SecondFactorChallenge, SecondFactorOptions } from "./second-factor.js";

/** A pair as the server issued it — lifetimes in seconds. */
export interface PairSession {
    readonly accessToken: string;
    /** Lifetime of the access token, seconds. */
    readonly expiresIn: number;
    readonly refreshToken: string;
    /** Lifetime of the refresh token, seconds — absent when the server does not say. */
    readonly refreshExpiresIn?: number;
}

/** What a first step concluded: the pair, or the second step the server asked for. */
type PairSignIn =
    | { readonly kind: "signed-in"; readonly session: PairSession }
    | ({ readonly kind: "second-factor" } & SecondFactorChallenge);

/**
 * What presenting a refresh token concluded.
 *
 * 🛑 The `"token"` contract's single « unavailable » is TWO here, and telling them apart is the
 * whole point: one leaves the token usable, the other does not.
 *
 * - `notProcessed` — the server answered that it did not do it: `408`, `429`, `500`, `503`, or a
 *   redirection, never followed. The
 *   token was not taken, and the server contract says so (`SERVER_CONTRACT.md` §3.3).
 * - `lost` — no answer, or not a whole one: the network, the time budget, a body cut in transit,
 *   and `502` / `504`, where an intermediary says it lost the server's. The token MAY be spent.
 */
type PairRefreshResult =
    | { readonly verdict: "renewed"; readonly session: PairSession }
    | {
          readonly verdict: "refused";
          readonly status: number;
          readonly reason: string;
          readonly code?: string;
      }
    | { readonly verdict: "notProcessed" | "lost"; readonly reason: string };

/** The transient statuses an INTERMEDIARY answers for a server it lost. */
const GATEWAY_STATUSES: ReadonlySet<number> = new Set([502, 504]);

/** How long a probe may take: it says whether the server can be reached, not how fast. */
const PROBE_TIMEOUT_MS = 5000;

/** A lifetime the store can use: a finite number of seconds greater than 0. */
function _isLifetime(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/**
 * The pair a body carries — `null` when it carries none a client could use. A token that is
 * not a non-empty string, or a lifetime that is not positive, would be stored already dead.
 * An unusable `refresh_expires_in` is dropped rather than refusing the pair: it only bounds
 * what the host is told of the session.
 */
function pairFrom(text: string): PairSession | null {
    let data: unknown;
    try {
        data = JSON.parse(text);
    } catch {
        return null;
    }
    if (typeof data !== "object" || data === null) return null;
    const body = data as Record<string, unknown>;
    const accessToken = body["access_token"];
    const refreshToken = body["refresh_token"];
    const expiresIn = body["expires_in"];
    const refreshExpiresIn = body["refresh_expires_in"];
    if (typeof accessToken !== "string" || accessToken === "") return null;
    if (typeof refreshToken !== "string" || refreshToken === "") return null;
    if (!_isLifetime(expiresIn)) return null;
    return {
        accessToken,
        expiresIn,
        refreshToken,
        ...(_isLifetime(refreshExpiresIn) && { refreshExpiresIn }),
    };
}

/**
 * POSTs a JSON body within the exchange budget — the one transport of the three exchanges. Marked:
 * an exchange is never this plugin's to intercept, whoever configured its route. A redirection is
 * not followed: every one of these bodies is a secret.
 */
function _post(url: string, body: unknown): Promise<Response> {
    return fetchWithTimeout(
        fetch,
        url,
        withoutRedirect(
            anonymousInit({ method: "POST", headers: jsonHeaders(), body: JSON.stringify(body) })
        ),
        EXCHANGE_TIMEOUT_MS
    );
}

/**
 * Reads the answer to a sign-in step — the pair it issued, within the exchange's budget.
 *
 * @throws AuthError `"Network unavailable"` when the body is cut or stalls, `"Invalid server
 *   response…"` when it carries no usable pair.
 */
async function _pairOf(response: Response, deadline: number): Promise<PairSession> {
    let text: string;
    try {
        text = await readWithin(response, deadline);
    } catch {
        throw new AuthError("Network unavailable");
    }
    const session = pairFrom(text);
    if (!session) {
        throw new AuthError(
            "Invalid server response: missing access_token, refresh_token or expires_in"
        );
    }
    return session;
}

/**
 * The second step a refusal announces — `null` unless `auth.secondFactor` is set, the answer is a
 * `403` with its `refusalCode`, and the body carries a challenge.
 */
function _secondStepOf(
    refusal: Awaited<ReturnType<typeof refusalOf>>,
    secondFactor: SecondFactorOptions | undefined
): SecondFactorChallenge | null {
    if (!secondFactor || refusal.status !== 403) return null;
    const code = codeOf(refusal) ?? bodyCodeOf(refusal.body);
    if (code !== secondFactor.refusalCode) return null;
    return challengeOf(refusal.problem?.body ?? refusal.body, secondFactor);
}

/**
 * Signs in with login + password: the pair for the caller to store, or — under
 * `auth.secondFactor` — the challenge of the second step the server asked for.
 *
 * @param url - `auth.endpoint`.
 * @param login - The identifier typed.
 * @param password - The password typed — the function drops its reference to it before it
 *   returns (the string itself cannot be erased), and it is never sent again: the second step
 *   carries the challenge instead.
 * @param readRefusal - `auth.readRefusal`, when the host declared it.
 * @param secondFactor - `auth.secondFactor`, when the host declared it.
 * @returns The pair issued, or the challenge of the second step.
 * @throws AuthError `"Invalid credentials"` on a 401, `"Too many attempts"` on a 429 (with
 *   `retryAfter` when the server said how long), `"Network unavailable"` when the exchange
 *   does not conclude in time or in transit, `"Redirection refused"` when the server answers with
 *   a redirection, another message otherwise. A refusal carries its
 *   `status`, its `problem` and the application `code` it declared.
 */
async function loginPair(
    url: string,
    login: string,
    password: string,
    readRefusal?: ReadRefusal,
    secondFactor?: SecondFactorOptions
): Promise<PairSignIn> {
    const deadline = Date.now() + EXCHANGE_TIMEOUT_MS;
    let pwd = password;
    try {
        let response: Response;
        try {
            response = await _post(url, { login, password: pwd });
        } catch {
            throw new AuthError("Network unavailable");
        }
        if (isRedirected(response)) throw new AuthError("Redirection refused");
        if (!response.ok) {
            const refusal = await refusalOf(response, deadline, readRefusal, !!secondFactor);
            const step = _secondStepOf(refusal, secondFactor);
            if (step) return { kind: "second-factor", ...step };
            throw signInRefusal(refusal);
        }
        return { kind: "signed-in", session: await _pairOf(response, deadline) };
    } finally {
        // As in `AuthClient.login`: the reference is dropped — the string is not erased —, and
        // nothing reads `pwd` afterwards, which is exactly what the rule detects. Directive must stay glued to the statement below.
        // eslint-disable-next-line no-useless-assignment
        pwd = "";
    }
}

/**
 * The second step of a two-step sign-in: posts the challenge and the code to `auth.endpoint`,
 * and returns the pair for the caller to store.
 *
 * 🛑 A refusal of this step carries its `status`, its `code` and the server's words
 * (`serverMessage`), but never its `problem`: that body is the one that may echo the challenge,
 * and an `AuthError` reaches the host's event.
 *
 * @param url - `auth.endpoint`.
 * @param challenge - The challenge the first step received.
 * @param code - The code typed — its reference is dropped before the function returns.
 * @param secondFactor - `auth.secondFactor`.
 * @param readRefusal - `auth.readRefusal`, when the host declared it.
 * @returns The pair issued.
 * @throws AuthError on a refusal (`"Invalid credentials"` on a 401, `"Too many attempts"` on a
 *   429…), `"Network unavailable"` when the exchange does not conclude, `"Redirection refused"`
 *   when the server answers with a redirection.
 */
async function confirmPair(
    url: string,
    challenge: string,
    code: string,
    secondFactor: SecondFactorOptions,
    readRefusal?: ReadRefusal
): Promise<PairSession> {
    const deadline = Date.now() + EXCHANGE_TIMEOUT_MS;
    let typed = code;
    try {
        let response: Response;
        try {
            response = await _post(url, secondStepBody(challenge, typed, secondFactor));
        } catch {
            throw new AuthError("Network unavailable");
        }
        if (isRedirected(response)) throw new AuthError("Redirection refused");
        if (!response.ok) {
            const refusal = await refusalOf(response, deadline, readRefusal, true);
            const refusalCode = codeOf(refusal) ?? bodyCodeOf(refusal.body);
            const words =
                refusal.problem?.detail ?? refusal.problem?.title ?? refusal.serverMessage;
            throw signInRefusal({
                status: refusal.status,
                ...(refusalCode !== undefined && { code: refusalCode }),
                ...(words !== undefined && { serverMessage: words }),
                ...(refusal.retryAfter !== undefined && { retryAfter: refusal.retryAfter }),
            });
        }
        return await _pairOf(response, deadline);
    } finally {
        // Same hygiene as the password: nothing reads `typed` afterwards.
        // eslint-disable-next-line no-useless-assignment
        typed = "";
    }
}

/**
 * Trades a refresh token for a new pair, and says what the attempt concluded.
 *
 * The token goes in the body, never as `Bearer`. 🛑 Unless the verdict is `notProcessed`, the token
 * presented must be taken as SPENT: the server may have rotated it even when the answer never
 * arrived. Only `pair-session.ts` calls this, under its device-wide lock, once it has marked the
 * token as presented.
 *
 * It never throws.
 *
 * @param url - `auth.refreshEndpoint`.
 * @param refreshToken - The refresh token stored.
 * @param readRefusal - `auth.readRefusal`, when the host declared it.
 * @returns The verdict, with the new pair when renewed.
 */
async function refreshPair(
    url: string,
    refreshToken: string,
    readRefusal?: ReadRefusal
): Promise<PairRefreshResult> {
    const deadline = Date.now() + EXCHANGE_TIMEOUT_MS;
    let response: Response;
    try {
        response = await _post(url, { refresh_token: refreshToken });
    } catch (error) {
        return {
            verdict: "lost",
            reason: error instanceof HttpFetchError ? error.kind : "network",
        };
    }
    if (isRedirected(response)) return { verdict: "notProcessed", reason: "redirect" };
    if (TRANSIENT_RENEWAL_STATUSES.has(response.status)) {
        const verdict = GATEWAY_STATUSES.has(response.status) ? "lost" : "notProcessed";
        return { verdict, reason: `status ${response.status}` };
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
        return { verdict: "lost", reason: "body" };
    }
    const session = pairFrom(text);
    if (!session) return { verdict: "refused", status: response.status, reason: "unusable body" };
    return { verdict: "renewed", session };
}

/**
 * Asks the server to revoke a refresh token — and its family.
 *
 * A 2xx is a success, and so is a `400`: RFC 7009 has the server answer 200 to an unknown
 * token, but a server that answers 400 "already revoked" has done what was asked. It never
 * throws: the caller erases the local session whatever this concludes.
 *
 * @param url - `auth.revokeEndpoint`.
 * @param refreshToken - The refresh token to revoke.
 * @returns `true` when the server confirmed.
 */
async function revokePair(url: string, refreshToken: string): Promise<boolean> {
    try {
        const response = await _post(url, { token: refreshToken });
        return response.ok || response.status === 400;
    } catch {
        return false;
    }
}

/**
 * Asks whether the authentication server can be reached, WITHOUT the refresh token — so that a
 * failure proves nothing was sent.
 *
 * Any answer is a yes, a `401` or a `404` included: the route is the host's choice, and what it
 * says does not matter. `502`, `503` and `504` are a no — an intermediary answering for a server
 * that is not there. It never throws.
 *
 * @param url - `auth.probeEndpoint`.
 * @returns `true` when a server answered.
 */
async function probe(url: string): Promise<boolean> {
    try {
        const response = await fetchWithTimeout(
            fetch,
            url,
            anonymousInit({ method: "GET", cache: "no-store", credentials: "omit" }),
            PROBE_TIMEOUT_MS
        );
        return response.status !== 503 && !GATEWAY_STATUSES.has(response.status);
    } catch {
        return false;
    }
}

/** The `"pair"` contract's network side — see {@link PairSession}. */
export const PairAuthClient = {
    login: loginPair,
    confirm: confirmPair,
    refresh: refreshPair,
    revoke: revokePair,
    probe,
};
