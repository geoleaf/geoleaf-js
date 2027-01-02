/*!
 * GeoLeaf Connector — Token Store
 * RAM cache + silent refresh for the session tokens, over the database of `token-db.ts`.
 * No external dependencies, no @core imports.
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

import { EXCHANGE_TIMEOUT_MS } from "./auth-client.js";
import { isAside } from "./session-aside.js";
import { announceSessionEnd, refusalDetail } from "./session-end.js";
import {
    idbDelete,
    idbGet,
    idbPut,
    idbTransact,
    markPresented,
    readPairRecord,
    readPairRecordOrUnreadable,
    unmarkPresented,
} from "./token-db.js";
import type { PairRecord } from "./token-db.js";
import type { SessionEnd } from "./session-end.js";
import { UNAVAILABLE, asOutcome, subjectMember } from "./token-shapes.js";
import type {
    MemoryEntry,
    RefreshFn,
    RefreshOutcome,
    SessionOptions,
    SessionState,
    StoredToken,
} from "./token-shapes.js";

// What the store speaks in is declared beside it; its importers keep reading it from here.
export type { RefreshFn, RefreshOutcome, SessionState } from "./token-shapes.js";

// ─── RAM cache ────────────────────────────────────────────────────────────────

const _cache = new Map<string, MemoryEntry>();

/**
 * The refresh token stored for a `"pair"` session, mirrored in memory — written BEFORE the
 * database, like `_cache`, so that a compare-and-set never reads a database that lags behind.
 * Dropped when another tab says it rotated the pair: the database then decides.
 */
const _pairRefresh = new Map<string, string>();

// ─── Refresh state ────────────────────────────────────────────────────────────

let _refreshFn: RefreshFn | null = null;
const _refreshPromise = new Map<string, Promise<RefreshOutcome>>();

/**
 * Until when no new renewal is attempted, after one that did not conclude.
 *
 * 🛑 **Deduplication only merges CONCURRENT attempts.** During an outage every request that met
 * a 401 started its own POST once the previous one had failed — a map pan meant dozens of them
 * against an authentication server already struggling. One attempt per exchange window
 * ({@link EXCHANGE_TIMEOUT_MS}); the connector's retry triggers (network back, foreground, a new
 * capture) pass it, since each is a change of state worth one more try.
 */
const _pausedUntil = new Map<string, number>();

/**
 * Until when no new renewal is attempted, after one whose token the server refused at once
 * ({@link holdRenewals}).
 *
 * 🛑 **Apart from the pause of an outage, because they do not end alike.** A pair another tab
 * renewed and shared proves the server answers again: the outage is over. It proves nothing of a
 * server that ISSUES tokens and refuses them — that pair is one more of them. Kept together, two
 * tabs lifted each other's hold at every renewal, and each pair taken in resumed the queue, which
 * asked for the next one.
 */
const _heldUntil = new Map<string, number>();

/**
 * The token whose renewal the server refused — remembered for as long as it is the one stored.
 *
 * A refusal is final for that token: asking again cannot change it. It used to be forgotten at
 * once, so every reader of an expired session asked again — `configure()`, then the read before
 * a request, then the 401 path of that request: three round trips before the session was
 * declared dead. Storing or erasing a token forgets it ({@link _endOutage}); so does a reload.
 */
const _refusedToken = new Map<string, Extract<RefreshOutcome, { verdict: "refused" }>>();

/** Whether the current outage was reported — once per episode, not once per request. */
const _outageReported = new Set<string>();

// ─── Internal functions ───────────────────────────────────────────────────────

/** A new token ends any outage in progress, and any refusal remembered. */
function _endOutage(baseUrl: string): void {
    _pausedUntil.delete(baseUrl);
    _outageReported.delete(baseUrl);
    _refusedToken.delete(baseUrl);
}

/** A token THIS tab stored or erased ends a hold too: the next renewal may go at once. */
function _startAfresh(baseUrl: string): void {
    _endOutage(baseUrl);
    _heldUntil.delete(baseUrl);
}

