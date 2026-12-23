/*!
 * GeoLeaf Core (offline capability) — Outbox push and identity reconciliation
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Push — the `outbox` drain, and identity reconciliation.
 *
 * The `outbox` got its first writer with local edits; this module gives it its first
 * real READER. The cycle is then closed: pull → read locally → edit off-network →
 * push back when the network returns (here).
 *
 * ## What makes replay idempotent, and why it was not possible before
 *
 * 🛑 **The CLIENT identity goes on the wire.** The body carries `local_id`, outside the
 * property whitelist — business columns belong to the form, this one belongs to the
 * protocol. It is what lets the SERVER refuse a duplicate itself: measured against the
 * proof backend, replaying the same `local_id` yields **409** on a `UNIQUE` constraint,
 * not on a caller convention. `sync_queue` carried no client identity — which is
 * exactly why idempotence was deferred until here.
 *
 * ⚠️ **A 409 is therefore a SUCCESS**, not an error: it says "I already have it".
 * Treating it as failure would make the queue loop on an entry the server did accept.
 *
 * ## Reconciliation
 *
 * When a `create` returns, the server yields its identifier. It is written **into the
 * record itself** (`FeatureRecord.serverId`), not into the queue entry: the queue
 * references only `localId` (contract), and it disappears once pushed. Without that
 * write, the entity would be re-created on the next pull instead of recognised.
 *
 * ## Retry belongs to the QUEUE, not the transport
 *
 * ⚠️ The transport is `fetchBounded` and **not** `FetchHelper`, which retries on its
 * own. Two retry authorities — one in the transport, one in `attempts`/`failed` —
 * would count each other and make the attempt count inexplicable. That is the very
 * shape of the "two mechanisms that never meet" defect closed elsewhere.
 *
 * @version 1.0.0
 */

import { Log } from "../../../utils/log/index.js";
import { StorageContract } from "../../../kernel/shared/index.js";
import { DrainHooksContract } from "../../../kernel/shared/drain-hooks-seam.js";
import { SessionReaderContract } from "../../../kernel/shared/session-reader-seam.js";
import { fetchBounded } from "../../../utils/general/fetch-bounded.js";
import {
    belongsToActiveProfile,
    coreActiveProfileId,
    coreProfileLayerConfig,
} from "../config-seam.js";
import { markerOf, readServerVersion, recordConflict } from "./conflict-store.js";
import { clearRestoredStatus } from "../poi-restore/poi-restore.js";
import { isUnsafeKey } from "../../../utils/general/object-path-guard.js";
import { authMark, type MarkedRequestInit } from "./write-auth-mark.js";
import { filteredUrl, judgeWriteAddress } from "./write-address.js";
import type {
    FeatureRecord,
    OutboxEntry,
    QuarantineReason,
    VersionMarker,
    WriteAuth,
} from "../../../contracts/sync.contract.js";

/** Property carrying the client identity on the wire. Shared with the backend schema. */
const CLIENT_ID_PROPERTY = "local_id";

/** Preference key holding the last instant the server accepted something. */
export const LAST_SYNC_PREFERENCE = "offline.lastSyncAt";

/**
 * Replay budget — TOTAL number of attempts before quarantine, first one included.
 *
 * 🛑 **IT NO LONGER EXISTED.** A `MAX_REPLAY_ATTEMPTS = 3` lived in the v3 queue, where
 * it was enforced **at write time**; it left with the store. Measured then: the outbox
 * did carry an `attempts` field, but this engine neither incremented nor capped it —
 * the budget was **already absent from the v4 path** before that removal, which only
 * made it visible.
 *
 * Product consequence without it: a failing entry is replayed **indefinitely**, and the
 * `quarantined` state the contract describes as "kept, but not replayable as-is" is
 * reached by `markFailure` below — four declared `QuarantineReason`s, four producers.
 * ⚠️ This comment said "is reached by NO path — three motives declared, zero producers"
 * for a while, in the very file that produces them. And the exit from that quarantine
 * now exists: `write/quarantine-api.ts`.
 *
 * ⚠️ It counts TOTAL attempts, not retries: `4` = one initial send + three replays. Same
 * convention as the download's `RetryHandler`, so a reader does not have to wonder
 * which of the two applies.
 *
 * 🛑 **IT WAS `3` UNTIL 01/10/2026, AND THAT MADE THE THIRD DELAY BELOW UNREACHABLE.** The
 * third failure was the quarantine, so only the 30 s and the 2 min ever applied: a server
 * away for three minutes set the whole queue aside until someone pressed "retry all". With
 * four attempts the three delays are all waited, and an entry is set aside after about ten
 * minutes of failures instead of two and a half.
 */
const MAX_REPLAY_ATTEMPTS = 4;

/**
 * Delay before an entry that just failed may be replayed — the base, then ×4 per attempt.
 *
 * 🛑 **THE BUDGET COUNTED GESTURES, NOT TIME, AND THAT IS WHAT MADE IT WRONG.** A handful
 * of TOTAL attempts is a defensible number for a network coming back; it is an absurd one
 * for as many drains fired inside the same minute. And the drain fires on network return
 * **and** on the operator's "Retry" button, with `attempts` persisted: a few clicks
 * during a maintenance window set aside a field capture whose only remaining exit — at
 * the time the width of `rejectedByServer` was measured — was destruction.
 *
 * ⚠️ **The deferral is written ON THE ENTRY and read by the drain — never awaited.** A
 * `setTimeout` inside the send would put the retry back into the transport, which
 * `fetchBounded` deliberately does not do (see the header: two retry authorities count
 * each other), and would block the walk over the rest of the queue.
 *
 * ⚠️ **The three numbers are a product decision, not a measurement**: 30 s covers a
 * passing radio hole, 2 min a cell handover, 8 min a maintenance window — and the cap
 * keeps a whole tour from ending on one entry that waits an hour. They are named here so
 * the next reader changes a value, not a mechanism. Three delays take FOUR attempts to be
 * waited: see {@link MAX_REPLAY_ATTEMPTS}.
 */
const RETRY_BACKOFF_BASE_MS = 30_000;
const RETRY_BACKOFF_FACTOR = 4;
const RETRY_BACKOFF_MAX_MS = 480_000;

/**
 * Network failures in a row, per entry, for this session — the rung of the deferral when the
 * network is mute, since a mute network leaves `attempts` untouched.
 *
 * ⚠️ In memory and not on {@link OutboxEntry}: the entry type is published, and a reload starting
 * the ladder again at 30 s costs one early retry, not a capture. Cleared by any other outcome, and
 * ignored for an entry re-armed since (`nextAttemptAt` reset by a re-edit or a requeue).
 */
const _networkFailures = new Map<string, number>();

/**
 * Age past which an `inFlight` entry is considered abandoned rather than in flight.
 *
 * 🛑 **A WIDE MULTIPLE OF THE TRANSPORT CAP, AND THE MULTIPLE IS THE POINT.**
 * `fetchBounded` aborts at 15 s, so past a minute no request of ours is still running:
 * either the response came back, or the session that sent it is gone. Reclaiming below
 * that threshold would race a LIVE push — two tabs share this database but not their
 * network — and a `DELETE` sent twice earns a 404, i.e. an immediate quarantine on an
 * operation that had succeeded.
 *
 * ⚠️ The two values must move together: shortening the transport cap without shortening
 * this one only delays recovery, lengthening it past this one makes the race real.
 */
const IN_FLIGHT_GRACE_MS = 60_000;

/**
 * Statuses that say "not NOW", as opposed to "not like that".
 *
 * 🛑 **THIS DISTINCTION DID NOT EXIST, AND ITS ABSENCE CONDEMNED CAPTURES.** Until
 * 09/08/2026 `pushOne` had a single branch for everything that is neither 409 nor 404:
 * a maintenance 503 and a definitive 403 both came out under the same
 * `rejectedByServer`. That motive being excluded from `REQUEUEABLE`
 * (`quarantine-api.ts`), a transient server outage exhausted the budget then made the
 * entry NON-REPLAYABLE — its only exit became `discardQuarantined`, i.e. destroying
 * the capture. The drain triggers on network return **and on the "Retry" button**, and
 * `attempts` is persistent: three clicks during a maintenance window sufficed.
 *
 * ⚠️ **Each member is here for its own reason, not because it is a 5xx**: 500/502/503/
 * 504 name a server or intermediary unable to answer, 408 a timeout, 429 a refused
 * rate. All become true again without the entry changing. **501 is NOT here**: it does
 * not say "not now" but "I do not know this verb", which calls for immediate
 * quarantine — see {@link PushFailure}.
 */
const TRANSIENT_SERVER_STATUSES: ReadonlySet<number> = new Set([408, 429, 500, 502, 503, 504]);

/** The server declares it does not implement the verb — HTTP 501. */
const NOT_IMPLEMENTED_STATUS = 501;

/**
 * The status that says "I do not know who you are" — HTTP 401.
 *
 * 🛑 **403 IS NOT HERE, and the exclusion is the interesting half.** A first draft put it
 * beside 401 on the grounds that "both lift with a session carrying the right". They do
 * not lift the same way: 401 says the session is over — signing back in fixes it, and
 * that is a gesture the operator owns; 403 says the identity is known and lacks the
 * right, which no sign-in changes. Widening to 403 would also have destroyed the
 * counter-proof deliberately placed on 09/08/2026 (« un 403 épuisé RESTE un refus »),
 * whose whole job is to prove that `rejectedByServer` has not been over-narrowed. A
 * motive that swallows its own counter-proof cannot be checked any more.
 */
