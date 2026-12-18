/*!
 * @geoleaf/mcp — who may talk to the preview server
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The preview listens on the loopback address, which every page the user opens can reach: a
 * public page could post to it, and a domain rebound to `127.0.0.1` could read from it. Three
 * locks, checked before a request body is read:
 *
 * - the `Host` header names the loopback (a rebound domain sends its own name) — checked by the
 *   server for every request;
 * - a request that says where it comes from (`Origin`, `Sec-Fetch-Site`) comes from the preview
 *   itself;
 * - the request carries the session secret in an `Authorization: Bearer` header.
 *
 * The secret is earned once: the URL a tool hands the model carries, in its fragment, an opening
 * code the page trades for it. The code is good for one trade only, and for a few minutes: it stays
 * in the conversation, but it opens nothing once used. The secret comes back in the body of that
 * trade, and the page keeps it in memory only. There is no cookie: a browser sends the cookies of
 * `127.0.0.1` to every port of it, so any other local server would receive one and could replay
 * it. A header is sent only by the script that sets it, to the address it names. The price: a page
 * reloaded by hand has lost its secret, and is reopened by a new opening URL.
 *
 * Codes and secrets are 128 random bits, compared in constant time. A session lasts twelve hours,
 * and at most eight are open at once: the oldest closes first. Each session has a rank, the order
 * of its opening: the channel lets a session replace the page it reaches only if it was opened
 * after the one attached, so a session cannot take the page back from a newer one.
 *
 * Each session also holds a data key, which the page puts in its own path (`/s/<key>/`). The core
 * reads the profile's files without credentials — by an address under the page's — and such a
 * read carries no header: the key in the path stands for the session there. It is handed only to
 * a page that holds the secret, and only grants reading the profile shown.
 */

import { randomBytes, timingSafeEqual } from "node:crypto";

/** How long an opening code stays good if nobody uses it. */
const CODE_LIFETIME_MS = 10 * 60 * 1000;

/** Codes pending at once; the oldest goes when a new one would pass this. */
const MAX_PENDING_CODES = 8;

/** How long a session lasts from its opening: a working day; the model hands a new URL after. */
const SESSION_LIFETIME_MS = 12 * 60 * 60 * 1000;

/** Sessions open at once; the oldest closes when a new one would pass this. */
const MAX_SESSIONS = 8;

/** Random bytes in a code and in a session secret: 128 bits. */
const SECRET_BYTES = 16;

/** The window over which a session's messages are counted. */
const RATE_WINDOW_MS = 10_000;

/**
 * Messages a session may post per window: a boot status and one reply per request leave a wide
 * margin; past it, a page that floods the server is refused until the window turns.
 */
const MAX_MESSAGES_PER_WINDOW = 60;

/** A fresh random secret, URL-safe. */
function secret(): string {
    return randomBytes(SECRET_BYTES).toString("base64url");
}

/** Constant-time equality of two secrets; strings of another length are simply unequal. */
function sameSecret(a: string, b: string): boolean {
    const x = Buffer.from(a, "utf8");
    const y = Buffer.from(b, "utf8");
    return x.length === y.length && timingSafeEqual(x, y);
}

/** An open session: its secret, its data key, its rank, when it ends, what it posted. */
interface Session {
    readonly secret: string;
    readonly dataKey: string;
    /** The order of its opening, from 1: a later session has a higher rank. */
    readonly rank: number;
    readonly expires: number;
    /** The start of the current counting window, and the messages posted in it. */
    window: { start: number; count: number };
}

/** What a page receives when it trades its opening code. */
export interface OpenedSession {
    /** The session secret, to send as `Authorization: Bearer <secret>`. */
    readonly secret: string;
    /** The session's rank: see {@link PreviewAccess.rankOf}. */
    readonly rank: number;
}

/** The opening codes and the sessions of one preview server. */
export class PreviewAccess {
    private codes: Array<{ readonly code: string; readonly expires: number }> = [];
    /** Each open session, oldest first. */
    private sessions: Session[] = [];
    private lastRank = 0;

    /**
     * @param now - The clock, for the tests.
     */
    constructor(private readonly now: () => number = Date.now) {}

    /**
     * Issues an opening code, for one URL handed to the model or one reload of the page.
     *
     * @returns The code.
     */
    issueCode(): string {
        const code = secret();
        this.codes = this.liveCodes().slice(-(MAX_PENDING_CODES - 1));
        this.codes.push({ code, expires: this.now() + CODE_LIFETIME_MS });
        return code;
    }

