/*!
 * GeoLeaf Connector — "pair" session: one renewal per device, shared across tabs
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The lifecycle of a `"pair"` session — an access token held in memory, a single-use refresh
 * token persisted.
 *
 * 🛑 **A REFRESH TOKEN PRESENTED TWICE MAY SIGN THE USER OUT EVERYWHERE.** A server that rotates
 * refresh tokens commonly treats the replay of a spent one as a theft, and revokes the whole
 * family. Two tabs that renew at the same moment do it; so does a page reloaded while a renewal
 * flies, and one that tries again after an answer lost on the way. Hence five rules, all here:
 *
 * 1. **One renewal at a time per device** — a `navigator.locks` lock named after the session.
 *    The store's own deduplication (`token-store.ts`) only merges the calls of ONE tab.
 * 2. **The refresh token is read from the database UNDER the lock**, just before the call: the
 *    tab that held the lock before may have rotated it. Memory is never trusted for it there.
 * 3. **It is MARKED before it is sent**, in one committed transaction that also checks it is still
 *    the one stored and nobody marked it. A token found marked may be spent: it is not presented
 *    again — unless the server declares how long it tolerates it (`auth.reuseInterval`). Without
 *    `navigator.locks` (an old browser, an insecure page), this rule alone keeps two tabs apart.
 * 4. **What was not sent leaves no mark.** The network is asked first: `navigator.onLine`, then
 *    the host's probe (`auth.probeEndpoint`), which carries no token. A browser does not say
 *    whether a failed request left; a request that was never made did not.
 * 5. **The new refresh token is written before anything else happens**, then the pair is shared
 *    with the other tabs (`BroadcastChannel`), which then need no renewal of their own.
 *
 * A session therefore ENDS when its token was presented and the answer never came: erased, and the
 * host told why (`responseLost`). It is the price of rule 3, and it is paid on the device — the
 * alternative is paid by every device of the user.
 *
 * Every session carries an id, drawn at sign-in and kept across rotations; every message names it.
 * The channel and the lock are not ordered with one another: a `renewed` may arrive after the
 * sign-out that followed it, and an `ended` after the sign-in that replaced the session.
 *
 * The lifetimes are the server's: `expires_in` and `refresh_expires_in`, nothing hard-coded. The
 * access token is renewed in the background past 80 % of its lifetime, on a read — no timer.
 */

import { TokenStore } from "./token-store.js";
import type { RefreshFn, RefreshOutcome } from "./token-store.js";
import type { PairRecord } from "./token-db.js";
import { PairAuthClient } from "./auth-pair-client.js";
import type { PairSession } from "./auth-pair-client.js";
import type { ReadRefusal } from "./config.js";
import { EXCHANGE_TIMEOUT_MS } from "./auth-client.js";
import { admits, isAside, joinSession, leaveSession } from "./session-aside.js";
import { announceSessionEnd, readSessionEnd, refusalDetail } from "./session-end.js";
import type { SessionEnd } from "./session-end.js";

/** How a `"pair"` session renews — read from the configuration by `pairOptionsOf` (`config.ts`). */
export interface PairOptions {
    /** `auth.refreshEndpoint`. */
    readonly refreshUrl: string;
    /** `auth.probeEndpoint`: asked, without a token, before the refresh token leaves. */
    readonly probeUrl?: string;
    /** `auth.reuseInterval`, ms: how long a presented token may be presented again. Default 0. */
    readonly reuseMs?: number;
    /** `auth.refreshLifetime`, ms: the refresh token's lifetime when the server does not say. */
    readonly lifetimeMs?: number;
    /** `auth.readRefusal`. */
    readonly readRefusal?: ReadRefusal;
}

/** Past this share of its lifetime, a read renews the access token in the background. */
const RENEW_AT_SHARE = 0.8;

/** The channel the tabs of one origin share pairs on. */
const CHANNEL_NAME = "geoleaf-connector";