const UNAUTHORIZED_STATUS = 401;

/**
 * Why a send failed.
 *
 * ⚠️ **Only the values this module PRODUCES are declared.** A first draft carried three
 * more — `layerUnknown`, `noWriteTarget`, `recordMissing` — that no path ever returned:
 * those cases are handled in the loop, before the send. A union member nothing produces
 * is indistinguishable from a typo, exactly what the contract holds against a
 * pre-declared dialect.
 */
type PushFailure =
    /**
     * The server refused for a reason replay will not fix.
     *
     * ⚠️ **NARROWED on 09/08/2026.** This member named EVERY non-409/non-404 failure
     * until then, server outages included. It now covers only definitive refusals —
     * the 4xx other than 404 and 501: malformed request, missing right, disallowed
     * verb, unprocessable entity.
     */
    | "rejectedByServer"
    /**
     * The server was in no state to answer, and may be at the next drain.
     *
     * It does NOT carry its own `QuarantineReason`: at the cap it falls onto
     * `retryBudgetExhausted`, which says exactly what happened — the budget was spent
     * without the server ever answering actionably — and which is **replayable**.
     */
    | "serverUnavailable"
    /**
     * The server does not know the verb — HTTP 501.
     *
     * 🛑 **IMMEDIATE quarantine, and yet REPLAYABLE.** Both halves derive from the
     * meaning: replaying an unimplemented verb through the whole budget only waits
     * (same argument as `deletedOnServer`), but the server upgrade IS the lifting of
     * the cause, and it is not observable here — so it is entrusted to the operator,
     * like `retryBudgetExhausted`.
     *
     * ⚠️ This mirrors the `rest`-dialect carve-out below, which treats a CLIENT-side
     * "not implemented" as replayable. Treating them as opposites of each other was
     * the measured asymmetry that commanded the narrowing.
     */
    | "notImplementedByServer"
    /** The network did not answer. */
    | "networkError"
    /**
     * The session is over — 401 on a write. A 403 is not a session state but a missing
     * right, which no sign-in lifts: it stays `rejectedByServer` (see `UNAUTHORIZED_STATUS`).
     *
     * 🛑 **It is NOT a sub-case of `rejectedByServer`, and the difference decides the
     * capture's fate.** That member means "replay cannot fix this"; an expired session is
     * the one thing replay fixes as soon as the operator signs back in. Landing there
     * left a field capture with destruction as its only exit.
     *
     * ⚠️ It also HALTS the drain, alone among the failures: everything queued behind it
     * would meet the same dead session, and in the connector's token mode the requests
     * that follow do not even carry an `Authorization` header any more.
     */
    | "authRequired"
    /**
     * The server no longer knows the entity — 404 on an `update` or a `delete`.
     *
     * ⚠️ **The operation vocabulary DECIDES**, and that is what makes this member
     * producible: a 404 on a `create` says the endpoint is wrong, not that the entity
     * vanished. Confusing them would quarantine a misconfigured layer under a motive
     * that accuses the server.
     */
    | "deletedOnServer";

/** What a full drain did. */
interface PushReport {
    readonly attempted: number;
    /**
     * Entries the drain deliberately walked past, their retry delay not yet elapsed.
     *
     * ⚠️ **Without this member, a drain that does nothing is indistinguishable from an
     * empty queue** — `attempted: 0` on both. The operator pressing "Retry" during a
     * backoff window would see a report saying nothing happened, with no way to tell
     * "there is nothing to send" from "not yet".
     */
    readonly deferred: number;
    /**
     * What stopped the drain before the end of the queue, or `null`.
     *
     * ⚠️ **Without it, a halted drain is indistinguishable from a finished one**, and the
     * difference is everything: forty captures still due, or none. `attempted` alone
     * cannot say it — a queue of one and a halt on the first entry produce the same
     * figure.
     *
     * - `authRequired` — a 401 on a write: the session is over, and the capture that met it
     *   was set aside.
     *
     * A missing session is NOT a halt — see `heldForSession`.
     */
    readonly haltedBy: "authRequired" | null;
    /**
     * Captures of a layer declaring `write.auth: "bearer"` that the pass walked past because
     * the session reader says no session is open.
     *
     * NOTHING was sent for them: each stays `pending`, is not counted in `attempted`, and
     * spent none of its budget. The pass goes on — a capture of a layer that needs no session
     * leaves behind them. It does not pause the automatic triggers either: a capture walked
     * past costs no request, and that is what lets it leave on its own once the session is
     * back.
     */
    readonly heldForSession: number;
    /**
     * Captures of a `write.auth: "bearer"` layer that the pass walked past because they were
     * made under ANOTHER session: their {@link OutboxEntry.owner} is not the subject the
     * session reader names now.
     *
     * As for `heldForSession`, nothing was sent, counted or spent: each stays `pending` and
     * leaves on the first pass run under the session that made it. Always `0` when the reader
     * names no subject, and for captures that carry no owner.
     */
    readonly heldForOwner: number;
    readonly pushed: number;
    readonly failed: number;
    /** Entries the server already knew — a 409 on the client identity. */
    readonly alreadyPresent: number;
    /** Conflicts DETECTED then settled by `lastWriteWins`. */
    readonly conflicts: number;
    readonly refused: "engineUnavailable" | null;
}

/** What one send concluded — shared by `pushOne` and the 409 settlement it delegates. */
interface PushOutcome {
    ok: boolean;
    serverId?: string;
    alreadyPresent?: boolean;
    conflicted?: boolean;
    failure?: PushFailure;
    /** Status of the refusal, when the server answered — it travels with the entry. */
    httpStatus?: number;
    /**
     * The freshness marker the server returned with the written row — `null` when the answer
     * carried none. Absent when the outcome says nothing about the row (a 409 settlement).
     */
    version?: VersionMarker | null;
}

/** Write target resolved from the layer declaration. */
interface WriteTarget {
    /** The judged address (`judgeWriteAddress`): absolute, without query nor fragment. */
    readonly endpoint: string;
    readonly dialect: "rest" | "collection";
    readonly geometryProperty: string;
    readonly properties: readonly string[] | null;
    /** Column serving as freshness marker — the conflict filter. */
    readonly versionProperty: string;
    /** What the layer declared under `write.auth` — `null` when it declared nothing known. */
    readonly auth: WriteAuth | null;
}

/**
 * The two database modules the drain reads and writes, reduced to what it uses.
 *
 * ⚠️ `list()` replaces `listByState()` here: it is the only one of the two that
 * returns GLOBAL insertion order. `listByState` holds it within one state — enough for
 * whoever reads a single state, never for whoever replays two.
 */
interface OutboxModule {
    /** Every entry, in insertion order (`seq` key, `autoIncrement`). */
    list(): Promise<OutboxEntry[]>;
    updateState(
        id: string,
        state: string,
        patch?: {
            attempts?: number;
            quarantine?: QuarantineReason;
            quarantineStatus?: number;
            inFlightAt?: number | null;
            nextAttemptAt?: number | null;
            baseVersion?: VersionMarker | null;
        }
    ): Promise<void>;
    remove(id: string): Promise<void>;
}
interface FeaturesModule {
    get(layerId: string, localId: string): Promise<FeatureRecord | null>;
    put(record: FeatureRecord): Promise<void>;
    remove(layerId: string, localId: string): Promise<void>;
}

/**
 * Marks a failure: increments the budget, and sets aside when it is exhausted.
 *
 * 🛑 **A SINGLE EXIT POINT FOR FAILURE.** The drain's four failure paths each did
 * `updateState(id, "failed")` — four writes, none touching `attempts`. A counter
 * nobody increments caps nothing, and a cap spread over four sites would have
 * desynchronised at the first fifth path.
 *
 * @param outbox - The queue module.
 * @param entry - The entry that just failed; its `attempts` is the tally's base.
 * @param reason - IMMEDIATE quarantine motive, when replay can change nothing.
 *   Without it, the entry stays `failed` until the budget is exhausted.
 * @param lastFailure - What made the last send fail, when there was one. It DECIDES
 *   the motive at the cap: an exhausted server refusal is not an exhausted mute
 *   network.
 * @param httpStatus - Status of the refusal, when there was one. It TRAVELS WITH THE
 *   ENTRY instead of staying in a `Log.warn` nobody opens in the field.
 * @returns `true` when the entry went into quarantine.
 */