/**
 * Persists the token of a sign-in to IDB and feeds the RAM cache — the WHOLE record: whatever
 * was stored for `baseUrl` is replaced, its subject included.
 *
 * @param baseUrl - The API the token authenticates against.
 * @param token - The token.
 * @param expiresAt - Its expiry, timestamp ms.
 * @param subject - Who signed in, as a digest (`session-subject.ts`); left out when not known.
 */
async function save(
    baseUrl: string,
    token: string,
    expiresAt: number,
    subject?: string
): Promise<void> {
    const entry = { token, expiresAt, ...subjectMember(subject) };
    _cache.set(baseUrl, entry);
    _startAfresh(baseUrl);
    await idbPut({ baseUrl, ...entry });
}

/**
 * Reads from RAM cache first, then IDB. Feeds RAM cache on IDB hit.
 *
 * @returns The token as stored — expired or not — with its subject when one is known; `null`
 *   when no `"token"` session is stored.
 */
async function load(
    baseUrl: string
): Promise<{ token: string; expiresAt: number; subject?: string } | null> {
    const cached = _cache.get(baseUrl);
    if (cached) return cached;
    const record = await idbGet(baseUrl);
    if (record?.token !== undefined && record.expiresAt !== undefined) {
        const entry = {
            token: record.token,
            expiresAt: record.expiresAt,
            ...subjectMember(record.subject),
        };
        _cache.set(baseUrl, entry);
        return entry;
    }
    return null;
}

/**
 * Removes a token from IDB and RAM cache. Memory is always emptied.
 *
 * @returns `false` when the database refused the erasure: its record outlives the sign-out.
 */
async function clear(baseUrl: string): Promise<boolean> {
    _cache.delete(baseUrl);
    _pairRefresh.delete(baseUrl);
    _startAfresh(baseUrl);
    return idbDelete(baseUrl);
}

/**
 * The `"pair"` refresh token this tab holds in memory — the copy a sign-out revokes when the
 * database cannot be read.
 */
function heldRefreshToken(baseUrl: string): string | undefined {
    return _pairRefresh.get(baseUrl);
}

/**
 * The token that identifies the session stored right now — the one a renewal presents, and the
 * one a verdict is compared against.
 *
 * Memory first, since every write lands there first; then the database, which alone still holds
 * an expired token `getTokenSync` evicted from memory. Under the `"pair"` contract it is the
 * REFRESH token: the access token is not what a renewal presents.
 */
async function _storedToken(baseUrl: string): Promise<string | null> {
    const pair = _pairRefresh.get(baseUrl);
    if (pair !== undefined) return pair;
    const cached = _cache.get(baseUrl);
    if (cached) return cached.token;
    const record = await idbGet(baseUrl);
    return record?.refreshToken ?? record?.token ?? null;
}

/**
 * The token a refusal is judged against — {@link _storedToken}, except that a `"token"` session
 * the DATABASE holds wins over this tab's memory.
 *
 * 🛑 **Two tabs, one database.** This tab may still hold in memory the token the other tab has
 * just renewed and stored: a refusal of that old token, judged against memory, matched — and
 * `clear()` erased the database, the other tab's fresh session with it. The database is what the
 * tabs share, so it decides; this tab's stale copy is dropped, and its next read takes the
 * database's token. A `"pair"` record keeps {@link _storedToken}'s order: its memory may be AHEAD
 * of the database (see {@link endPairRecord}).
 *
 * @param baseUrl - The API the token authenticates against.
 * @returns The token a verdict concerns when it is the one stored, or `null`.
 */
async function _verdictHolder(baseUrl: string): Promise<string | null> {
    const record = await idbGet(baseUrl);
    if (record && record.refreshToken === undefined && record.token !== undefined) {
        if (_cache.get(baseUrl)?.token !== record.token) _cache.delete(baseUrl);
        return record.token;
    }
    return _storedToken(baseUrl);
}