/** What the channel carries. Same origin only; never persisted. */
type PairMessage = {
    readonly baseUrl: string;
    /** The session it concerns; absent from a tab running a connector before 1.6.0. */
    readonly sid?: string;
} & (
    | {
          readonly type: "renewed";
          readonly token: string;
          readonly expiresAt: number;
          readonly renewAt: number;
      }
    | { readonly type: "signed-out" }
    | ({ readonly type: "ended" } & SessionEnd)
);

// ─── Which session this tab holds ─────────────────────────────────────────────

/** The session this tab holds, per API — what a message is compared against. */
const _held = new Map<string, string>();

/** The sessions this tab saw end: a message that still speaks of one is late. */
const _ended = new Set<string>();

function _newSessionId(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** This tab no longer holds the session of `baseUrl`; messages that name it are late from now on. */
function _drop(baseUrl: string): void {
    const sid = _held.get(baseUrl);
    if (sid !== undefined) _ended.add(sid);
    _held.delete(baseUrl);
    _bump(baseUrl);
}

/** The session of `baseUrl` is over: dropped, and this tab takes no other unasked (`"notify"`). */
function _close(baseUrl: string): void {
    _drop(baseUrl);
    leaveSession(baseUrl);
}

/** Whether a message about session `sid` concerns the one this tab holds. */
function _concernsHeld(baseUrl: string, sid: string | undefined): boolean {
    const held = _held.get(baseUrl);
    return sid === undefined || held === undefined || held === sid;
}

/**
 * Whether memory received a NEW access token, per session — bumped by this tab's own
 * renewals and by the pairs other tabs share. A renewal that waited for the lock compares it,
 * and does not renew again what the tab before it just renewed.
 */
const _generation = new Map<string, number>();

function _bump(baseUrl: string): void {
    _generation.set(baseUrl, (_generation.get(baseUrl) ?? 0) + 1);
}

/**
 * How long a renewal that finds the pair rotated by another tab waits for that tab's message
 * before renewing on its own. The message is posted right after the rotation is stored, so it
 * is normally a matter of milliseconds; past this, the renewal goes ahead with the database's
 * refresh token — fresh, so never a replay.
 */
const SHARE_WAIT_MS = 1000;

/** Renewals waiting for another tab's pair, per session. */
const _waiters = new Map<string, Set<() => void>>();

/** Resolves when another tab shares a pair for `baseUrl`, or after `ms`. */
function _awaitShared(baseUrl: string, ms: number): Promise<void> {
    return new Promise((resolve) => {
        const set = _waiters.get(baseUrl) ?? new Set<() => void>();
        _waiters.set(baseUrl, set);
        const done = (): void => {
            clearTimeout(timer);
            set.delete(done);
            resolve();
        };
        const timer = setTimeout(done, ms);
        set.add(done);
    });
}

// ─── The device-wide lock ─────────────────────────────────────────────────────

/** The part of `navigator.locks` this module uses. */
interface LockManagerLike {
    request<T>(name: string, callback: () => Promise<T>): Promise<T>;
}

let _lockWarned = false;

/** The browser's lock manager, or `undefined`. */
function _lockManager(): LockManagerLike | undefined {
    const locks = (globalThis.navigator as { locks?: LockManagerLike } | undefined)?.locks;
    return locks && typeof locks.request === "function" ? locks : undefined;
}

/**
 * Runs `run` under the session's device-wide lock — or as is, with one warning, where the
 * browser has no `navigator.locks`.
 */
function _withDeviceLock<T>(baseUrl: string, run: () => Promise<T>): Promise<T> {
    const locks = _lockManager();
    if (locks) return locks.request(`geoleaf-connector:${baseUrl}`, run);
    if (!_lockWarned) {
        _lockWarned = true;
        console.warn(
            "[GeoLeaf Connector] navigator.locks is unavailable: renewals are serialised in this " +
                "tab only. Two tabs never present the same refresh token, but one of them may have " +
                "to wait for the other's next renewal."
        );
    }
    return run();
}

// ─── The channel ──────────────────────────────────────────────────────────────

/**
 * Where the armed channel is published — on the global, as the other listeners of this plugin
 * are: a second copy of the plugin closes the first one's channel when it arms its own, instead
 * of adding a second listener.
 */
interface ChannelHost {
    __GEOLEAF_CONNECTOR_PAIR_CHANNEL__?: BroadcastChannel;
}

/** The channel this copy armed — what it posts on and listens to. */
let _armed: BroadcastChannel | undefined;

function _channel(): BroadcastChannel | undefined {
    return _armed;
}

function _post(message: PairMessage): void {
    try {
        _channel()?.postMessage(message);
    } catch {
        // A closed channel shares nothing: the other tabs renew on their own, under the lock.
    }
}

/** The session a message concerns — unnamed when it was stored before connector 1.6.0. */
function _named(sid: string | undefined): { sid?: string } {
    return sid === undefined ? {} : { sid };
}

function _emit(name: string, baseUrl: string): void {
    if (typeof document === "undefined") return;
    document.dispatchEvent(new CustomEvent(name, { detail: { baseUrl } }));
}

/** Applies what another tab shared, for the session this page serves only. */
function _receive(baseUrl: string, data: unknown): void {
    const message = data as Partial<PairMessage> | null;
    if (!message || message.baseUrl !== baseUrl) return;
    const sid = typeof message.sid === "string" ? message.sid : undefined;
    if (message.type === "renewed") {
        // Posted before the end of the session, delivered after it.
        if (sid !== undefined && _ended.has(sid)) return;
        _adopt(baseUrl, sid, message as Extract<PairMessage, { type: "renewed" }>);
        return;
    }
    if (message.type !== "signed-out" && message.type !== "ended") return;
    if (sid !== undefined) _ended.add(sid);
    // Posted about a session this tab has replaced since.
    if (!_concernsHeld(baseUrl, sid)) return;
    const held = _held.has(baseUrl) || TokenStore.getTokenSync(baseUrl) !== null;
    TokenStore.forgetMemory(baseUrl);
    _close(baseUrl);
    if (message.type === "signed-out") {
        _emit("geoleaf:connector:signed-out", baseUrl);
    } else if (held) {
        // A tab that held nothing has no session to lose — and no window to open for it.
        announceSessionEnd(baseUrl, readSessionEnd(message));
    }
}

/** Whether a value read in a message is a date in milliseconds. */
function _isInstant(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value);
}