async function markFailure(
    outbox: OutboxModule,
    entry: OutboxEntry,
    reason?: QuarantineReason,
    lastFailure?: PushFailure,
    httpStatus?: number
): Promise<boolean> {
    // 🛑 ONLY AN ANSWER OF THE SERVER SPENDS THE BUDGET. Off the network every capture fires a
    // pass, and a mute network spent a field capture's whole budget in ten minutes, the operator
    // still walking. It is deferred like any failure, never set aside for it.
    const spent = (entry.attempts ?? 0) + 1;
    const mute = lastFailure === "networkError";
    const attempts = mute ? (entry.attempts ?? 0) : spent;
    // 🛑 The deferral still CLIMBS on a mute network: computed on the unspent budget, it stayed
    // at 30 s for a whole tour facing a dead server — a field terminal woken twice a minute.
    // An entry re-armed (`nextAttemptAt` back to 0 by a re-edit or « retry ») starts the ladder
    // again: kept, a create re-edited during an outage waited 8 min for a server back in one.
    const previous = entry.nextAttemptAt ? (_networkFailures.get(entry.id) ?? 0) : 0;
    const muteRun = mute ? previous + 1 : 0;
    if (mute) _networkFailures.set(entry.id, muteRun);
    else _networkFailures.delete(entry.id);
    const rung = mute ? attempts + muteRun : spent;
    // ⚠️ An IMMEDIATE quarantine does not consume the budget, it short-circuits it:
    // replaying a layer that lost its `write` block through the whole budget only waits.
    //
    // 🛑 AT THE CAP, THE MOTIVE FOLLOWS THE LAST FAILURE. A server that refuses to the
    // end of the budget REFUSED; a network mute all along said nothing. Writing
    // `retryBudgetExhausted` in both cases would have produced one true motive and one
    // false one under the same name — and left `rejectedByServer` declared without a
    // producer, which the contract itself calls "indistinguishable from a typo".
    //
    // ⚠️ **THIS REASONING WAS RIGHT, AND ITS PREMISE WAS FALSE.** "A server that
    // refuses to the end REFUSED" assumes `rejectedByServer` names a refusal — but it
    // named, until 09/08/2026, EVERY non-409/non-404 failure, 5xx outages included.
    // The line below did not change: it is `pushOne` that now produces
    // `rejectedByServer` only for a real refusal, and a `serverUnavailable` therefore
    // falls on the right side with no new motive needed here.
    const exhausted: QuarantineReason =
        lastFailure === "rejectedByServer" ? "rejectedByServer" : "retryBudgetExhausted";
    const quarantine = reason ?? (attempts >= MAX_REPLAY_ATTEMPTS ? exhausted : null);
    if (quarantine) {
        _networkFailures.delete(entry.id);
        Log.warn(
            `[Offline.Push] ${entry.id} — QUARANTINE (${quarantine}) after ${attempts} attempt(s). ` +
                "The entry stays in the database: the contract forbids destroying it."
        );
        // `quarantineStatus` is written ONLY when it exists: a quarantine that does
        // not come from a server response (`layerNoLongerWritable`, mute network at
        // the cap) must not be assigned a fabricated status. An absent field says "no
        // response"; a `0` would say "the server answered 0", which is false and
        // indistinguishable.
        await outbox.updateState(entry.id, "quarantined", {
            attempts,
            quarantine,
            ...(httpStatus !== undefined ? { quarantineStatus: httpStatus } : {}),
        });
        return true;
    }
    // 🛑 THE DEFERRAL IS WRITTEN AT THE SAME POINT AS THE TALLY, and for the same
    // reason the tally lives here: a budget spread over several sites desynchronises
    // at the first new path. `attempts` says HOW MANY, `nextAttemptAt` says NOT BEFORE
    // WHEN — a counter without the second measured a number of operator gestures.
    const backoff = Math.min(
        RETRY_BACKOFF_BASE_MS * RETRY_BACKOFF_FACTOR ** (rung - 1),
        RETRY_BACKOFF_MAX_MS
    );
    await outbox.updateState(entry.id, "failed", {
        attempts,
        nextAttemptAt: Date.now() + backoff,
        // The entry is no longer on the wire: leaving its departure stamp would make a
        // later reclaim read a flight that ended.
        inFlightAt: null,
    });
    return false;
}

/**
 * Re-reads a created entity's server identity through the CLIENT identity.
 *
 * 🛑 **A 409 SAYS "I ALREADY HAVE IT" — IT DOES NOT SAY WHICH ROW.** The drain treated
 * that as a plain success, so the entry left the queue with `FeatureRecord.serverId`
 * still `null`: the entity was then locally reputed synchronised and server-side
 * unreachable, every later update filtering on `id=eq.null`. The capture was not lost —
 * worse, it was silently orphaned, and only a full re-pull of the layer could repair it.
 *
 * ⚠️ **The re-read goes through `local_id`, the only key both sides share at that
 * point** — and it is the same key the UNIQUE constraint refused, so it names exactly
 * the row that caused the 409.
 *
 * @param record - The local record whose identity is missing.
 * @param target - The layer's write target.
 * @returns The `serverId` when found; `missing` when the server has no such row;
 *   `unavailable` when the re-read itself could not conclude.
 */
async function reconcileByClientId(
    record: FeatureRecord,
    target: WriteTarget
): Promise<{ serverId?: string; missing?: boolean; unavailable?: boolean }> {
    const url = filteredUrl(target.endpoint, [
        [CLIENT_ID_PROPERTY, `eq.${String(record.localId)}`],
        ["select", "id"],
    ]);
    let response: Response;
    try {
        const init: MarkedRequestInit = {
            headers: { Accept: "application/json" },
            ...authMark(target),
        };
        response = await fetchBounded(url, init);
    } catch (error) {
        Log.warn(
            `[Offline.Push] no answer to the identity read-back for ${record.localId}:`,
            String(error)
        );
        return { unavailable: true };
    }
    if (!response.ok) {
        Log.warn(
            `[Offline.Push] identity read-back refused (${response.status}) for ${record.localId}.`
        );
        return { unavailable: true };
    }
    const payload = (await response.json().catch(() => null)) as
        { id?: unknown } | Array<{ id?: unknown }> | null;
    const row = Array.isArray(payload) ? payload[0] : payload;
    if (row?.id != null) return { serverId: String(row.id) };
    // A JSON array proves the server answered in representation: empty means it holds
    // NO row for this client identity, so the 409 came from another UNIQUE constraint.
    if (Array.isArray(payload)) return { missing: true };
    // Anything else — a body we cannot read — proves nothing.
    return { unavailable: true };
}

/**
 * Resolves a layer's write target.
 *
 * ⚠️ **Per LAYER, and never per plugin** (contract point 7). Two mechanisms disputed
 * this role without ever meeting: a per-layer block, read in four places but set by
 * **zero layers out of 48** at first, and a plugin-level base URL that ignores the
 * layer entirely. On a backend where each layer is a distinct collection, only the
 * first form can be right.
 *
 * @param layerId - Targeted layer.
 * @returns The target, or `null` when the layer declares no usable one — no enabled `write`
 *   block, no `endpoint`, or an endpoint `judgeWriteAddress` refuses (said in the log).
 */
function resolveWriteTarget(layerId: string): WriteTarget | null {
    const config = coreProfileLayerConfig(layerId);
    if (!config) return null;
    const write = config.write as
        | {
              enabled?: boolean;
              endpoint?: string;
              dialect?: string;
              geometryProperty?: string;
              properties?: string[];
              auth?: string;
          }
        | undefined;
    if (write?.enabled !== true || !write.endpoint) return null;
    // 🛑 JUDGED BEFORE ANYTHING IS BUILT ON IT. An endpoint carrying a `#` or a `?` would take
    // the row filter of a DELETE or a PATCH into its fragment or behind its own parameters,
    // and the request would reach the whole collection. Refused by name: the layer is not
    // writable, nothing is sent. ⚠️ The address itself is not logged — its query may hold a key.
    const address = judgeWriteAddress(write.endpoint);
    if (!address.ok) {
        Log.warn(
            `[Offline.Push] layer "${layerId}" — its \`write.endpoint\` is refused (${address.reason}): ` +
                "an endpoint is an http(s) address without query nor fragment, on an origin the host " +
                "lets the page write to. Nothing is sent."
        );
        return null;
    }
    return {
        endpoint: address.href,
        // Only the two values the contract knows: anything else is not relayed, so an
        // interceptor never has to judge a word nobody defined.
        auth: write.auth === "bearer" || write.auth === "none" ? write.auth : null,
        dialect: write.dialect === "rest" ? "rest" : "collection",
        geometryProperty: write.geometryProperty ?? "geom",
        properties: Array.isArray(write.properties) ? write.properties : null,
        // The same column the pull reads its `VersionMarker` from: both halves of the
        // cycle must name the SAME thing, or the conflict compares beside the point.
        versionProperty:
            (config.offline as { source?: { versionProperty?: string } } | undefined)?.source
                ?.versionProperty ?? "updated_at",
    };
}

/**
 * Builds the body sent to the server for the `collection` dialect — a FLAT object.
 *
 * The `properties` whitelist is a whitelist: what is not on it never leaves. Two keys
 * are added because they belong to the protocol and not the form: the geometry, and
 * the client identity that makes replay idempotent.
 *
 * @param record - The local record to send.
 * @param target - The resolved target.
 * @returns The body ready to serialise.
 */
function buildCollectionBody(record: FeatureRecord, target: WriteTarget): Record<string, unknown> {
    const feature = (record.feature ?? {}) as { geometry?: unknown; properties?: unknown };
    const properties = (
        feature.properties && typeof feature.properties === "object" ? feature.properties : {}
    ) as Record<string, unknown>;

    // ⚠️ EVERY key written here comes from data: the layer's whitelist, or the
    // entity's properties when the layer declares none. A `__proto__` or `constructor`
    // name would pollute the serialised body's prototype — the repo's canonical guard
    // is what makes the case unreachable rather than improbable.
    const body: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    const allowed = target.properties ?? Object.keys(properties);
    for (const name of allowed) {
        if (isUnsafeKey(name)) continue;
        const value = properties[name];
        if (value !== undefined) body[name] = value;
    }
    if (!isUnsafeKey(target.geometryProperty)) body[target.geometryProperty] = feature.geometry;
    body[CLIENT_ID_PROPERTY] = record.localId;
    return body;
}