    /**
     * Revokes every opening code still pending: once a page holds the link, a URL handed out
     * before must not take it from that page.
     */
    revokeCodes(): void {
        this.codes = [];
    }

    /**
     * Trades an opening code for a session. The code is spent whatever happens next.
     *
     * @param code - The code the page read from its URL.
     * @returns The new session's secret and rank, or `null` when the code is unknown, expired or
     *   already used. Opening a ninth session closes the oldest.
     */
    open(code: string): OpenedSession | null {
        const live = this.liveCodes();
        const match = live.find((c) => sameSecret(c.code, code));
        this.codes = live.filter((c) => c !== match);
        if (match === undefined) return null;
        const t = this.now();
        const session: Session = {
            secret: secret(),
            dataKey: secret(),
            rank: ++this.lastRank,
            expires: t + SESSION_LIFETIME_MS,
            window: { start: t, count: 0 },
        };
        this.sessions = [...this.liveSessions().slice(-(MAX_SESSIONS - 1)), session];
        return { secret: session.secret, rank: session.rank };
    }

    /**
     * True when the request carries the secret of a live session.
     *
     * @param request - The request.
     * @returns Whether it belongs to an opened page.
     */
    hasSession(request: Request): boolean {
        return this.sessionOf(request) !== undefined;
    }

    /**
     * The rank of the request's session: the order in which it was opened, from 1.
     *
     * @param request - The request.
     * @returns The rank, or `null` without a live session.
     */
    rankOf(request: Request): number | null {
        return this.sessionOf(request)?.rank ?? null;
    }

    /**
     * Counts one message posted by the request's session, and says whether it is within the
     * session's rate.
     *
     * @param request - A request carrying a live session's secret.
     * @returns False when the session has posted too much in the current window, or has none.
     */
    allowMessage(request: Request): boolean {
        const session = this.sessionOf(request);
        if (session === undefined) return false;
        const t = this.now();
        if (t - session.window.start >= RATE_WINDOW_MS) session.window = { start: t, count: 0 };
        session.window.count++;
        return session.window.count <= MAX_MESSAGES_PER_WINDOW;
    }

    /**
     * The data key of the request's session.
     *
     * @param request - A request carrying the session secret.
     * @returns The key, or `null` without a live session.
     */
    dataKeyOf(request: Request): string | null {
        return this.sessionOf(request)?.dataKey ?? null;
    }

    /**
     * True when a key is the data key of a live session.
     *
     * @param key - The key read from a path.
     * @returns Whether it opens the profile's files.
     */
    hasDataKey(key: string): boolean {
        return this.liveSessions().some((session) => sameSecret(session.dataKey, key));
    }

    private sessionOf(request: Request): Session | undefined {
        const value = bearerOf(request);
        if (value === null) return undefined;
        return this.liveSessions().find((session) => sameSecret(session.secret, value));
    }

    private liveSessions(): Session[] {
        const t = this.now();
        return this.sessions.filter((session) => session.expires > t);
    }

    private liveCodes(): Array<{ readonly code: string; readonly expires: number }> {
        const t = this.now();
        return this.codes.filter((c) => c.expires > t);
    }
}

/**
 * The token of an `Authorization: Bearer <token>` header.
 *
 * @param request - The request.
 * @returns The token, or `null` when the header is absent or of another scheme.
 */
function bearerOf(request: Request): string | null {
    const header = request.headers.get("authorization");
    if (header === null) return null;
    const match = /^Bearer[ ]+([A-Za-z0-9._~+/=-]+)[ ]*$/i.exec(header);
    return match?.[1] ?? null;
}

/**
 * True when a request comes from a page of another origin than the preview's. A request without
 * `Origin` nor `Sec-Fetch-Site` is a navigation or a program, which the session secret still
 * decides.
 *
 * @param request - The request.
 * @param port - The preview's port.
 * @returns Whether to refuse it.
 */
export function fromForeignPage(request: Request, port: number): boolean {
    const site = request.headers.get("sec-fetch-site");
    if (site !== null && site !== "same-origin" && site !== "none") return true;
    const origin = request.headers.get("origin");
    if (origin === null) return false;
    return origin !== `http://127.0.0.1:${port}` && origin !== `http://localhost:${port}`;
}