/** Takes the pair another tab renewed. */
function _adopt(
    baseUrl: string,
    sid: string | undefined,
    message: Extract<PairMessage, { type: "renewed" }>
): void {
    const { token, expiresAt, renewAt } = message;
    // ⚠️ All three or nothing. A pair whose instants are not finite numbers would be HELD,
    // and the renewal scheduled on a date that is not one: this tab renews on its own
    // instead, exactly as it does when no other tab shares anything.
    if (typeof token !== "string" || token.length === 0) return;
    if (!_isInstant(expiresAt) || !_isInstant(renewAt)) return;
    // The session this tab is signing out of is not one opened elsewhere.
    const leaving = isAside(baseUrl) && sid !== undefined && _held.get(baseUrl) === sid;
    if (leaving || !admits(baseUrl)) return;
    // The pair of ANOTHER session — a sign-in elsewhere: what this tab learned of the previous one,
    // a server that refuses what it issues, is not about this one. A renewal says no such thing.
    if (!_concernsHeld(baseUrl, sid)) TokenStore.forgetMemory(baseUrl);
    TokenStore.holdInMemory(baseUrl, { token, expiresAt, renewAt });
    if (sid !== undefined) _held.set(baseUrl, sid);
    _bump(baseUrl);
    for (const wake of [...(_waiters.get(baseUrl) ?? [])]) wake();
    _emit("geoleaf:connector:token-refreshed", baseUrl);
}