/**
 * HTTP request matching an operation.
 *
 * 🛑 **The `collection` dialect only, and refusing the other is EXPLICIT.** The
 * contract declares two dialects because the plugins' code implements two; core-side,
 * no layer in the repo declares `rest` — `sites_rosario`, the only one carrying a
 * `write` block, is `collection`. Building a flat body here and sending it to a REST
 * endpoint "just in case" would send the wrong shape **silently**, which is the defect
 * class being closed. The drain therefore refuses `rest` by name, and this line is
 * what will tell the next reader a dialect remains to be written.
 */
function buildRequest(
    entry: OutboxEntry,
    record: FeatureRecord,
    target: WriteTarget,
    conditional = true
): { url: string; init: MarkedRequestInit } {
    const filters: Array<readonly [string, string]> = [["id", `eq.${String(record.serverId)}`]];
    // 🛑 THE BASE MARKER BECOMES A FILTER, AND THAT IS WHAT MAKES THE CONFLICT
    // DETECTABLE. Measured against real PostgREST: a `PATCH` filtered on a STALE
    // `updated_at` yields **200 with an EMPTY array** — zero rows touched, so someone
    // else wrote in between. With a fresh marker, 1 row. That was the only missing
    // piece: the contract says the gain is not the outcome but that the conflict
    // becomes OBSERVABLE.
    //
    // ⚠️ The encoding done by `filteredUrl` is not decorative: the `+` of an ISO timestamp's
    // timezone must be encoded, otherwise PostgREST reads it as a space and yields
    // `400 invalid input syntax for type timestamp`. Also measured.
    if (conditional && entry.baseVersion) {
        filters.push([target.versionProperty, `eq.${entry.baseVersion.value}`]);
    }
    // 🛑 Built through the URL's own query, never glued as text: see `write-address.ts`.
    const guarded = filteredUrl(target.endpoint, filters);
    const headers: Record<string, string> = {
        "Content-Type": "application/json",
        // The server returns the created row: that is where the `serverId` comes
        // from, and asking explicitly avoids a second round-trip to learn it.
        Prefer: "return=representation",
    };

    // What the layer declared of its authentication goes with every request of the write.
    const mark = authMark(target);

    if (entry.kind === "delete") {
        return { url: guarded, init: { method: "DELETE", headers, ...mark } };
    }
    const body = JSON.stringify(buildCollectionBody(record, target));
    if (entry.kind === "create") {
        return { url: target.endpoint, init: { method: "POST", headers, body, ...mark } };
    }
    return { url: guarded, init: { method: "PATCH", headers, body, ...mark } };
}

/**
 * Whether a layer that declares `write.auth: "bearer"` has no session to write with.
 *
 * Asked of the session reader (`GeoLeaf.Sync.registerSessionReader`) — the one holding the
 * token tells, the core never reads it. `true` ONLY on a reader that answers `absent`:
 *
 * - no reader registered, or one that cannot say or fails — nobody can vouch that there is
 *   no session, and holding captures on a guess would strand them on a page whose host
 *   authenticates by its own means;
 * - `expired` — whether the token can still be renewed is the server's call, made on the
 *   way by whoever holds it.
 *
 * @returns `true` when the capture must stay queued.
 */
async function sessionAbsent(): Promise<boolean> {
    const reader = SessionReaderContract._get();
    if (!reader) return false;
    try {
        return (await reader())?.state === "absent";
    } catch {
        return false;
    }
}

/**
 * Settles a 409 — "I already have it" — into an outcome that knows WHICH row.
 *
 * ⚠️ **The identity is only MISSING on a create**, and only when no previous attempt
 * reconciled it: an update or a delete names a row the record already identifies. On
 * those two, a 409 keeps its historical reading — narrower than the truth, since a
 * UNIQUE violation on a business column means nothing was written either. That case has
 * no measurement against a real backend, so it is named here rather than guessed at.
 *
 * @param entry - The queue entry.
 * @param record - The entity it names.
 * @param target - The layer's write target.
 * @returns Present with its identity, refused, or undecided — never a bare success.
 */
async function settleAlreadyPresent(
    entry: OutboxEntry,
    record: FeatureRecord,
    target: WriteTarget
): Promise<PushOutcome> {
    if (entry.kind !== "create" || record.serverId != null) {
        return { ok: true, alreadyPresent: true };
    }
    const found = await reconcileByClientId(record, target);
    if (found.serverId) return { ok: true, alreadyPresent: true, serverId: found.serverId };
    if (found.missing) {
        // The server holds no row under our client identity: the 409 came from another
        // constraint, so it accepted NOTHING. Declaring a success here would empty the
        // queue on a write that never happened.
        Log.warn(
            `[Offline.Push] ${entry.id} — 409 without a matching row: ANOTHER constraint refused.`
        );
        return { ok: false, failure: "rejectedByServer", httpStatus: 409 };
    }
    // The re-read could not conclude. We do not know, so we do not decide: the entry
    // stays replayable rather than being declared pushed or refused.
    return { ok: false, failure: "serverUnavailable" };
}

/**
 * Settles a creation the server acknowledged WITHOUT returning its row — a 2xx with `[]`.
 *
 * 🛑 **A SUCCESS WITH NO IDENTITY ORPHANS THE ENTITY.** That answer used to leave the queue
 * as a plain success: the record went `synced` with `serverId: null`, every later edit of it
 * filtered on an identity it did not have, and the pull's sweep did not see it. The server
 * did not send back the representation it was asked for; whether it WROTE the row cannot be
 * read from that answer.
 *
 * So it is asked, through the client identity, exactly as after a 409: a row found is a
 * success WITH its identity; no row means the server wrote nothing — a refusal; a re-read
 * that cannot conclude decides nothing, and the entry stays replayable.
 *
 * @param entry - The creation the server acknowledged.
 * @param record - The entity it names.
 * @param target - The layer's write target.
 * @param httpStatus - The status of that acknowledgement; it travels with a refusal.
 * @returns Created with its identity, refused, or undecided — never a bare success.
 */
async function settleCreatedWithoutRow(
    entry: OutboxEntry,
    record: FeatureRecord,
    target: WriteTarget,
    httpStatus: number
): Promise<PushOutcome> {
    const found = await reconcileByClientId(record, target);
    if (found.serverId) return { ok: true, serverId: found.serverId };
    if (found.missing) {
        Log.warn(
            `[Offline.Push] ${entry.id} — creation acknowledged (${httpStatus}) without its row, and the server holds none: nothing was written.`
        );
        return { ok: false, failure: "rejectedByServer", httpStatus };
    }
    return { ok: false, failure: "serverUnavailable" };
}

/**
 * Reads what the server returned for a write it accepted.
 *
 * ⚠️ **Only a JSON ARRAY proves the server answered in representation.** An EMPTY one, on a
 * creation that has no identity yet, is the case {@link settleCreatedWithoutRow} settles. A
 * body that cannot be read — a 204, an empty body — proves nothing and keeps its reading: a
 * success with no identity, the limit the server contract writes down.
 *
 * @param entry - The entry the server accepted.
 * @param record - The entity it names.
 * @param target - The layer's write target.
 * @param payload - The parsed body, `null` when there was none to parse.
 * @param httpStatus - The status of the answer.
 * @returns The outcome, with the server identity and the marker when the row carries them.
 */
async function settleAccepted(
    entry: OutboxEntry,
    record: FeatureRecord,
    target: WriteTarget,
    payload: Record<string, unknown> | Array<Record<string, unknown>> | null,
    httpStatus: number
): Promise<PushOutcome> {
    const acknowledgedEmpty = Array.isArray(payload) && payload.length === 0;
    if (acknowledgedEmpty && entry.kind === "create" && record.serverId == null) {
        return settleCreatedWithoutRow(entry, record, target, httpStatus);
    }
    const row = Array.isArray(payload) ? payload[0] : payload;
    const serverId = row?.id;
    return {
        ok: true,
        version: markerOf(row, target.versionProperty),
        ...(serverId != null ? { serverId: String(serverId) } : {}),
    };
}

/**
 * Settles a detected conflict — `lastWriteWins`, DECLARED rather than suffered.
 *
 * The outcome is the same as before the detection existed: what the device holds wins. What
 * changed is that the conflict is DETECTED and LOGGED before being settled — until then it
 * was indistinguishable from a normal write, and "the strategy" boiled down to an
 * `X-Force-Update` header that NO server in the repo reads.
 *
 * The motive is the field, and it is in the contract: an operator is the authority on what
 * they just observed, and a dialog raised off-network, alone on site, gets clicked at random.
 * A deletion follows the same rule — the operator saw the asset was gone.
 *
 * @param entry - The queue entry whose send met a conflict.
 * @param record - The entity it names.
 * @param target - The layer's write target.
 * @returns The outcome of the unfiltered re-send.
 */
async function settleByLastWrite(
    entry: OutboxEntry,
    record: FeatureRecord,
    target: WriteTarget
): Promise<PushOutcome> {
    const settles =
        entry.kind === "delete" ? "the deletion wins." : "the local version overwrites.";
    Log.warn(
        `[Offline.Push] ${entry.id} — CONFLICT: "${entry.layerId}"/${entry.localId} changed on the server since the capture. Policy lastWriteWins: ${settles}`
    );
    // 🛑 READ BEFORE CRUSHING, and the read NEVER decides whether the write happens. A server
    // granting `UPDATE` without `SELECT` is an ordinary permission split: making the overwrite
    // conditional on this read would spend every conflict's budget and then quarantine it —
    // i.e. repeal the arbitrated policy without a single gate noticing. What the read cannot
    // establish is RECORDED as unestablished (`readOutcome`), never invented.
    const snapshot = await readServerVersion(record, target);
    const result = await pushOne(entry, record, target, false);
    // ⚠️ AFTER the overwrite, and only when it landed. A conflict archived for a write that
    // never happened would be an observation about nothing — and the entry is still queued at
    // that point, so it comes back and is settled again.
    if (result.ok) await recordConflict(entry, record, snapshot);
    return result;
}

