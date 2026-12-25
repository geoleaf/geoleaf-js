/*!
 * GeoLeaf Connector — the end of a session, and why
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Why a session ended, and the one event that says it — `geoleaf:connector:auth-error`.
 *
 * Three modules end a session: the store, when a renewal is refused; `pair-session.ts`, which also
 * ends one whose answer was lost; the interceptor, when the host has no token left to give. The
 * event used to carry an English sentence and nothing a host could branch on.
 */

/**
 * Why a session ended.
 *
 * - `refused` — the server refused the renewal, or answered one that cannot renew.
 * - `responseLost` — `"pair"` only: the refresh token was presented and its answer never came. It
 *   may be spent, and presenting a spent token again may revoke the whole family.
 * - `hostToken` — `getToken` mode: the host had no token to give after a `401`.
 */
type SessionEndCause = "refused" | "responseLost" | "hostToken";

/** What is known of the end of a session. */
export interface SessionEnd {
    readonly cause: SessionEndCause;
    /** English, for logs and support. */
    readonly error: string;
    /** HTTP status of the refusal, when a server answered. */
    readonly status?: number;
    /** The application's code for the refusal, when it declared one. */
    readonly code?: string;
}

const CAUSES: readonly SessionEndCause[] = ["refused", "responseLost", "hostToken"];

/**
 * Reads the end of a session out of a message another tab posted.
 *
 * The message crossed a channel any script of the origin can post to: each member is taken
 * only in the type the host is promised. A cause that is not one of the three is read as
 * `refused` — the session did end, and this is the cause that asks for a new sign-in.
 *
 * @param message - The message, as received.
 * @returns What it says of the end, members of another type left out.
 */
export function readSessionEnd(message: object): SessionEnd {
    const raw: {
        readonly cause?: unknown;
        readonly error?: unknown;
        readonly status?: unknown;
        readonly code?: unknown;
    } = message;
    const cause = CAUSES.find((known) => known === raw.cause) ?? "refused";
    const error = typeof raw.error === "string" ? raw.error : "The session ended in another tab";
    const status =
        typeof raw.status === "number" && Number.isFinite(raw.status) ? raw.status : undefined;
    const code = typeof raw.code === "string" ? raw.code : undefined;
    return { cause, error, ...refusalDetail(status, code) };
}

/** What is known of a refusal — a member that is not is absent, never `undefined`. */
export function refusalDetail(
    status: number | undefined,
    code: string | undefined
): Pick<SessionEnd, "status" | "code"> {
    return { ...(status !== undefined && { status }), ...(code !== undefined && { code }) };
}

/**
 * Tells the host its session ended. Members that are not known are absent, never `undefined`.
 *
 * @param baseUrl - The API the session authenticated against.
 * @param end - Why it ended.
 */
export function announceSessionEnd(baseUrl: string, end: SessionEnd): void {
    if (typeof document === "undefined") return;
    document.dispatchEvent(
        new CustomEvent("geoleaf:connector:auth-error", {
            detail: {
                baseUrl,
                error: end.error,
                cause: end.cause,
                ...refusalDetail(end.status, end.code),
            },
        })
    );
}