/**
 * Listens to the pairs the other tabs share for `baseUrl`. Idempotent: a second call replaces
 * the channel. Without `BroadcastChannel`, nothing is shared and each tab renews on its own —
 * still one at a time, under the lock.
 */
function armPairChannel(baseUrl: string): void {
    disarmPairChannel();
    _watchLeaving();
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (event: MessageEvent) => _receive(baseUrl, event.data);
    _armed = channel;
    (globalThis as ChannelHost).__GEOLEAF_CONNECTOR_PAIR_CHANNEL__ = channel;
}

/**
 * `true` once the page is leaving (`pagehide`), `false` again if it comes back from the back-forward
 * cache (`pageshow`, `persisted`).
 *
 * 🛑 **A page that leaves concludes nothing.** Under WebKit, a renewal in flight is aborted when the
 * page unloads, and the leaving page still runs its handler: it read the abort as a lost answer,
 * ended the session — erased from the database — and announced it to nobody, while the next page
 * found no session and said nothing. Left alone, the trace stays, and the next page ends the
 * session with its motive, as it does under Chromium.
 */
let _leaving = false;
let _leavingWatched = false;

/**
 * How long a lost answer waits before it is concluded — measured under WebKit: the abort of the
 * request in flight can reach the page BEFORE `pagehide`. A page that is leaving never runs this
 * timer, so nothing is concluded; a page that stays concludes this much later.
 */
const LEAVING_GRACE_MS = 100;

/** Whether the page is leaving, asked after {@link LEAVING_GRACE_MS}. */
function _isLeaving(): Promise<boolean> {
    return new Promise((resolve) => setTimeout(() => resolve(_leaving), LEAVING_GRACE_MS));
}

/** Listens for the page leaving and coming back — once per copy of the plugin. */
function _watchLeaving(): void {
    if (_leavingWatched || typeof globalThis.addEventListener !== "function") return;
    _leavingWatched = true;
    globalThis.addEventListener("pagehide", () => {
        _leaving = true;
    });
    globalThis.addEventListener("pageshow", (event) => {
        if (event.persisted) _leaving = false;
    });
}

/** Closes what {@link armPairChannel} opened — this copy's, and the one the page published. */
function disarmPairChannel(): void {
    const host = globalThis as ChannelHost;
    host.__GEOLEAF_CONNECTOR_PAIR_CHANNEL__?.close();
    delete host.__GEOLEAF_CONNECTOR_PAIR_CHANNEL__;
    _armed?.close();
    _armed = undefined;
}

// ─── Storing a pair ───────────────────────────────────────────────────────────

/** The access token's expiry and renewal point, from the server's lifetime. */
function _accessOf(session: PairSession, now: number) {
    return {
        token: session.accessToken,
        expiresAt: now + session.expiresIn * 1000,
        renewAt: now + session.expiresIn * 1000 * RENEW_AT_SHARE,
    };
}

/**
 * Writes the pair (refresh token first), then shares it. Runs under the lock.
 *
 * @param baseUrl - The API the session authenticates against.
 * @param session - The pair the server issued.
 * @param options - How the session renews — its declared lifetime is read here.
 * @param renews - The record it renews; left out by a sign-in, which starts a session of its own.
 * @param subject - Who signed in, as a digest — a sign-in's only: a renewal keeps its record's.
 * @returns The access token, or `null` when another session took the place of the one renewed.
 */