/**
 * Pushes one entry, and returns the server identity when the server provides one.
 *
 * @param entry - The queue entry.
 * @param record - The entity it names.
 * @param target - The layer's write target.
 * @param conditional - Filter on the base marker, which makes the conflict detectable.
 *   Set to `false` for the SECOND send, the one that settles by `lastWriteWins`: the
 *   conflict was already observed and logged, re-filtering would fail it a second
 *   time.
 * @returns The outcome, the `serverId` to reconcile, and whether a conflict was detected.
 */
async function pushOne(
    entry: OutboxEntry,
    record: FeatureRecord,
    target: WriteTarget,
    conditional = true
): Promise<PushOutcome> {
    const { url, init } = buildRequest(entry, record, target, conditional);
    let response: Response;
    try {
        response = await fetchBounded(url, init);
    } catch (error) {
        Log.warn(`[Offline.Push] ${entry.id} — no answer from the network:`, String(error));
        return { ok: false, failure: "networkError" };
    }

    // 🛑 409 = "I already have it". The UNIQUE constraint on the client identity is
    // what makes replay safe; treating it as failure would loop the queue on a
    // success.
    if (response.status === 409) return settleAlreadyPresent(entry, record, target);

    if (!response.ok) {
        // 404 on an entity the server should know: it was deleted over there while it
        // was being edited here. Replay will not resurrect it.
        if (response.status === 404 && entry.kind !== "create") {
            Log.warn(
                `[Offline.Push] ${entry.id} — the entity no longer exists on the server (404).`
            );
            return { ok: false, failure: "deletedOnServer", httpStatus: response.status };
        }
        // 🛑 THE STATUS CLASS DECIDES THE CAPTURE'S FATE. These three branches used
        // to be one line returning `rejectedByServer` — hence a non-replayable entry —
        // for a 503 as for a 403. The detailed reasoning sits on
        // `TRANSIENT_SERVER_STATUSES` and on the members of {@link PushFailure}.
        if (response.status === NOT_IMPLEMENTED_STATUS) {
            Log.warn(
                `[Offline.Push] ${entry.id} — the server does not know this verb (501); quarantined at once.`
            );
            return { ok: false, failure: "notImplementedByServer", httpStatus: response.status };
        }
        // 🛑 BEFORE the default branch: a 401 is not "a 4xx like any other". See
        // {@link PushFailure.authRequired} — and note that in the connector's token mode
        // this is the server's own 401, handed back by the interceptor whenever its single
        // renewal attempt did not replay the request (refused, unavailable, no session).
        if (response.status === UNAUTHORIZED_STATUS) {
            Log.warn(
                `[Offline.Push] ${entry.id} — session expired or refused (${response.status}); the drain stops here.`
            );
            return { ok: false, failure: "authRequired", httpStatus: response.status };
        }
        if (TRANSIENT_SERVER_STATUSES.has(response.status)) {
            Log.warn(
                `[Offline.Push] ${entry.id} — server unavailable (${response.status}); the entry can still be replayed.`
            );
            return { ok: false, failure: "serverUnavailable", httpStatus: response.status };
        }
        Log.warn(`[Offline.Push] ${entry.id} — refused (${response.status}).`);
        return { ok: false, failure: "rejectedByServer", httpStatus: response.status };
    }

    const payload = (await response.json().catch(() => null)) as
        Record<string, unknown> | Array<Record<string, unknown>> | null;
    // 🛑 ZERO ROWS TOUCHED ON AN UPDATE OR A DELETE — and what it MEANS depends on the filter.
    //
    // Measured: PostgREST yields `200 []`, the only form in which this server says
    // "nothing matched". A JSON **array** is what proves it answered in representation;
    // a `null` body (a 204, an absent representation) proves nothing and must not be
    // read as zero — that distinction is what keeps an entity created offline, which
    // has no marker, from inventing a conflict at every update.
    //
    // 🛑 **THE SECOND SEND WAS NEVER CHECKED, AND THAT IS THE HOLE THIS CLOSES.** The
    // guard used to require `conditional`, so the unfiltered re-send that settles a
    // conflict by `lastWriteWins` fell through to the success path: an empty array
    // emptied the queue while the server had written nothing. Unfiltered, the request
    // matches on `id=eq.<serverId>` alone — zero rows then says the row is GONE, not
    // stale. That is the same fact a 404 carries, said in this server's own words, so
    // it takes the same motive.
    //
    // 🛑 **AND THE DELETE WAS NOT READ AT ALL.** The test named `update` alone, so a
    // filtered `DELETE` answered `200 []` — the row changed since the capture — came out a
    // plain success: the entry left the queue, the record left the store, and the row stayed
    // on the server until the next pull brought it back. A deletion is a decision; losing it
    // in silence is the one thing this cycle must not do.
    if (entry.kind !== "create" && Array.isArray(payload) && payload.length === 0) {
        if (conditional && entry.baseVersion) return { ok: false, conflicted: true };
        if (entry.kind === "update") {
            Log.warn(
                `[Offline.Push] ${entry.id} — no row touched WITHOUT a filter: the entity no longer exists on the server.`
            );
            return { ok: false, failure: "deletedOnServer", httpStatus: response.status };
        }
        // An unfiltered DELETE that matched nothing has nothing left to delete: the row is
        // already gone, which is exactly what the entry asked for.
        Log.debug(`[Offline.Push] ${entry.id} — the row to delete is already gone.`);
        return { ok: true, version: null };
    }

    return settleAccepted(entry, record, target, payload, response.status);
}

/**
 * The record to write back once the server accepted an entry.
 *
 * 🛑 **RE-READ, NEVER THE COPY THE SEND STARTED FROM.** The drain read the record before the
 * request and wrote that copy back after it. An edit made while the request was on the wire
 * — the operator correcting what they had just saved — was overwritten, marked `synced`, and
 * its own queued entry then sent the OLD state: the correction was lost on the server too.
 *
 * ⚠️ **What changed meanwhile stays owed.** A record edited during the send keeps `pending`;
 * its own entry carries the edit.
 *
 * @param features - The entity store.
 * @param entry - The entry the server accepted.
 * @param sent - The record the request was built from.
 * @param result - What the server answered.
 * @returns The record to store, and whether it was edited during the send.
 */
async function settledRecord(
    features: FeaturesModule,
    entry: OutboxEntry,
    sent: FeatureRecord,
    result: PushOutcome
): Promise<{ record: FeatureRecord; editedMeanwhile: boolean }> {
    const latest = (await features.get(entry.layerId, entry.localId)) ?? sent;
    const editedMeanwhile = latest.updatedAt !== sent.updatedAt;
    return {
        editedMeanwhile,
        record: {
            ...latest,
            serverId: result.serverId ?? latest.serverId,
            syncState: editedMeanwhile ? "pending" : "synced",
            version: result.version === undefined ? latest.version : result.version,
        },
    };
}

/** States an entry stacked behind a send can be in when that send returns. */
const FOLLOWS: ReadonlySet<string> = new Set(["pending", "failed"]);

/**
 * Moves the entries stacked behind an accepted one onto the marker it returned.
 *
 * 🛑 **AN EDIT STACKED DURING A SEND IS BASED ON THAT SEND.** The operator edited what the
 * device showed, their own write included; the entry still carried the marker from before
 * it. Sent as is, it matched nothing on the server and took the device's own write for a
 * conflict. Only entries that shared the accepted one's base move: an entry based on
 * anything else is not this write's follower.
 *
 * @param outbox - The queue module.
 * @param accepted - The entry the server just accepted.
 * @param version - The marker it returned.
 */
async function rebaseFollowers(
    outbox: OutboxModule,
    accepted: OutboxEntry,
    version: VersionMarker | null
): Promise<void> {
    for (const entry of await outbox.list()) {
        if (entry.id === accepted.id || !FOLLOWS.has(entry.state)) continue;
        if (entry.layerId !== accepted.layerId || entry.localId !== accepted.localId) continue;
        if ((entry.baseVersion?.value ?? null) !== (accepted.baseVersion?.value ?? null)) continue;
        await outbox.updateState(entry.id, entry.state, { baseVersion: version });
    }
}

/**
 * Resolves what one entry needs to be sent — or why it cannot be.
 *
 * ⚠️ **Four refusals, and they do not weigh the same.** A layer that lost its write target
 * will not find it back by replaying, and neither will a dialect the core does not speak —
 * both are set aside at once, under their own motive; a record gone from the store names an
 * entry with nothing left to send; a modification whose entity knows no server row yet has
 * nothing to address, and waits.
 *
 * @param entry - The queue entry.
 * @param features - The entity store.
 * @returns The target and record to send, or the immediate quarantine motive when there
 *   is one — `undefined` meaning "fail, but spend the budget like any other failure".
 */
async function prepareSend(
    entry: OutboxEntry,
    features: FeaturesModule
): Promise<
    | { ok: true; target: WriteTarget; record: FeatureRecord }
    | { ok: false; immediate?: QuarantineReason }