// ─── "pair" contract ──────────────────────────────────────────────────────────

/**
 * Erases a `"pair"` session, only if `refreshToken` is still the one the DATABASE holds.
 *
 * ⚠️ Never against memory: its mirror may be ahead of the database — a pair the database refused
 * to store — and the session would then never be erased, nor its end announced.
 *
 * @param baseUrl - The API the session authenticates against.
 * @param refreshToken - The token whose session ends.
 * @returns `true` when the session was erased.
 */
async function endPairRecord(baseUrl: string, refreshToken: string): Promise<boolean> {
    let ended = false;
    try {
        ended = await idbTransact(baseUrl, (record, store) => {
            if (record?.refreshToken !== refreshToken) return false;
            store.delete(baseUrl);
            return true;
        });
    } catch {
        // Not known to be erased: the next attempt finds the record, and ends it then.
    }
    if (ended) forgetMemory(baseUrl);
    return ended;
}

/**
 * Stores a `"pair"` session: the refresh token in the database FIRST, then the access token in
 * memory. 🛑 In that order: a renewal that dies between the two leaves a session the next
 * renewal can still use, while the reverse would leave a spent refresh token stored.
 *
 * @param baseUrl - The API the session authenticates against.
 * @param pair - The refresh token, its expiry, its session, and its subject when one is known.
 * @param access - The access token, its expiry and its renewal point (ms).
 * @param presented - The token this pair renews: stored only if it is still the one in the
 *   database. Left out by a sign-in, which replaces whatever is there.
 * @returns `false` when another session took the place of the one `presented` renewed — or when
 *   this tab signed out meanwhile and is kept aside: the pair is stored, and held by nobody here.
 */
async function savePair(
    baseUrl: string,
    pair: PairRecord,
    access: { token: string; expiresAt: number; renewAt: number },
    presented?: string
): Promise<boolean> {
    let stored = true;
    try {
        stored = await idbTransact(baseUrl, (record, store) => {
            if (presented !== undefined && record?.refreshToken !== presented) return false;
            store.put({ baseUrl, ...pair });
            return true;
        });
    } catch {
        // IDB unavailable — the session lives in memory, for as long as its access token.
    }
    if (!stored) return false;
    // A renewal that concludes after this tab left: the database must know the token the server
    // now expects — the sign-out waiting for the lock revokes THAT one — and this tab must not.
    if (presented !== undefined && isAside(baseUrl)) return false;
    _pairRefresh.set(baseUrl, pair.refreshToken);
    _startAfresh(baseUrl);
    _cache.set(baseUrl, { ...access, ...subjectMember(pair.subject) });
    return true;
}

/**
 * Holds an access token in memory only — what another tab's renewal shares. The database
 * already holds the refresh token that tab wrote, so the memory mirror of it is dropped and
 * the next comparison reads the database.
 *
 * ⚠️ It ends an outage, never a hold ({@link _heldUntil}): the caller forgets the session first
 * when the pair is another one's. The subject this tab knew stays: the pair shared is the same
 * session's, or memory was forgotten first.
 */
function holdInMemory(
    baseUrl: string,
    access: { token: string; expiresAt: number; renewAt: number }
): void {
    _pairRefresh.delete(baseUrl);
    _endOutage(baseUrl);
    _cache.set(baseUrl, { ...access, ...subjectMember(_cache.get(baseUrl)?.subject) });
}

/** Forgets every session from memory: the device is being forgotten. */
function forgetAllMemory(): void {
    [..._cache.keys(), ..._pairRefresh.keys()].forEach((baseUrl) => forgetMemory(baseUrl));
}

/** Forgets a session from memory only — another tab erased it from the database, or replaced it. */
function forgetMemory(baseUrl: string): void {
    _cache.delete(baseUrl);
    _pairRefresh.delete(baseUrl);
    _startAfresh(baseUrl);
}