async function _store(
    baseUrl: string,
    session: PairSession,
    options: Pick<PairOptions, "lifetimeMs">,
    renews?: PairRecord,
    subject?: string
): Promise<string | null> {
    const now = Date.now();
    // The server's lifetime first; the host's declaration only when it says nothing.
    const lifetimeMs =
        session.refreshExpiresIn === undefined
            ? options.lifetimeMs
            : session.refreshExpiresIn * 1000;
    const access = _accessOf(session, now);
    const sid = renews?.sessionId ?? _newSessionId();
    const who = renews ? renews.subject : subject;
    const stored = await TokenStore.savePair(
        baseUrl,
        {
            refreshToken: session.refreshToken,
            sessionId: sid,
            ...(lifetimeMs !== undefined && { refreshExpiresAt: now + lifetimeMs }),
            ...(who !== undefined && { subject: who }),
        },
        access,
        renews?.refreshToken
    );
    if (!stored) return null;
    joinSession(baseUrl);
    if (_held.get(baseUrl) !== sid) _drop(baseUrl);
    _held.set(baseUrl, sid);
    _bump(baseUrl);
    _post({ type: "renewed", baseUrl, sid, ...access });
    return access.token;
}

/**
 * Stores the pair a sign-in obtained, under the lock — a renewal of another tab must not
 * overwrite it with the pair of the session it replaces.
 *
 * @param baseUrl - The API the session authenticates against.
 * @param session - The pair the server issued.
 * @param options - How the session renews — its declared lifetime is read here.
 * @param subject - Who signed in, as a digest (`session-subject.ts`); left out when not known.
 */
function establishPair(
    baseUrl: string,
    session: PairSession,
    options: Pick<PairOptions, "lifetimeMs"> = {},
    subject?: string
): Promise<void> {
    return _withDeviceLock(baseUrl, async () => {
        await _store(baseUrl, session, options, undefined, subject);
    });
}

// ─── Renewing ─────────────────────────────────────────────────────────────────

/** The access token another tab shared since `generation`, or `null`. */
function _sharedSince(baseUrl: string, generation: number): string | null {
    if ((_generation.get(baseUrl) ?? 0) === generation) return null;
    return TokenStore.getTokenSync(baseUrl);
}

const UNAVAILABLE: RefreshOutcome = { verdict: "unavailable" };
const SUPERSEDED: RefreshOutcome = { verdict: "superseded" };

/** Longer than any exchange: a mark older than this belongs to nobody still waiting. */
const IN_FLIGHT_MS = EXCHANGE_TIMEOUT_MS + 2000;

const RESPONSE_LOST: SessionEnd = {
    cause: "responseLost",
    error:
        "The session ended: its refresh token was sent and the answer never came. It may have " +
        "been used, and is not presented again.",
};

/**
 * Whether a token first presented at `at` may be presented again: within what the server declares
 * it tolerates (`auth.reuseInterval`). A negative age — the clock went back — proves nothing, and
 * counts as too old.
 */
function _replayable(at: number, options: PairOptions): boolean {
    const age = Date.now() - at;
    return age >= 0 && age < (options.reuseMs ?? 0);
}

/**
 * Whether a mark may be another tab's renewal still in flight. Only without a lock: under it,
 * nobody else is renewing, and a mark found there is a page that died.
 */
function _maybeInFlight(at: number): boolean {
    const age = Date.now() - at;
    return !_lockManager() && age >= 0 && age < IN_FLIGHT_MS;
}

/** Ends the session of `record` — in the database, in this tab, in the others — and says why. */
async function _end(baseUrl: string, record: PairRecord, end: SessionEnd): Promise<RefreshOutcome> {
    // Signed out, or signed in again, meanwhile: what was learned is about a session gone.
    if (!(await TokenStore.endPairRecord(baseUrl, record.refreshToken))) return SUPERSEDED;
    _close(baseUrl);
    _post({ type: "ended", baseUrl, ..._named(record.sessionId), ...end });
    announceSessionEnd(baseUrl, end);
    return {
        verdict: "refused",
        presented: record.refreshToken,
        cause: end.cause,
        ...refusalDetail(end.status, end.code),
    };
}

