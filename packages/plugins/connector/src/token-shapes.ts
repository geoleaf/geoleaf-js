/*!
 * GeoLeaf Connector — Token Store: the shapes it speaks in
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * What the token store holds and answers, and the pure helpers that read those shapes — apart
 * from the store, which keeps the state and every access to it.
 *
 * The verdicts of a renewal and the session a caller reads are re-exported by `token-store.ts`:
 * its importers name them from there.
 */

import type { SessionEnd } from "./session-end.js";

/**
 * A token held in memory: `renewAt` is when a read renews it in the background, `subject` who
 * signed in (`session-subject.ts`) when that is known.
 */
export interface MemoryEntry {
    token: string;
    expiresAt: number;
    renewAt?: number;
    subject?: string;
}

/** The `subject` member of a record or a memory entry — absent, never `undefined`. */
export function subjectMember(subject: string | undefined): { subject?: string } {
    return subject === undefined ? {} : { subject };
}

/**
 * What a renewal attempt concluded, in the store's terms.
 *
 * - `renewed` — the new token, already stored.
 * - `refused` — the renewal cannot succeed. `presented` is the token the server refused, so that
 *   ending the session never erases a DIFFERENT token stored meanwhile. `cause`, `status` and
 *   `code` say why, when it is known.
 * - `unavailable` — the attempt did not conclude; the session is kept.
 * - `absent` — nothing is stored: there is no session to renew, nor to end.
 * - `superseded` — the store changed while the attempt was in flight (a sign-in, a sign-out):
 *   what it learned is about a token that is no longer there, and is dropped.
 */
export type RefreshOutcome =
    | { readonly verdict: "renewed"; readonly token: string }
    | ({ readonly verdict: "refused"; readonly presented: string } & Partial<
          Pick<SessionEnd, "cause" | "status" | "code">
      >)
    | { readonly verdict: "unavailable" | "absent" | "superseded" };

/**
 * The session as a caller about to present it sees it: a token, or why there is none.
 *
 * `unavailable` is the case that must not be read as an absence — a stored session whose
 * renewal could not be reached right now. `refused` carries the refusal itself: ending the session
 * takes the token it concerns, and reading the store again could end a sign-in made meanwhile.
 */
export type SessionState =
    | { readonly token: string }
    | ({ readonly token: null } & Extract<RefreshOutcome, { verdict: "refused" }>)
    | { readonly token: null; readonly verdict: "absent" | "unavailable" };

/**
 * A renewal: trades the session stored for `baseUrl` for a new one, and says what came of it.
 *
 * The PAGE's renewal is installed by `configure()` alone (`_setRefreshFn`) — the singleton's 401
 * path and its relaunch use it. An instance of `createConnector()` passes its own to the reads
 * it makes (the `renew` option of `resolveSession`), and never touches the page's. On the API the
 * page serves, what it passes IS the page's: one session, one server to renew it.
 */
export type RefreshFn = (baseUrl: string) => Promise<RefreshOutcome>;

/** How a read of the session renews it. */
export interface SessionOptions {
    /**
     * The renewal to use instead of the page's: what an instance of `createConnector()` passes.
     * `null` means none — never the page's. Left out, the page's is used.
     */
    readonly renew?: RefreshFn | null;
}

/** The outcome of a renewal that concluded nothing: the session is neither renewed nor ended. */
export const UNAVAILABLE: RefreshOutcome = { verdict: "unavailable" };

const _VERDICTS = new Set(["renewed", "refused", "unavailable", "absent", "superseded"]);

/**
 * The delegate's answer, or `unavailable` when it is not one — a delegate written against the
 * former `string | null` contract must not be read as a renewal, nor as a refusal.
 */
export function asOutcome(value: unknown): RefreshOutcome {
    const verdict = (value as { verdict?: unknown } | null)?.verdict;
    return typeof verdict === "string" && _VERDICTS.has(verdict)
        ? (value as RefreshOutcome)
        : UNAVAILABLE;
}

/** What a record says of a `"token"` session — every member absent from a `"pair"` one. */
export interface StoredToken {
    token?: string;
    expiresAt?: number;
    subject?: string;
}