/**
 * Stores a renewed token — only if the DATABASE still holds the token the renewal presented.
 *
 * 🛑 **A verdict applies to the token it concerns, and to no other.** A renewal in flight while
 * the user signs out would otherwise store its result and resurrect the session they ended —
 * and emit `token-refreshed`, which resumes the queue after a sign-out.
 *
 * 🛑 **Judged against the database, never against this tab's memory.** The sign-out may be
 * ANOTHER TAB's: this tab's memory then still holds the token presented, the comparison matched,
 * and the renewed token went back into the database the other tab had just emptied. The database
 * is what the tabs share, so it decides — read and written in one transaction. When it holds
 * something else, this tab's memory follows it: the token another tab renewed, or nothing.
 *
 * The rest of the record is kept as it was — the subject of the session does not change when
 * its token does.
 *
 * ⚠️ A database that cannot be read says nothing of the other tabs: this tab's own memory is then
 * all there is to judge against, and the token lives there.
 *
 * @param baseUrl - The API the token authenticates against.
 * @param presented - The token the renewal presented.
 * @param token - The renewed token.
 * @param expiresAt - Its expiry, timestamp ms.
 * @returns `true` when stored, `false` when the store changed meanwhile.
 */
async function saveIfCurrent(
    baseUrl: string,
    presented: string,
    token: string,
    expiresAt: number
): Promise<boolean> {
    let verdict: { stored: true; subject?: string } | { stored: false; held: StoredToken | null };
    try {
        verdict = await idbTransact(baseUrl, (record, store) => {
            if (record?.token !== presented) return { stored: false, held: record ?? null };
            store.put({ ...record, token, expiresAt });
            return { stored: true, ...subjectMember(record.subject) };
        });
    } catch {
        if ((await _storedToken(baseUrl)) !== presented) return false;
        verdict = { stored: true, ...subjectMember(_cache.get(baseUrl)?.subject) };
    }
    if (!verdict.stored) {
        _followDatabase(baseUrl, verdict.held);
        return false;
    }
    _cache.set(baseUrl, { token, expiresAt, ...subjectMember(verdict.subject) });
    _startAfresh(baseUrl);
    return true;
}

/** Aligns this tab's memory on what the database holds instead of the token it presented. */
function _followDatabase(baseUrl: string, held: StoredToken | null): void {
    if (held?.token !== undefined && held.expiresAt !== undefined) {
        _cache.set(baseUrl, {
            token: held.token,
            expiresAt: held.expiresAt,
            ...subjectMember(held.subject),
        });
    } else {
        _cache.delete(baseUrl);
    }
}

/**
 * Ends a session the server refused: erases it and tells the host — only if the refused token
 * is still the one stored.
 *
 * ⚠️ A sign-in that completed while the refused renewal was in flight stored a NEW token;
 * erasing it, and reopening the login window through `auth-error`, would undo what the user
 * just did. The same compare-and-set as {@link saveIfCurrent}, for the same reason.
 *
 * ⚠️ Under `"pair"`, `pair-session.ts` has already ended it, under its lock: nothing is stored any
 * more, and this answers `false` without a second announcement.
 *
 * @param baseUrl - The API the token authenticates against.
 * @param refusal - The refusal: the token it concerns, and why when it is known.
 * @param message - The `error` carried by `geoleaf:connector:auth-error`.
 * @returns `true` when the session was ended.
 */
async function declareSessionDead(
    baseUrl: string,
    refusal: { readonly presented: string } & Partial<
        Pick<SessionEnd, "cause" | "status" | "code">
    >,
    message: string
): Promise<boolean> {
    if ((await _verdictHolder(baseUrl)) !== refusal.presented) return false;
    await clear(baseUrl);
    announceSessionEnd(baseUrl, {
        cause: refusal.cause ?? "refused",
        error: message,
        ...refusalDetail(refusal.status, refusal.code),
    });
    return true;
}