> {
    const target = resolveWriteTarget(entry.layerId);
    if (!target) {
        Log.warn(`[Offline.Push] ${entry.id} — no write target for "${entry.layerId}".`);
        // IMMEDIATE quarantine: a layer that lost its write target will not find it back
        // by replaying. That is exactly what `layerNoLongerWritable` names, and this is
        // its FIRST producer.
        return { ok: false, immediate: "layerNoLongerWritable" };
    }
    // NAMED refusal rather than a flat body sent to a REST endpoint: see `buildRequest`.
    //
    // 🛑 IMMEDIATE, AND UNDER ITS OWN MOTIVE. The refusal used to return an ordinary
    // failure: the entry spent its budget against a hole in the CORE that no replay fills,
    // then landed on `retryBudgetExhausted` — "the server never answered", while no request
    // had been made. `dialectNotSupported` says what happened, and its cause lifts the day
    // the layer declares another dialect, which `quarantine-api.ts` verifies.
    if (target.dialect === "rest") {
        Log.warn(
            `[Offline.Push] ${entry.id} — layer "${entry.layerId}" declares the "rest" dialect, which the core does not write; the entry is set aside.`
        );
        return { ok: false, immediate: "dialectNotSupported" };
    }
    const record = await features.get(entry.layerId, entry.localId);
    if (!record) {
        Log.warn(`[Offline.Push] ${entry.id} — the entity it names is gone from the store.`);
        return { ok: false };
    }
    // 🛑 NO ROW, NO REQUEST. A modification or a deletion addresses a row by its server
    // identity; without one the request went out as `?id=eq.null`, which a server reads as
    // a malformed filter or as "nothing matched". The ordinary case waits one pass — an
    // edit stacked while its entity's `create` was on the wire — and the entry spends its
    // budget like any failure the next pass may lift.
    if (entry.kind !== "create" && record.serverId == null) {
        Log.warn(
            `[Offline.Push] ${entry.id} — the entity knows no server row yet; nothing is sent.`
        );
        return { ok: false };
    }
    return { ok: true, target, record };
}

/**
 * The failures that quarantine AT ONCE, instead of spending the replay budget.
 *
 * ⚠️ **Three members, three times the same argument**: replaying changes nothing they
 * describe, so spending the budget on them only wastes it. An entity the server
 * deleted will not come back; a verb it does not implement will not appear; a dead
 * session will not revive on its own. What differs is downstream — two of them are
 * replayable once the cause lifts, `deletedOnServer` never is.
 *
 * @param failure - What the send concluded, when it concluded anything.
 * @returns The motive to set aside with, or `undefined` to spend the budget normally.
 */
function immediateReason(failure?: PushFailure): QuarantineReason | undefined {
    return failure === "deletedOnServer" ||
        failure === "notImplementedByServer" ||
        failure === "authRequired"
        ? failure
        : undefined;
}

/**
 * Brings back the entries a dead session left on the wire.
 *
 * 🛑 **`inFlight` WAS A ONE-WAY STATE.** It is written before the call and cleared by
 * the outcome; between the two, a tab killed by the system — the ordinary case on a
 * phone that sleeps mid-sync — left the entry in a state `REPLAYABLE` does not hold and
 * no gesture exits. The capture itself was never lost (`features` keeps it), which is
 * the worst part: the operator saw a due count that would not go down, on a queue whose
 * "Retry" button did nothing for that entry.
 *
 * ⚠️ **The age is what decides, never the state alone.** Two tabs share this database
 * and not their network: reclaiming a young `inFlight` would re-send what another tab
 * has on the wire. See {@link IN_FLIGHT_GRACE_MS} for the threshold and its origin.
 *
 * ⚠️ **The budget is NOT consumed here, and no deferral is written.** The entry did not
 * fail — nobody knows what the server answered, and an interrupted session is not the
 * operator's doing. Charging it an attempt would set aside a capture for a crash. The
 * risk it comes back on — a push the server actually applied — is the one the client
 * identity covers: a replayed `create` yields a 409, which now re-reads the identity
 * instead of dropping it.
 *
 * @param outbox - The queue module.
 * @param entries - The queue as read, in insertion order.
 * @param now - The drain's clock, so every entry is judged against the same instant.
 * @returns The ids brought back, to be replayed by this very drain.
 */
async function reclaimStaleInFlight(
    outbox: OutboxModule,
    entries: readonly OutboxEntry[],
    now: number
): Promise<Set<string>> {
    const reclaimed = new Set<string>();
    for (const entry of entries) {
        if (entry.state !== "inFlight") continue;
        // An entry stamped by no writer predates this field, hence a previous session:
        // reading its absence as "just departed" would keep stuck exactly the entries
        // this reclaim exists to free.
        const startedAt = entry.inFlightAt ?? 0;
        if (startedAt && now - startedAt < IN_FLIGHT_GRACE_MS) continue;
        Log.warn(
            `[Offline.Push] ${entry.id} — left "in flight" by an interrupted session; put back for replay.`
        );
        // `failed` and not `pending`: the send did not conclude, and saying "never
        // attempted" would be false. Both are replayable — the difference is what the
        // operator reads.
        await outbox.updateState(entry.id, "failed", { inFlightAt: null });
        reclaimed.add(entry.id);
    }
    return reclaimed;
}

/**
 * Runs the registered pre-drain steps, in registration order.
 *
 * 🛑 **INSIDE THE DRAIN, NOT IN WHATEVER TRIGGERS IT — AND THE MOTIVE IS A COALESCENCE.**
 * The step that exists today uploads the editor's locally-held photos, and the reconciling
 * `update` it writes is absorbed into the still-pending `create`: the server therefore
 * never sees an image token it cannot resolve. That only works if the step runs **before
 * this pass reads the queue**. Put it in a trigger instead and every other caller — the
 * console, the E2E suite, `offline-ui`'s replay button — would push the token as it stands.
 *
 * ⚠️ **A failing step never stops the drain.** A photo that cannot be uploaded is a photo
 * still waiting, not a reason to hold every other capture hostage. Enforced here rather
 * than trusted to the step: a plugin cannot be relied on to swallow its own errors.
 *
 * ⚠️ **No timeout, deliberately.** Capping a step would let the `create` leave carrying an
 * unresolved token — the very defect the step exists to prevent. A hanging step stalls the
 * drain, which is the behaviour that already applied when this ran in the plugin.
 */
async function _runBeforeDrainSteps(): Promise<void> {
    for (const step of DrainHooksContract._list()) {
        try {
            await step();
        } catch (e) {
            Log.warn("[Offline.Push] pre-drain step failed; draining anyway:", e);
        }
    }
}

/**
 * Records the instant the server last accepted something.
 *
 * 🛑 **WRITTEN HERE BECAUSE THE DRAIN IS THE ONLY PLACE THAT KNOWS IT**, and PERSISTED
 * because the question it answers — "when did this device last succeed?" — is asked by a
 * technician before leaving coverage, hence typically after a reload. An in-memory value
 * would answer "never" to every question that matters.
 *
 * ⚠️ Its failure never loses the pass that earned it: a stamp is a comfort, the tally is
 * the fact.
 *
 * @param db - The open store, or `null`.
 */
async function _stampLastSync(db: typeof StorageContract.DB): Promise<void> {
    const prefs = db?._ensureModule?.("Preferences");
    try {
        await prefs?.setPreference?.(LAST_SYNC_PREFERENCE, Date.now());
    } catch (e) {
        Log.warn("[Offline.Push] last synchronisation time not written:", e);
    }
}

/**
 * Announces the end of a drain on `document`.
 *
 * 🛑 **THE CORE HAD NO CHANNEL OF ITS OWN — WHICH IS WHY THE PENDING BADGE HUNG ON A
 * PLUGIN EVENT.** `geoleaf:editor:feature-sync-flushed` is emitted by the editor's
 * replay module, so everything watching the queue depth was in fact watching a plugin,
 * and would stop being told the moment the drain stopped going through it. An event
 * owned by the drain is what lets the pending badge, the sync banner and any host UI
 * follow the queue without knowing which plugin filled it.
 *
 * ⚠️ **It carries the TALLY, not the remaining depth.** The drain knows exactly what it
 * attempted; what is still owed afterwards is a count, and deriving it here as
 * `replayable - pushed` would ignore whatever quarantined mid-pass — a number that
 * looks right and is wrong, which is the one thing this file refuses to emit. A
 * listener that needs the depth reads it.
 *
 * ⚠️ Guarded on the EXISTENCE of `document`, the very guard `cache/storage.ts` uses:
 * this engine also runs where there is none (worker, prerender, the Service Worker
 * context sharing these modules), and an unguarded emitter takes the whole drain down
 * with it. Pinned by `__tests__/capabilities/offline/dom-event-guards.test.ts`.
 *
 * @param report - The tally the pass just produced.
 */
function _announceDrained(report: PushReport): void {
    if (typeof document === "undefined") return;
    document.dispatchEvent(
        new CustomEvent("geoleaf:offline:outbox-drained", {
            detail: {
                attempted: report.attempted,
                pushed: report.pushed,
                failed: report.failed,
                deferred: report.deferred,
                conflicts: report.conflicts,
                haltedBy: report.haltedBy,
                heldForSession: report.heldForSession,
                heldForOwner: report.heldForOwner,
            },
        })
    );
}