/**
 * Marks the stored token and presents it, and says what came of the session. Runs under the lock.
 *
 * @param baseUrl - The API the session authenticates against.
 * @param record - The session as the database holds it.
 * @param options - How it renews.
 * @returns What the renewal concluded.
 */
async function _present(
    baseUrl: string,
    record: PairRecord,
    options: PairOptions
): Promise<RefreshOutcome> {
    const presented = record.refreshToken;
    const marked = record.presentedAt;
    const at = marked ?? Date.now();
    if (marked === undefined) {
        // Rule 3 — the trace first, and nothing is sent without it.
        const mark = await TokenStore.markPresented(baseUrl, presented, at);
        if (mark === "gone") return SUPERSEDED;
        if (mark !== "marked") return UNAVAILABLE;
    } else if (_maybeInFlight(at)) {
        // 🛑 Without the device lock, a trace this young may be ANOTHER TAB's renewal still in
        // flight — within the tolerance too: presenting the token now would be the double
        // presentation the contract forbids. Waited for, never replayed.
        return UNAVAILABLE;
    } else if (!_replayable(at, options)) {
        return _end(baseUrl, record, RESPONSE_LOST);
    }

    const send = () => PairAuthClient.refresh(options.refreshUrl, presented, options.readRefusal);
    let result = await send();
    let first = marked === undefined;
    if (result.verdict === "lost" && _replayable(at, options)) {
        // Within the declared tolerance, once and at once: the store's pause after an outage
        // would outlast it.
        result = await send();
        first = false;
    }

    switch (result.verdict) {
        case "renewed": {
            const stored = await _store(baseUrl, result.session, options, record);
            if (stored === null) return SUPERSEDED;
            _emit("geoleaf:connector:token-refreshed", baseUrl);
            return { verdict: "renewed", token: stored };
        }
        case "notProcessed":
            // Only the mark of THIS presentation is taken back: an earlier one may have been
            // received, and a « not now » to the second says nothing of the first.
            if (first) await TokenStore.unmarkPresented(baseUrl, presented);
            return UNAVAILABLE;
        case "lost":
            // The page is leaving: the answer was lost with it — see `_leaving`.
            if (await _isLeaving()) return UNAVAILABLE;
            return _replayable(at, options) ? UNAVAILABLE : _end(baseUrl, record, RESPONSE_LOST);
        case "refused":
            return _end(baseUrl, record, {
                cause: "refused",
                error: "The session ended: the server refused to renew it.",
                ...refusalDetail(result.status, result.code),
            });
    }
}

/**
 * One renewal, under the lock: the pair another tab just renewed, or the database's refresh token
 * presented once.
 *
 * @param baseUrl - The API the session authenticates against.
 * @param options - How it renews.
 * @param generation - This tab's memory generation when the renewal was asked for.
 * @param seen - The refresh token stored when the renewal was asked for, before the lock.
 * @returns What the renewal concluded.
 */
async function _renewUnderLock(
    baseUrl: string,
    options: PairOptions,
    generation: number,
    seen: string | undefined
): Promise<RefreshOutcome> {
    // Signed out while it waited for the lock, under `"notify"`.
    if (isAside(baseUrl)) return { verdict: "absent" };
    // Rule 2 — the tab that held the lock before may have renewed: its pair is in memory now.
    const shared = _sharedSince(baseUrl, generation);
    if (shared) return { verdict: "renewed", token: shared };
    const record = await TokenStore.readPairRecordOrUnreadable(baseUrl);
    // A database that cannot be read says nothing of the session: kept, and not renewed now.
    if (record === "unreadable") return UNAVAILABLE;
    if (!record) {
        // Ended by another tab while this one could not hear it — frozen, or without a channel.
        if (_held.has(baseUrl)) {
            TokenStore.forgetMemory(baseUrl);
            _close(baseUrl);
            _emit("geoleaf:connector:signed-out", baseUrl);
        }
        return { verdict: "absent" };
    }
    if (seen !== undefined && record.refreshToken !== seen && _channel()) {
        // Rotated by another tab while this one waited: its pair is on the channel.
        await _awaitShared(baseUrl, SHARE_WAIT_MS);
        const late = _sharedSince(baseUrl, generation);
        if (late) return { verdict: "renewed", token: late };
    }
    return _present(baseUrl, record, options);
}