/**
 * RAM cache only — NEVER reads IDB.
 * Returns null if not loaded or expired.
 * Used by maplibre-bridge (synchronous transformRequest).
 */
function getTokenSync(baseUrl: string): string | null {
    const entry = _cache.get(baseUrl);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
        _cache.delete(baseUrl);
        return null;
    }
    return entry.token;
}

// ─── Refresh internals ────────────────────────────────────────────────────────

/**
 * Holds the renewals of `baseUrl` for one exchange window: the server refused the token it had
 * just issued.
 *
 * 🛑 **A SERVER THAT RENEWS AND REFUSES MADE THE QUEUE RESUME LOOP, AND NOTHING BOUNDED IT.** A
 * signing key out of step between two nodes, an audience set wrong: every 401 renewed with
 * success, `token-refreshed` resumed the queue, and the next 401 renewed again — as soon as the
 * resume OPENED a pass instead of joining the running one, which a requeue slower than the replay
 * of the refused request makes it do. Measured on the delivered bundle on 19/09/2026, with the
 * requeue slowed by 50 ms: 142 to 147 renewals in ten seconds, until the page closed.
 *
 * A renewal whose token is refused at once is therefore treated as one that could not conclude:
 * the session is kept, the queue waits, and the next renewal comes after the window — or at one
 * of the relaunch's triggers, each a change of state. A token THIS tab stores ends the hold, as it
 * ends an outage; a pair another tab shares ends the outage only ({@link _heldUntil}).
 *
 * @param baseUrl - The API whose server refused the token it had just renewed.
 */
function holdRenewals(baseUrl: string): void {
    _heldUntil.set(baseUrl, Date.now() + EXCHANGE_TIMEOUT_MS);
    if (_outageReported.has(baseUrl)) return;
    _outageReported.add(baseUrl);
    console.warn(
        "[GeoLeaf Connector] The server refused the token it had just renewed — the session is " +
            "kept, and no renewal is tried again before the exchange window ends."
    );
}

/** Reports an outage once per episode — the store never talks to the network, it only says so. */
function _reportOutage(baseUrl: string): void {
    if (_outageReported.has(baseUrl)) return;
    _outageReported.add(baseUrl);
    console.warn(
        "[GeoLeaf Connector] The session could not be renewed right now — it is kept, and the " +
            "renewal will be tried again."
    );
}

/**
 * The refusal already received for the token stored now, or `null` — answered without a round
 * trip (see {@link _refusedToken}).
 */
async function _knownRefusal(baseUrl: string): Promise<RefreshOutcome | null> {
    const refused = _refusedToken.get(baseUrl);
    if (refused === undefined) return null;
    // The refusal as it was received — its cause, status and code included: a bare one lost them
    // for every reader after the first, and `auth-error` with them.
    if ((await _storedToken(baseUrl)) === refused.presented) return refused;
    // Another token was stored by a path that does not go through `save` — nothing known of it.
    _refusedToken.delete(baseUrl);
    return null;
}

async function _doRefresh(baseUrl: string, renew: RefreshFn | null): Promise<RefreshOutcome> {
    const known = await _knownRefusal(baseUrl);
    if (known) return known;
    if (!renew) {
        // Nothing can renew this session. A stored token is then a refused one: the login
        // window must reopen, rather than a session nothing will ever bring back.
        const stored = await _storedToken(baseUrl);
        return stored ? { verdict: "refused", presented: stored } : { verdict: "absent" };
    }
    try {
        return asOutcome(await renew(baseUrl));
    } catch (err) {
        // An exception proves nothing about the session — it is not an explicit refusal.
        console.warn("[GeoLeaf Connector] Renewal failed unexpectedly:", err);
        return UNAVAILABLE;
    }
}