/**
 * The drain in flight, or `null` when none runs.
 *
 * 🛑 **THE LOCK LIVES HERE AND NOT IN THE CALLER, BECAUSE THIS IS WHERE EVERYONE
 * ARRIVES.** The editor plugin kept a `_flushing` module flag on its own side and said
 * so itself: it "only guards what goes through here". Three paths do not go through
 * there — the console, the E2E suite and `offline-ui`'s replay button — and all three
 * reach `Storage.pushOutbox()` directly. A lock in front of one door guards one door.
 *
 * ⚠️ **What it protects is the REPLAY BUDGET AND THE TALLY, not integrity.** Two
 * concurrent drains both read the queue before either writes `inFlight`, so two
 * requests leave — and the second earns a 409 on `local_id`, which
 * `settleAlreadyPresent` resolves: no duplicate row is created. What is lost without
 * the lock is `attempts` spent twice (a capture quarantined in half the drains it was
 * owed), `nextAttemptAt` written twice, a tally describing neither pass, and the
 * pre-drain steps run twice. Nobody should relax this on the grounds that `local_id`
 * makes duplicates impossible: that is true, and beside the point.
 */
let _draining: Promise<PushReport> | null = null;

/**
 * Name of the Web Lock that serialises drains across the tabs of one origin.
 *
 * ⚠️ No `geoleaf:` prefix: that prefix names an event in this codebase, and the event map
 * reads every such literal as one.
 */
const DRAIN_LOCK = "geoleaf-outbox-drain";

/**
 * Runs one drain under the cross-tab lock, when the browser provides one.
 *
 * 🛑 **`_draining` guards ONE JavaScript context.** Two tabs share the database, not that
 * variable: both read the queue before either writes `inFlight`, so the same capture left
 * twice — resolved by the 409 on `local_id`, but spending its replay budget twice. The Web
 * Lock makes the second tab WAIT for the first, then read a queue the first has settled;
 * waiting rather than `ifAvailable`, so that no pass is lost.
 *
 * ⚠️ Without `navigator.locks` (Node, older engines) the drain runs as before: the age of
 * `inFlightAt` remains the only guard between contexts.
 *
 * @param run - The drain.
 * @returns What the drain returned.
 */
async function _underDrainLock(run: () => Promise<PushReport>): Promise<PushReport> {
    const locks = (globalThis as { navigator?: { locks?: LockManager } }).navigator?.locks;
    if (typeof locks?.request !== "function") return run();
    return await locks.request(DRAIN_LOCK, run);
}

/** Whether the entries of another profile were already reported in this page. */
let _otherProfilesReported = false;

/**
 * Says ONCE per page that entries of another profile are waiting.
 *
 * `warn` and once: the operator who switched profile with writes still queued must be able
 * to learn why they do not leave, and the periodic tick would otherwise repeat it.
 *
 * @param count - Entries of another profile walked past by this pass.
 */
function _reportOtherProfiles(count: number): void {
    if (count === 0 || _otherProfilesReported) return;
    _otherProfilesReported = true;
    Log.warn(
        `[Offline.Push] ${count} queued write(s) belong to another profile than ` +
            `"${coreActiveProfileId() ?? "none"}": they wait, and will leave ` +
            `when their profile is active again.`
    );
}

/**
 * Drains the `outbox`: pushes each pending operation and reconciles identities.
 *
 * Does not throw — each entry gets its outcome, and a failing entry stays in the queue
 * with its counter incremented. `failed` is **not terminal** (contract): that is the
 * guarantee a field capture comes back at the next drain rather than disappearing.
 *
 * @returns The drain's real tally.
 * @example
 * const report = await GeoLeaf?.Storage?.pushOutbox?.();
 * console.info(`${report?.pushed} poussées, ${report?.failed} à retenter`);
 */
export async function pushOutbox(): Promise<PushReport> {
    // A concurrent caller gets the RUNNING promise, never a sentinel. The return type is
    // `PushReport`, it is published through `Storage.pushOutbox()`, and its consumers —
    // `offline-ui`'s replay button among them — read the tally with no null check.
    // Widening the type to say "refused, a drain is already running" would force every
    // consumer to learn a case none of them has asked to tell apart.
    if (_draining) return _draining;
    _draining = _underDrainLock(_drainOnce);
    try {
        return await _draining;
    } finally {
        _draining = null;
    }
}

/**
 * Whether an entry ready to leave must stay queued for want of a session — its layer
 * declares `write.auth: "bearer"` and the session reader says none is open.
 *
 * 🛑 **The absence is observed ONCE per pass, then held for the rest of it.** A session that
 * opens between two entries must not let the second capture of an entity leave while the
 * first was walked past: from the first refusal on, every `bearer` capture of the pass
 * waits, and the next pass sends them all, in order.
 *
 * `info`, not `warn`, and once per pass: the periodic tick repeats it for as long as nobody
 * signs in, and a queue of forty would say it forty times.
 *
 * @param entry - The queue entry, for the log.
 * @param prepared - What `prepareSend` resolved for it.
 * @param pass - The pass's memory: `absent` once the reader has said so.
 * @returns `true` when nothing must be sent.
 */
async function heldForSession(
    entry: OutboxEntry,
    prepared: Awaited<ReturnType<typeof prepareSend>>,
    pass: { absent: boolean }
): Promise<boolean> {
    if (!prepared.ok || prepared.target.auth !== "bearer") return false;
    if (pass.absent) return true;
    if (!(await sessionAbsent())) return false;
    pass.absent = true;
    Log.info(
        `[Offline.Push] ${entry.id} — layer "${entry.layerId}" requires a session (write.auth: "bearer") and none is open; its captures stay queued, the pass goes on without them.`
    );
    return true;
}

/** What a pass remembers of who may send what. */
interface OwnerPass {
    /** The subject the reader named — `undefined` until asked, `null` when it names nobody. */
    subject: string | null | undefined;
    /** Entities one capture of which was held: their later captures wait behind it. */
    readonly entities: Set<string>;
    /** Whether the pass has already said it holds captures. */
    said: boolean;
}

/**
 * Whether an entry ready to leave must stay queued because another session made it — its
 * layer declares `write.auth: "bearer"`, it carries an owner, and the session reader names a
 * different subject.
 *
 * The subject is asked ONCE per pass, and only when a capture carries an owner: a queue of
 * captures nobody stamped costs the reader nothing. A reader that names nobody holds nothing.
 *
 * 🛑 **An entity's captures stay in order.** Once one is held, every later capture of the same
 * entity in the pass is held too, whoever made it: sending the second person's update ahead
 * of the first person's creation would address a row the server does not have yet.
 *
 * @param entry - The queue entry.
 * @param prepared - What `prepareSend` resolved for it.
 * @param pass - The pass's memory.
 * @returns `true` when nothing must be sent.
 */
async function heldForItsOwner(
    entry: OutboxEntry,
    prepared: Awaited<ReturnType<typeof prepareSend>>,
    pass: OwnerPass
): Promise<boolean> {
    if (!prepared.ok || prepared.target.auth !== "bearer") return false;
    const entity = `${entry.layerId}\u0000${entry.localId}`;
    if (pass.entities.has(entity)) return true;
    if (entry.owner === undefined) return false;
    if (pass.subject === undefined) pass.subject = await SessionReaderContract.subject();
    if (pass.subject === null || pass.subject === entry.owner) return false;
    pass.entities.add(entity);
    if (!pass.said) {
        pass.said = true;
        Log.info(
            `[Offline.Push] ${entry.id} — captured under another session; it stays queued until that session is open again.`
        );
    }
    return true;
}

/**
 * Why an entry ready to leave stays queued, if it does — for want of a session first, then
 * for the session that made it.
 *
 * @param entry - The queue entry.
 * @param prepared - What `prepareSend` resolved for it.
 * @param pass - The pass's memory of the session.
 * @param owners - The pass's memory of who may send what.
 * @returns `"session"`, `"owner"`, or `null` when it may leave.
 */
async function heldBack(
    entry: OutboxEntry,
    prepared: Awaited<ReturnType<typeof prepareSend>>,
    pass: { absent: boolean },
    owners: OwnerPass
): Promise<"session" | "owner" | null> {
    if (await heldForSession(entry, prepared, pass)) return "session";
    if (await heldForItsOwner(entry, prepared, owners)) return "owner";
    return null;
}

/** The part of the pass's log line that says what was held, empty when nothing was. */
function _heldClause(held: { session: number; owner: number }): string {
    return (
        (held.session > 0 ? `, ${held.session} held for want of a session` : "") +
        (held.owner > 0 ? `, ${held.owner} held for the session that made them` : "")
    );
}

/**
 * What an entry the server accepted leaves behind: the record settled, the followers
 * rebased, the queue entry gone.
 *
 * @param outbox - The queue.
 * @param features - The feature store.
 * @param entry - The accepted entry.
 * @param record - The entity it named, as it was sent.
 * @param result - The outcome of the send.
 */
async function storeAccepted(
    outbox: OutboxModule,
    features: FeaturesModule,
    entry: OutboxEntry,
    record: FeatureRecord,
    result: PushOutcome
): Promise<void> {
    if (entry.kind === "delete") {
        // The entity finished its cycle: the queue lets it go, and so does the store.
        await features.remove(entry.layerId, entry.localId);
    } else {
        const settled = await settledRecord(features, entry, record, result);
        await features.put(settled.record);
        if (settled.editedMeanwhile) {
            await rebaseFollowers(outbox, entry, settled.record.version);
        } else {
            // The entity owes nothing any more: the badge the boot's restore painted on it
            // goes. Edited meanwhile, it is still owed, and the badge stays with it.
            clearRestoredStatus(entry.layerId, record);
        }
    }
    await outbox.remove(entry.id);
    _networkFailures.delete(entry.id);
}