/**
 * Whether the authentication server can be reached — asked before anything leaves (rule 4).
 * Without a probe, only what the browser is sure of: that it is offline.
 */
function _reachable(options: PairOptions): Promise<boolean> {
    if (globalThis.navigator?.onLine === false) return Promise.resolve(false);
    return options.probeUrl ? PairAuthClient.probe(options.probeUrl) : Promise.resolve(true);
}

/**
 * The `"pair"` contract's renewal, as the store calls it (`RefreshFn`): it goes through the
 * store's deduplication, outage pause and remembered refusal like the `"token"` one.
 *
 * ⚠️ The network is asked BEFORE the lock: a probe that hangs must not hold the other tabs, nor a
 * sign-out.
 *
 * @param options - How the session renews.
 * @returns The renewal of a session.
 */
function pairRenewal(options: PairOptions): RefreshFn {
    return async (baseUrl: string) => {
        const generation = _generation.get(baseUrl) ?? 0;
        const before = await TokenStore.readPairRecord(baseUrl);
        if (before) {
            if (before.sessionId !== undefined) _held.set(baseUrl, before.sessionId);
            if (!(await _reachable(options))) return UNAVAILABLE;
        }
        return _withDeviceLock(baseUrl, () =>
            _renewUnderLock(baseUrl, options, generation, before?.refreshToken)
        );
    };
}

// ─── Signing out ──────────────────────────────────────────────────────────────

/**
 * Ends a `"pair"` session: erased locally — in every tab — FIRST, then revoked on the server
 * when `revokeUrl` is set. The erasure does not wait for the server and does not depend on it:
 * a revocation that fails leaves a token the server will expire, never a session on the device.
 *
 * @param baseUrl - The API the session authenticates against.
 * @param revokeUrl - `auth.revokeEndpoint`, or `undefined` for a local sign-out.
 * @param onErased - Called once the session is erased, before the revocation is sent.
 * @returns Whether the server confirmed the revocation — `false` without `revokeUrl`.
 */
function endPair(
    baseUrl: string,
    revokeUrl: string | undefined,
    onErased: () => void
): Promise<boolean> {
    // Before the lock: what another tab shares while this one waits for it is not taken.
    leaveSession(baseUrl);
    return _withDeviceLock(baseUrl, async () => {
        const read = await TokenStore.readPairRecordOrUnreadable(baseUrl);
        const record = read === "unreadable" ? null : read;
        // An unreadable database is not an empty one: this tab may still hold the refresh token,
        // and that copy is revoked instead. Read before `clear`, which empties memory.
        const presented =
            record?.refreshToken ??
            (read === "unreadable" ? TokenStore.heldRefreshToken(baseUrl) : undefined);
        if (!(await TokenStore.clear(baseUrl))) {
            console.warn(
                "[GeoLeaf Connector] Sign-out could not erase the session from this device's " +
                    "database: a reload would resume it" +
                    (revokeUrl && presented ? ", unless the revocation below succeeds." : ".")
            );
        }
        if (record?.sessionId !== undefined) _held.set(baseUrl, record.sessionId);
        _close(baseUrl);
        _post({ type: "signed-out", baseUrl, ..._named(record?.sessionId) });
        onErased();
        if (!revokeUrl || !presented) return false;
        return PairAuthClient.revoke(revokeUrl, presented);
    });
}

/** The `"pair"` session's lifecycle — see the module's header. */
export const PairSessions = {
    establish: establishPair,
    renewal: pairRenewal,
    end: endPair,
    armChannel: armPairChannel,
    disarmChannel: disarmPairChannel,
};