/**
 * Anti-concurrent refresh — callers join the in-flight promise; after an attempt that did not
 * conclude, no new one before the pause ends (see {@link _pausedUntil}), nor before the hold does
 * after a renewed token the server refused (see {@link _heldUntil}); after a refusal, no new one
 * for that token at all (see {@link _refusedToken}).
 *
 * ⚠️ The in-flight promise is joined whoever started it: the session is the `baseUrl`'s, and a
 * renewal of it concerns every reader of that session.
 */
function _refreshToken(
    baseUrl: string,
    bypassPause = false,
    renew: RefreshFn | null = _refreshFn
): Promise<RefreshOutcome> {
    const inflight = _refreshPromise.get(baseUrl);
    if (inflight !== undefined) return inflight;
    const until = Math.max(_pausedUntil.get(baseUrl) ?? 0, _heldUntil.get(baseUrl) ?? 0);
    if (!bypassPause && until > Date.now()) return Promise.resolve(UNAVAILABLE);
    const p = _doRefresh(baseUrl, renew)
        .then((outcome) => {
            if (outcome.verdict === "unavailable") {
                _pausedUntil.set(baseUrl, Date.now() + EXCHANGE_TIMEOUT_MS);
                _reportOutage(baseUrl);
            } else if (outcome.verdict === "refused") {
                _refusedToken.set(baseUrl, outcome);
            }
            return outcome;
        })
        .finally(() => _refreshPromise.delete(baseUrl));
    _refreshPromise.set(baseUrl, p);
    return p;
}

/**
 * The renewal in flight for `baseUrl`, or `null`.
 *
 * For a caller reacting to a change of state (`renewal-retry.ts`): a verdict reached by an
 * attempt that started BEFORE the network came back describes the world before it, and must not
 * be taken for an answer to the event.
 */
function inflightRefresh(baseUrl: string): Promise<RefreshOutcome> | null {
    return _refreshPromise.get(baseUrl) ?? null;
}

// ─── resolveSession / getTokenAsync ───────────────────────────────────────────

/**
 * RAM cache → IDB → renewal, and what came of it.
 *
 * Sequence:
 *  1. RAM cache hit with >30s margin → the token (proactive renewal when <5 min left, or past
 *     80 % of its lifetime under the "pair" contract — the entry's `renewAt`)
 *  2. IDB hit with >30s margin → populate RAM, the token (same proactive renewal)
 *  3. A token stored, expired or close to it → renewal; its verdict when it does not renew
 *  4. Nothing stored → `absent`, as for a tab kept aside of it (`session-aside.ts`)
 *
 * @param baseUrl - The API the token authenticates against.
 * @param options - `renew`: the renewal to use instead of the page's.
 * @returns The token, or why there is none.
 */
async function resolveSession(
    baseUrl: string,
    options: SessionOptions = {}
): Promise<SessionState> {
    // A tab kept aside of the session the others opened has none, whatever is stored.
    if (isAside(baseUrl)) return { token: null, verdict: "absent" };
    const now = Date.now();
    const renew = options.renew === undefined ? _refreshFn : options.renew;

    // 1. RAM cache — valid with >30s margin
    const cached = _cache.get(baseUrl);
    if (cached && cached.expiresAt > now + 30_000) {
        if (now >= (cached.renewAt ?? cached.expiresAt - 300_000)) {
            void _refreshToken(baseUrl, false, renew);
        }
        return { token: cached.token };
    }

    // 2. IDB fallback — a "token" record only: a "pair" record holds no access token, and
    // falls to the renewal (3), which is how a reload resumes a "pair" session.
    const record = await idbGet(baseUrl);
    if (
        record?.token !== undefined &&
        record.expiresAt !== undefined &&
        record.expiresAt > now + 30_000
    ) {
        _cache.set(baseUrl, {
            token: record.token,
            expiresAt: record.expiresAt,
            ...subjectMember(record.subject),
        });
        if (record.expiresAt - now < 300_000) void _refreshToken(baseUrl, false, renew);
        return { token: record.token };
    }

    // 3. Token expired or close to expiry — renew
    if (record || cached) return _stateOf(baseUrl, await _refreshToken(baseUrl, false, renew));

    // 4. No token at all
    return { token: null, verdict: "absent" };
}