/**
 * One drain pass — the body {@link pushOutbox} serialises.
 *
 * Split out for the lock and for nothing else: keeping it inside the public function
 * would have put the guard and the work in the same scope, where a later `return` on
 * an early path can leave `_draining` set. The `finally` above owns the release.
 */
async function _drainOnce(): Promise<PushReport> {
    const nothing = {
        attempted: 0,
        haltedBy: null,
        heldForSession: 0,
        heldForOwner: 0,
        deferred: 0,
        pushed: 0,
        failed: 0,
        alreadyPresent: 0,
        conflicts: 0,
    };
    const db = StorageContract.DB;
    const outbox: OutboxModule | null | undefined = db?._ensureModule?.("Outbox");
    const features: FeaturesModule | null | undefined = db?._ensureModule?.("Features");
    if (!outbox?.list || !features?.put) return { ...nothing, refused: "engineUnavailable" };

    // Before the read, and that ordering is load-bearing — see `_runBeforeDrainSteps`.
    await _runBeforeDrainSteps();

    // 🛑 SINGLE READ, THEN FILTER — AND IT IS THE ORDER THAT DEMANDS IT.
    //
    // This block used to do `[...listByState("pending"), ...listByState("failed")]`.
    // That is **exactly the concatenation already fixed once** on the v3 queue: two
    // index reads, put end to end, hence every `pending` before every `failed`
    // whatever their capture rank.
    //
    // ⚠️ **Coalescing does NOT make the case impossible**, contrary to what one might
    // believe: `local-edit.ts` does absorb a new edit into an existing `failed` entry
    // (`COALESCIBLE = {pending, failed}`), but **not during the `inFlight` window**,
    // which is deliberately not mergeable. An edit made while a push is in flight
    // therefore stacks a second entry, and if the push fails the entity carries a
    // `failed` of rank N and a `pending` of rank N+1 — which the concatenation
    // inverted.
    //
    // `list()` returns "Every entry, in INSERTION order": the store is
    // `autoIncrement`, so `getAll()` comes out in key order, i.e. `seq` order. The
    // order is held **by construction** and not by a sort — `db/outbox.ts` says it in
    // its own words: "A sort would be a second ordering authority, i.e. the defect's
    // own shape."
    //
    // ✅ And this drain was the ONLY one concatenating: `poi-restore.ts`, the
    // outbox's other reader, has always called `list()`. Boot-time restoration thus
    // held the order replay was losing — two reads of the same store, two orders.
    const REPLAYABLE = new Set(["pending", "failed"]);
    const queue = await outbox.list();
    // ONE clock for the whole drain: judging two entries against two `Date.now()` reads
    // would make the deferral depend on where in the queue an entry sits.
    const now = Date.now();
    // Reclaim FIRST, so an entry a dead session left on the wire is replayed by THIS
    // drain rather than waiting for the next one.
    const reclaimed = await reclaimStaleInFlight(outbox, queue, now);
    const due = queue.filter((entry) => REPLAYABLE.has(entry.state) || reclaimed.has(entry.id));
    // 🛑 ONLY THE ACTIVE PROFILE'S ENTRIES LEAVE. The target is resolved from the active
    // profile (`resolveWriteTarget`): an entry captured under another one would reach the
    // endpoint of a layer that merely shares its id, or be set aside because its layer is
    // not declared here. It is walked past untouched — not sent, not marked, not counted,
    // budget intact — and leaves once its profile is active again.
    const replayable = due.filter(belongsToActiveProfile);
    _reportOtherProfiles(due.length - replayable.length);
    // 🛑 The deferral is READ here and nowhere else — the drain walks past, it never
    // waits. An entry whose delay has not elapsed is not a failure and must not be
    // counted as one; it is reported apart so a silent drain stays distinguishable
    // from an empty queue.
    const pending = replayable.filter((entry) => (entry.nextAttemptAt ?? 0) <= now);
    const deferred = replayable.length - pending.length;

    let pushed = 0;
    let failed = 0;
    let alreadyPresent = 0;
    let conflicts = 0;
    // ⚠️ COUNTED IN THE LOOP, not derived from `pending.length`: since the drain can now
    // stop before the end, a figure taken from the filter would report entries it never
    // touched as attempted — the exact kind of true-looking number this file exists to
    // avoid.
    let attempted = 0;
    let haltedBy: "authRequired" | null = null;
    const held = { session: 0, owner: 0 };
    const pass = { absent: false };
    const owners: OwnerPass = { subject: undefined, entities: new Set(), said: false };

    for (const entry of pending) {
        const prepared = await prepareSend(entry, features);
        // 🛑 A layer that declares `write.auth: "bearer"` is HELD while there is no session.
        // The capture is not sent, not counted, not marked: it stays `pending`, having left
        // nothing on the wire and spent none of its budget. Without this, the request went
        // out with no credential at all, to a server the layer says requires one.
        //
        // ⚠️ **The pass WALKS PAST it, it does not stop** — it used to, and a capture of a
        // layer that needs no session waited behind one it had nothing to do with. Walking
        // past cannot reorder an entity's writes: an entity is `(layerId, localId)`, so its
        // captures all belong to one layer, hence to one `write.auth`, and from the first
        // refusal on every `bearer` capture of the pass is held (`heldForSession`). It is
        // also what the pass already does with a delay not yet elapsed.
        //
        // ⚠️ NOT `authRequired`: that one stops the pass and pauses every automatic trigger
        // until a person acts, because each pass costs a request and a capture set aside.
        // This one costs neither — so the triggers keep running, and the first pass after
        // the session is back sends, whoever holds the token and however it came back.
        //
        // 🛑 A capture made under ANOTHER session waits for its own. Same regime — walked
        // past, nothing sent, nothing spent — and for the same layers: a layer that sends no
        // token records nobody's name.
        const why = await heldBack(entry, prepared, pass, owners);
        if (why !== null) {
            held[why] += 1;
            continue;
        }
        attempted += 1;
        if (!prepared.ok) {
            await markFailure(outbox, entry, prepared.immediate);
            failed += 1;
            continue;
        }
        const { target, record } = prepared;

        // `inFlight` BEFORE the call, and that is what protects coalescing: a
        // concurrent edit will not merge into an entry already gone on the wire.
        // ⚠️ The departure DATE goes with the state, in the same write: a state saying
        // "in flight" without it cannot be told apart from one another tab is sending,
        // which is the whole subject of `reclaimStaleInFlight`.
        await outbox.updateState(entry.id, "inFlight", { inFlightAt: now });
        let result = await pushOne(entry, record, target);

        if (result.conflicted) {
            conflicts += 1;
            result = await settleByLastWrite(entry, record, target);
        }

        if (!result.ok) {
            // The path the budget exists for: mute network or server refusal. Both
            // CAN be transient, so we replay — up to the cap, not beyond. The motive
            // written at the cap distinguishes the two.
            //
            // ⚠️ `deletedOnServer` is the exception: it does not spend the budget.
            // Replaying an entity the server deleted can neither recreate nor modify
            // it — that is a product decision, not a transport incident, and it must
            // reach the operator now rather than once the budget is spent.
            //
            // ✅ `notImplementedByServer` JOINS THE EXCEPTION at the same narrowing, on
            // the same argument: replaying a verb the server declares unknown only
            // waits out the budget. The difference is downstream — this one is REPLAYABLE
            // once the server is upgraded, where `deletedOnServer` never is.
            await markFailure(
                outbox,
                entry,
                immediateReason(result.failure),
                result.failure,
                result.httpStatus
            );
            failed += 1;
            // 🛑 THE ONLY FAILURE THAT STOPS THE DRAIN, and the narrowness is the point.
            // Everything queued behind meets the same dead session, so replaying it
            // spends a budget for nothing — and in the connector's token mode the
            // requests that follow do not even carry an `Authorization` header any more.
            // A mute network is the opposite case: every entry must be attempted and
            // deferred, which is what brings a whole tour back at the next drain.
            if (result.failure === "authRequired") {
                haltedBy = "authRequired";
                break;
            }
            continue;
        }

        await storeAccepted(outbox, features, entry, record, result);
        pushed += 1;
        if (result.alreadyPresent) alreadyPresent += 1;
    }

    Log.info(
        `[Offline.Push] ${pushed} pushed, ${failed} to retry, ${conflicts} conflict(s) settled` +
            (deferred > 0 ? `, ${deferred} deferred` : "") +
            _heldClause(held) +
            (haltedBy
                ? `, HALTED (${haltedBy}) — ${pending.length - attempted - held.session - held.owner} not attempted.`
                : ".")
    );
    if (pushed > 0) await _stampLastSync(db);

    const report: PushReport = {
        attempted,
        haltedBy,
        heldForSession: held.session,
        heldForOwner: held.owner,
        deferred,
        pushed,
        failed,
        alreadyPresent,
        conflicts,
        refused: null,
    };
    // Announced on EVERY completed pass, including the empty one: a listener that only
    // hears about non-empty drains cannot tell "nothing was owed" from "nobody drained",
    // and that is exactly the pair a sync banner exists to separate. The early
    // `engineUnavailable` return above stays silent on purpose — no pass happened.
    _announceDrained(report);
    return report;
}