/** The session a renewal leaves behind it. */
function _stateOf(baseUrl: string, outcome: RefreshOutcome): SessionState {
    switch (outcome.verdict) {
        case "renewed":
            return { token: outcome.token };
        case "refused":
            return { token: null, ...outcome };
        case "unavailable":
        case "absent":
            return { token: null, verdict: outcome.verdict };
        case "superseded": {
            // The store changed while the renewal flew: what it holds NOW decides.
            const current = getTokenSync(baseUrl);
            return current ? { token: current } : { token: null, verdict: "absent" };
        }
    }
}

/**
 * IDB → RAM cache → returns token or null if not authenticated / expired.
 *
 * The token of {@link resolveSession}, for callers that only present it. ⚠️ Its `null` does not
 * say WHY — a caller that decides something from the absence of a token (`configure()`) reads
 * `resolveSession` instead.
 *
 * @param baseUrl - The API the token authenticates against.
 * @param options - `renew`: the renewal to use instead of the page's.
 * @returns The token, or `null`.
 */
async function getTokenAsync(
    baseUrl: string,
    options: SessionOptions = {}
): Promise<string | null> {
    return (await resolveSession(baseUrl, options)).token;
}

/**
 * Refreshes unconditionally, whatever the store holds.
 *
 * 🛑 **`getTokenAsync` CANNOT reach the refresh once a token is gone.** Its third branch
 * is guarded by `if (record || cached)`, so the 401 path — which used to clear the store
 * first — landed on branch 4 and returned `null` without ever trying. That guard is
 * right for a READ (nothing to renew when nothing was ever stored); it is wrong for a
 * caller who KNOWS a session existed and wants it renewed.
 *
 * ⚠️ It goes through `_refreshToken`, never `_doRefresh`, so concurrent callers still
 * join the SAME in-flight promise — the anti-concurrency property must not be paid for
 * by the recovery path. The pause after an outage — or after a renewed token the server refused —
 * applies too, unless `bypassPause`.
 *
 * ⚠️ One case answers without a round trip, `bypassPause` or not: the token stored is the one
 * whose renewal the server already refused. The refusal is returned again as it was.
 *
 * @param baseUrl - The API this token authenticates against.
 * @param options - `bypassPause`: try now even within the pause — for a change of state.
 * @returns What the renewal concluded.
 */
async function forceRefresh(
    baseUrl: string,
    options: { readonly bypassPause?: boolean } = {}
): Promise<RefreshOutcome> {
    if (isAside(baseUrl)) return { verdict: "absent" };
    return _refreshToken(baseUrl, options.bypassPause === true);
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Persists authentication tokens across reloads.
 *
 * ⚠️ Persistence is the point and the risk: a stored token outlives the page, so sign-out
 * must clear it here and not only in memory. See {@link AuthClient} for the network side.
 */
export const TokenStore = {
    save,
    saveIfCurrent,
    load,
    clear,
    heldRefreshToken,
    declareSessionDead,
    getTokenSync,
    getTokenAsync,
    resolveSession,
    forceRefresh,
    inflightRefresh,
    holdRenewals,
    readPairRecord,
    readPairRecordOrUnreadable,
    markPresented,
    unmarkPresented,
    endPairRecord,
    savePair,
    holdInMemory,
    forgetMemory,
    forgetAllMemory,

    /**
     * Installs the PAGE's renewal — the one the singleton's 401 path and its relaunch use.
     *
     * Called by `configure()` alone, and on every call: `null` when the configuration has no
     * `auth.endpoint`, so that a previous configuration's renewal does not outlive it. An
     * instance of `createConnector()` never calls it: it passes its own renewal to its reads.
     */
    _setRefreshFn(fn: RefreshFn | null): void {
        _refreshFn = fn;
    },
};
