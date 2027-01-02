/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Contract — Offline data cycle (public type boundary)
 *
 * Declares the whole cycle, not just one of its ends: pull → read locally → edit →
 * queue → push → reconcile. The previous design repaired the write seam without ever
 * describing the cycle, which is where the work stalled.
 *
 * Three properties this contract exists to make true:
 *
 * 1. **A capture never silently disappears.** Field data has no other copy — no server,
 *    no export. Every rule below that looks conservative is downstream of that.
 * 2. **Pull never grants write access.** A layer that cannot be edited online cannot be
 *    edited offline either. Downloading is a reading convenience; editability is decided
 *    by the layer's own declaration and by the attribute contract's edition rule.
 * 3. **What is not synchronised is never evicted.** Browsers evict per ORIGIN, and the
 *    origin runs best-effort unless persistence is granted, so eviction is a real event
 *    to design against, not a theoretical one.
 *
 * Scope note — types only. The IndexedDB schema, the queue engine and the OGC pull are
 * implemented against this contract, not described by it.
 */

/* -------------------------------------------------------------------------- */
/* Identity                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Client-minted identity, assigned at creation and never reused.
 *
 * It is the ONLY identity the outbox references. That is what makes replay idempotent
 * and what allows a create followed by an update to coalesce: both name the same local
 * entity, whether or not the server has ever seen it.
 */
export type LocalId = string;

/** Server-assigned identity. Null until a create has been pushed and acknowledged. */
export type ServerId = string;

/**
 * Per-entity freshness marker, read at pull time and sent back at push time.
 *
 * Whatever the backend offers: an HTTP `ETag`, or a modification timestamp (`updated_at`,
 * `write_date`, whatever the server names it). Its only job is to make a conflict DETECTABLE
 * — today nothing
 * carries it, so a conflict cannot even be observed, let alone arbitrated.
 */
export interface VersionMarker {
    readonly kind: "etag" | "timestamp";
    readonly value: string;
}

/* -------------------------------------------------------------------------- */
/* Operation vocabulary — one, and entity-generic                              */
/* -------------------------------------------------------------------------- */

/**
 * The single operation vocabulary of the outbox.
 *
 * Two incompatible vocabularies used to coexist — `add_poi` / `update_poi` / `delete_poi`
 * and `editor.save` / `editor.update` / `editor.delete` — in the SAME v3 queue, and the
 * core recognised only the first, which is why geometry drawn by the editor was never
 * restored. Neither survived: the first named a POI when the store holds arbitrary
 * features, the second named a plugin when the core must depend on none.
 *
 * Both writers were redirected here in 4.4b/4.7, and the last readers followed in 4.9.
 * The contract is entity-generic because the store is.
 */
export type SyncOperationKind = "create" | "update" | "delete";

/**
 * Lifecycle of a queued operation.
 *
 * `failed` is deliberately NOT terminal. Today an entry that fails once never returns to
 * the queue, which makes it the single most likely way to lose field data.
 * `quarantined` is the one state that means "kept, but not replayable as-is" — it always
 * carries a reason and always stays visible.
 */
export type SyncState = "pending" | "inFlight" | "synced" | "failed" | "quarantined";

/** Why an entry was set aside instead of replayed or dropped. */
export type QuarantineReason =
    /** The server deleted the entity while it was being edited locally. */
    | "deletedOnServer"
    /**
     * The layer has no write target when the entry is pushed: its `write` block is absent,
     * switched off, or carries no `endpoint`.
     *
     * ⚠️ `edition` is not read again: an edit captured while the layer allowed it is still
     * sent once the permission has been withdrawn from the profile. What refuses it then is
     * the server.
     */
    | "layerNoLongerWritable"
    /**
     * The push was refused by the server for a reason replay cannot fix.
     *
     * ⚠️ **NARROWED on 09/08/2026, and the previous width had a measured cost.** This
     * member used to name EVERY non-409/non-404 failure, transient server outages included:
     * `pushOne` had a single branch for the whole spectrum. Since this reason is excluded from
     * `REQUEUEABLE`, a 503 during maintenance spent the replay budget and then left the capture
     * unreplayable — its only remaining exit being destruction. It now covers 4xx refusals
     * only, 404 and 501 excepted: malformed request, missing right, verb not allowed,
     * unprocessable entity. A server outage is `retryBudgetExhausted`; an unimplemented verb is
     * `notImplementedByServer`.
     *
     * It also names a creation the server did not write: answered `409`, or acknowledged with
     * an empty array, while the re-read through the client identity finds no row. The status
     * that travels with the entry is then the one of that answer — a 2xx in the second case.
     */
    | "rejectedByServer"
    /**
     * The server does not implement the verb — HTTP 501.
     *
     * 🛑 **ADDED on 09/08/2026, and the asymmetry it closes is the reason it exists.** An
     * unimplemented verb on the CLIENT side (the `rest` dialect, `push-engine.ts`) already fell
     * through to `retryBudgetExhausted` and was therefore replayable; the same fact reported by
     * the SERVER landed on `rejectedByServer` and was not. Same fact, opposite outcomes.
     *
     * It is set IMMEDIATELY — replaying a verb the server does not know only waits three times,
     * the same argument as `deletedOnServer` — and it IS replayable: the lifting condition is
     * the server being upgraded, which no local check can observe, so it is entrusted to the
     * operator exactly like `retryBudgetExhausted`.
     */
    | "notImplementedByServer"
    /**
     * The replay budget ran out — the entry failed `MAX_REPLAY_ATTEMPTS` times without the
     * server ever answering in a way replay could act on.
     *
     * ⚠️ **Only an answer of the server spends the budget, since 02/12/2026.** A network
     * error or a timeout defers the entry and never brings it here: off the network, every
     * capture fired a pass, and a field capture was set aside in ten minutes.
     *
     * ⚠️ **ADDED on 05/08/2026, and it was missing for a precise reason.** The three
     * motives above all name a CAUSE observed on the server or layer side. An exhausted
     * budget is not one: the server may never have answered. Reusing `rejectedByServer`
     * for a network timeout would have been a lie the code itself detects —
     * `push-engine` already distinguishes `networkError` from `rejectedByServer`.
     *
     * ✅ **It also carries transient server failures since 09/08/2026** — 500, 502, 503, 504,
     * 408, 429. Its sentence already covered them ("without the server ever answering in a
     * way replay could act on"): upstream classification just was not sending them here.
     */
    | "retryBudgetExhausted"
    /**
     * The session is over — the server answered 401 on a write. A 403 says the identity is
     * known and lacks the right, which no sign-in changes: it stays `rejectedByServer`.
     *
     * 🛑 **ADDED on 02/09/2026, and it closes the same asymmetry as
     * `notImplementedByServer`.** A 401 landed on `rejectedByServer`, the one motive this
     * contract defines as "a reason replay cannot fix" — while an expired token is the
     * exact case replay DOES fix, as soon as the operator signs back in. A field capture
     * was therefore set aside with destruction as its only contractual exit, for a cause
     * that lifts by itself.
     *
     * ⚠️ **It names a state of the SESSION, not a refusal by the server**, and that is
     * why it is not a sub-case of `rejectedByServer`: in the connector's token mode the
     * 401 the drain sees is even SYNTHETIC — the interceptor produces it after failing to
     * renew. Same status code, opposite meanings; the motive follows the meaning.
     *
     * It is set IMMEDIATELY — replaying with a dead token only waits three times, the
     * argument of `deletedOnServer` and `notImplementedByServer` — and it IS replayable:
     * the lifting of the cause is a new sign-in, which nothing in the core can observe
     * (it knows nothing of the connector), so it is entrusted to the operator exactly
     * like `retryBudgetExhausted`.
     */
    | "authRequired"
    /**
     * The layer declares a write dialect the core does not speak — `rest` today.
     *
     * 🛑 **A CLIENT-SIDE HOLE, AND IT USED TO BE SILENT.** The drain refused the dialect by
     * name but returned an ordinary failure: the entry spent its replay budget against a
     * hole no replay can fill, then landed on `retryBudgetExhausted` — a motive that says
     * "the server never answered", when no request had ever been made. The operator could
     * requeue it, and it went round again.
     *
     * It is set IMMEDIATELY, like `layerNoLongerWritable`, and its lifting is just as
     * OBSERVABLE: the layer's declaration changes, or it does not. That is why it is
     * requeueable and yet verified — see `write/quarantine-api.ts`.
     */
    | "dialectNotSupported";

/* -------------------------------------------------------------------------- */
/* The v4 store — one record per entity                                        */
/* -------------------------------------------------------------------------- */

/**
 * Eviction class of a stored record.
 *
 * The hard rule of this contract: anything holding unsynchronised local work is `never`.
 * Only re-fetchable material is `lru`.
 */
export type EvictionClass = "never" | "lru";

/**
 * One entity in the `features` store — keyed by `[layerId, localId]`, with indexes on
 * `serverId`, `syncState` and `updatedAt`.
 *
 * This replaces a single blob per layer sharing one store with tiles, glyphs and sprites,
 * keyed by URL and evictable as a whole. That shape could hold a write but not the read
 * that goes with it, and had no way to tell whether the server had moved on.
 */
export interface FeatureRecord {
    readonly layerId: string;
    readonly localId: LocalId;
    /** Null until the entity has been created server-side. */
    readonly serverId: ServerId | null;
    readonly syncState: SyncState;
    /** Local modification time, milliseconds since epoch. */
    readonly updatedAt: number;
    /**
     * Marker observed at the last pull, or returned by the server with the last accepted
     * write. Null when neither named one: an entity created offline, or a row without the
     * marker column.
     */
    readonly version: VersionMarker | null;
    /** The GeoJSON feature itself. */
    readonly feature: unknown;
    /** Present only when `syncState` is `quarantined`. */
    readonly quarantine?: QuarantineReason;
    /** HTTP status of the last refusal, when the quarantine comes from one. See {@link OutboxEntry.quarantineStatus}. */
    readonly quarantineStatus?: number;
    /**
     * The source the record was pulled from — its URL and collection, serialised. The store is
     * shared by every profile of the origin: a layer reads, and a pull sweeps, only the records
     * of the source its own declaration pulls from. Absent on a record written before 3.18.0,
     * which every profile reads, as before.
     */
    readonly sourceKey?: string;
    /**
     * Present while the device alone wrote this record: no pull, and no host filling the store,
     * ever served it. Such a record does not stand for its layer — on a layer no pull concluded,
     * the layer's own source is read, and this record is put back over it. A pull that serves the
     * entity rewrites the record without it. Absent on a record written before 3.33.0.
     */
    readonly device?: {
        /** The server accepted at least one write of it: the source may not show it, it exists. */
        readonly accepted: boolean;
        /** The server accepted its deletion: kept so that the layer's source does not redraw it. */
        readonly deleted?: true;
        /** The profile the last edit was made under; absent when none was active. */
        readonly profileId?: string;
    };
}

/**
 * One queued operation.
 *
 * It references `localId` and never `serverId`: an entity created offline has no server
 * identity yet, and an outbox that could not name it would be unable to queue its own
 * creation.
 *
 * ⚠️ Named `OutboxEntry` and not `SyncQueueEntry` deliberately: two types already carry
 * that second name with two different shapes — one in the POI plugin's sync types, one in
 * the v3 queue module of this capability. A third homonym would have been indistinguishable
 * from them at a call site, and the identical name IS the defect — so it is not reused.
 *
 * ⚠️ **Both homonyms are removed**, together with the `sync_queue` store they described.
 * The name nevertheless stays collision-free by construction, and that is the point: it
 * was not reused because the defect was the shared name, not its rarity.
 */
export interface OutboxEntry {
    readonly id: string;
    readonly kind: SyncOperationKind;
    readonly layerId: string;
    readonly localId: LocalId;
    /**
     * Marker the edit was based on, sent back at push so the server can detect a conflict.
     * An entry stacked while a write of the same entity was on the wire is based on that
     * write: it moves to the marker the write returned.
     */
    readonly baseVersion: VersionMarker | null;
    readonly state: SyncState;
    /**
     * Replay attempts so far. The drain's failures increment it until the budget is spent.
     * It goes back to 0 when the entry is requeued out of quarantine, or re-armed by a new
     * local edit it absorbs.
     */
    readonly attempts: number;
    readonly createdAt: number;
    readonly quarantine?: QuarantineReason;
    /**
     * HTTP status of the server's refusal — of the one that caused the quarantine, or of the
     * last one while the entry still waits to be tried again (`state: "failed"`). Absent or
     * `null` when nothing refused: `layerNoLongerWritable`, a mute network, a server away.
     *
     * 🛑 **WHY A FIELD BESIDE, AND NOT AN ENRICHED `QuarantineReason`.** The instruction
     * asked to "make `QuarantineReason` carry the status". Taken literally, that turns a
     * union of literals into an object: **a break of a surface published on npm since
     * 12/08**, while `DEPRECATIONS.json` is empty — so no removal is authorised. An
     * **optional** field renders the same service and adds nothing to what an existing
     * consumer must read.
     *
     * ⚠️ **The motive: on offline fieldwork, the diagnosis must TRAVEL WITH THE ENTRY.**
     * `pushOne` knows the status at the decision point and logs it
     * (`Log.warn(… refused (403))`) — but a log is volatile and nobody opens a console in
     * the field. `rejectedByServer` alone does not distinguish a missing right (403, which
     * the operator can fix) from a malformed request (400, which is our bug). Without the
     * status the two look alike, and the entry stays stuck with nobody knowing which of
     * the two causes to treat.
     *
     * 📌 Same consequence as the eviction alert without a listener, from the other end: a
     * loss the user has no way to know happened, nor why.
     */
    readonly quarantineStatus?: number;
    /**
     * When the entry went on the wire, milliseconds since epoch. Present only while
     * `state` is `inFlight`.
     *
     * 🛑 **IT EXISTS BECAUSE AN ENTRY IN FLIGHT HAD NO WAY BACK.** `inFlight` is written
     * before the call and cleared by its outcome; a session that dies in between — a tab
     * killed while the device sleeps mid-sync, the normal case on a phone — left the entry
     * in a state NO path replays (`REPLAYABLE` holds `pending` and `failed`) and no gesture
     * exits. The capture stayed visible, counted as due, and definitively stuck.
     *
     * ⚠️ **A timestamp and not a flag, because "in flight" is not decidable without one.**
     * Two tabs share the database, not the network: reclaiming every `inFlight` would
     * re-send what another tab has on the wire, and a second `DELETE` gets a 404 — i.e. an
     * immediate quarantine on a push that had succeeded. Only its AGE separates "the
     * session died" from "another tab is sending it", and the transport gives the
     * threshold: `fetchBounded` caps at 15 s, so past a wide multiple of that, nothing is
     * still in flight.
     *
     * ⚠️ **Absent means abandoned**, and that is not an omission: an entry stamped by no
     * writer predates this field, hence a previous session. Reading its absence as "just
     * departed" would keep exactly the entries this field exists to free.
     */
    readonly inFlightAt?: number;
    /**
     * Earliest date this entry may be replayed, milliseconds since epoch. Absent when it
     * is replayable now.
     *
     * 🛑 **WITHOUT IT, THE BUDGET WAS NOT A BUDGET.** `MAX_REPLAY_ATTEMPTS` counts TOTAL
     * attempts — four — and `attempts` persists in the database, while the drain fires on
     * network return **and** on the operator's "Retry" button. As many clicks inside a
     * maintenance window therefore spent a field capture's whole budget in under a minute
     * and set it aside — the cap measured a number of gestures, never a duration.
     *
     * ⚠️ **The deferral belongs to the ENTRY, never to the transport.** `fetchBounded` is
     * deliberately retry-free (`push-engine.ts` says why: two retry authorities count each
     * other). Waiting inside the send would put the delay back into the transport and make
     * the drain block on a queue it should be walking past.
     */
    readonly nextAttemptAt?: number;
    /**
     * Identifier of the profile active when the edit was captured.
     *
     * 🛑 **THE WRITE TARGET IS RESOLVED AT DRAIN TIME, FROM THE ACTIVE PROFILE.** A profile
     * switch reloads the page, and the first drain of the new page replays what the previous
     * one left. Without this field, an entry captured under profile A was replayed under B:
     * sent to the endpoint of B's layer of the same id, with B's credentials, and nothing
     * said so — or set aside on the spot as `layerNoLongerWritable` when B has no such
     * layer. The drain now replays only the active profile's entries; the others wait,
     * untouched, until their profile is active again.
     *
     * ⚠️ **Absent means captured before the field existed** (core 3.18.0), and such an entry
     * keeps the former behaviour: it is replayed under whichever profile is active. Its
     * profile is not knowable, and holding it forever would strand field work that, in the
     * usual case, belongs to the profile still in use. The database schema does not change:
     * the field is optional, so no upgrade rewrites the entries already queued.
     */
    readonly profileId?: string;
    /**
     * Who captured it — the {@link WriteSession.subject} the session reader named when the
     * edit was made. The drain sends it only under that same subject.
     *
     * On a device several people use, the queue outlives a sign-out. Without this field, what
     * one person captured off-network left with the token of whoever signed in next, and the
     * server recorded it as that second person's work.
     *
     * ⚠️ **Absent means nobody could be named** — no session reader, a reader that names no
     * subject, or a capture queued before the field existed. Such an entry keeps the former
     * behaviour and leaves under whichever session is open: holding it would strand field
     * work on every page whose host authenticates by its own means. An entry that absorbs a
     * later edit of the same entity keeps the owner of its first capture — the payload still
     * carries that person's unsent work. The database schema does not change.
     */
    readonly owner?: string;
    /**
     * The entity as the author of this entry left it. Present only on an entry that was SET ASIDE
     * when another person edited the same entity: put back in the queue, it sends this instead of
     * the stored entity, which now carries the other person's edit.
     */
    readonly ownFeature?: unknown;
}

/* -------------------------------------------------------------------------- */
/* The v6 store — what a settled conflict leaves behind                        */
/* -------------------------------------------------------------------------- */

/**
 * What the drain could learn of the server's row before crushing it.
 *
 * 🛑 **THE ABSENCE IS ITSELF AN OBSERVATION, which is why this is three values and not a
 * nullable feature.** A conflict whose re-read failed and a conflict on a row the server no
 * longer holds are different facts, and reading both as "no server version" would make the
 * store say something false about the second. Same arbitration as `OutboxEntry.quarantineStatus`,
 * whose ABSENCE carries "the server never answered".
 */
export type ConflictReadOutcome =
    /** The row was read: `serverFeature` and `serverVersion` carry what was crushed. */
    | "read"
    /** The server answered in representation and holds NO such row — nothing was crushed. */
    | "absent"
    /**
     * The re-read could not conclude — mute network, refusal, unreadable body.
     *
     * ⚠️ **The overwrite happens ANYWAY, and that is a decision (17/09/2026), not an
     * oversight.** Making the write depend on a read the server may not grant — `UPDATE`
     * without `SELECT` is an ordinary permission split — would turn every conflict into a
     * quarantine, i.e. silently repeal the `lastWriteWins` policy. The record is written
     * with this outcome so the gap is visible rather than invented.
     */
    | "unreadable";

/**
 * One settled conflict — keyed `[layerId, localId]`, **one record per entity**.
 *
 * 🛑 **WHY THE STORE EXISTS.** `lastWriteWins` is the policy, and it was made OBSERVABLE on
 * 17/09/2026 — detected, logged, then settled by an unfiltered re-send. What no part of the
 * cycle did was LOOK at the row it was about to crush. After an overwritten update the
 * server still holds a row; after an overwritten **delete** it holds nothing, and neither did
 * anything else: that is the only irrecoverable loss of the whole write cycle.
 *
 * 🛑 **THE KEY IS THE BOUND, and it is derived rather than invented.** `db/eviction.ts` knows
 * a single store name (`layers`), so this store is UNREACHABLE by eviction exactly as
 * `features` is — nothing will ever purge it. Keying by entity caps it at one row per entity,
 * so its size is bounded by the layer it describes. A journal would have needed a ceiling,
 * and a ceiling here would be a number posted in the noise band — something this repository
 * has paid for twice. The cost is stated rather than hidden: an entity that conflicts twice
 * keeps only the most recently crushed version.
 *
 * ⚠️ **It carries no zone index, and no index at all** (decision of 17/09/2026). Reading a
 * layer costs 0,45 to 0,8 s at 30 000 entities from disk, which does not justify one, and the
 * composite key already yields per-layer traversal by key range — `IDBKeyRange.bound([layerId],
 * [layerId, []])`, the reasoning `db/features.ts` carries in full.
 *
 * ⚠️ **The server's row is EVIDENCE, never a source.** Nothing writes it back into `features`:
 * doing so would overwrite what the operator captured, which is the sixth defect closed on
 * 17/09/2026 reappearing in a new place.
 */
export interface ConflictRecord {
    readonly layerId: string;
    readonly localId: LocalId;
    /** The row's server identity, when the record had one. */
    readonly serverId: ServerId | null;
    /** The operation that met the conflict. */
    readonly kind: SyncOperationKind;
    /** The queue entry it came from — the handle a report needs to name the capture. */
    readonly entryId: string;
    /** When the conflict was settled, milliseconds since epoch. */
    readonly detectedAt: number;
    /** The marker the local edit was based on — the filter that matched nothing. */
    readonly baseVersion: VersionMarker | null;
    /** The marker the crushed row carried. `null` unless {@link readOutcome} is `"read"`. */
    readonly serverVersion: VersionMarker | null;
    /**
     * The crushed row, as the server returned it. `null` unless {@link readOutcome} is `"read"`.
     *
     * ⚠️ Stored as the server's own shape, not as a GeoJSON `Feature`: converting it would
     * mean guessing which column is the geometry on a row nothing will ever re-send. What is
     * kept is what was there.
     */
    readonly serverFeature: Record<string, unknown> | null;
    /** What the re-read could establish — see {@link ConflictReadOutcome}. */
    readonly readOutcome: ConflictReadOutcome;
    /**
     * How it was settled.
     *
     * A single value today, and declared rather than implied for the reason
     * {@link ConflictPolicy} gives: the record must say which policy produced it, or a later
     * policy would make every archived record ambiguous.
     */
    readonly settledBy: ConflictPolicy;
    /**
     * The profile the conflicting write was queued under — its {@link OutboxEntry.profileId}.
     * The store is shared by every profile of the origin: a conflict is listed, and purged,
     * under its own profile. Absent on a conflict archived before 3.18.0, or for a write queued
     * before then, which every profile reads, as before.
     */
    readonly profileId?: string;
}

/* -------------------------------------------------------------------------- */
/* Frozen policies                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Conflict policy — frozen as `lastWriteWins`, and DECLARED rather than defaulted.
 *
 * This is what the code already does, but by accident: every strategy fell through to a
 * forced overwrite. The change is not the outcome, it is that the conflict becomes
 * detectable and logged, because the push now carries `baseVersion`.
 *
 * The rationale is the field: an operator is the authority on what they have just
 * observed, and a blocking dialog raised offline, alone on site, gets clicked at random.
 *
 * ## Its twin in `editor`, and what their relationship had no home to say
 *
 * ⚠️ **A SECOND type describes the same arbitration, under another name and in another
 * package**: `ConflictStrategy` (`@geoleaf-plugins/editor`,
 * `persistence/conflict-resolution.ts`), which is `"client-wins" | "server-wins" |
 * "prompt"`. Neither the compiler nor any gate can flag that they speak of the same
 * thing: **two differently-named types on either side of a package boundary**, which is
 * also a review boundary.
 *
 * **The split as MEASURED on 17/08/2026 — each governs its own path, no hierarchy:**
 *
 * | Path                                | Governed by         | Applied in                               |
 * | ----------------------------------- | ------------------- | ---------------------------------------- |
 * | offline drain (outbox queue)        | `ConflictPolicy`    | `capabilities/offline/write/push-engine` |
 * | interactive submission (form)       | `ConflictStrategy`  | `editor` — `persistence/submit.ts`       |
 *
 * 🛑 **What this split produces, and what was written nowhere: an integrator who sets
 * `modules.editor.persistence.conflictResolution: "prompt"` does get a prompt on the
 * interactive path — and does NOT get one on the offline drain, which decides by
 * `lastWriteWins` without consulting it.** Measured: `push-engine.ts` carries no
 * reference to `conflictResolution` nor to `ConflictStrategy`. That is not a defect — it
 * is even the deliberate motive recalled above (a blocking prompt raised offline, alone
 * in the field, gets clicked at random). **But it happens silently**, and that is the
 * one thing the relationship between the two types had to say.
 *
 * 📌 **Neither "wins" over the other** — the question "which one wins when the two paths
 * cross" is not decided here, and it is named rather than invented: deciding it would
 * mean choosing whether a replayed offline capture should reopen a prompt after the
 * fact. Not instructed, not urgent, no requester.
 *
 * ⚠️ `ConflictPolicy` has NO consumer in source: the policy is applied by the BEHAVIOUR
 * of `push-engine.ts` (which names it in its log), not by a reference to the type. The
 * type declares the intent; it does not enforce it. Knowing that prevents believing
 * that changing its value would change anything.
 */
export type ConflictPolicy = "lastWriteWins";

/**
 * What happens when the server deleted an entity that was edited locally.
 *
 * `serverWinsPreserveLocal`: the server's deletion wins for the push — replay never recreates
 * the entity — and the local capture is preserved: its queue entry moves to `quarantined` with
 * reason `deletedOnServer`. It is never SILENTLY destroyed — that is the one outcome this
 * contract exists to prevent.
 *
 * ⚠️ **The entity stays on the device until the operator destroys the capture.** Its local
 * record holds the operator's work, which the pull never sweeps (`db/features.ts`). Destroying
 * the capture (`discardQuarantined`) removes that record too, since the server has nothing to
 * give back. This sentence read « the entity leaves the map » until 25/09/2026: no code did that
 * on the push, and the destruction removed only the queue entry.
 *
 * ⚠️ **This sentence used to read « It is never destroyed », and the absolute form had
 * a cost that was measured rather than argued.** A quarantined entry had NO exit at all: not
 * the drain (`REPLAYABLE_STATUSES` is `failed` + `pending`), not the purge, not any UI
 * gesture. On a field device the class only grew — visible, counted, unresolvable. « Never
 * destroyed » protected the capture from being lost and condemned the operator to carry it
 * forever.
 *
 * The amendment names what the contract actually defends: **the loss the operator did not
 * see**. Two exits, arbitrated by Mattieu on 07/08/2026, and each covers the half it fits:
 *
 * 1. **Requeue when the CAUSE is lifted.** `retryBudgetExhausted`, `layerNoLongerWritable` and
 *    `notImplementedByServer` name a condition that can be lifted — the network answered, the
 *    layer regained its write target, the server was upgraded. Those entries go back to
 *    `pending`. The other two cannot: replaying a `deletedOnServer` would recreate what the
 *    server deleted, and `rejectedByServer` is defined as a reason replay cannot fix.
 *
 *    Two more have joined them since: `authRequired` (03/09/2026 — the operator signs back in)
 *    and `dialectNotSupported` (17/09/2026 — the layer's declaration changes). The list that
 *    decides is `REQUEUEABLE` in `write/quarantine-api.ts`.
 *
 *    ⚠️ **The third one was added on 09/08/2026, and its absence had turned exit 1 into exit 2 for
 *    a whole class of captures.** Every transient server outage was reported as
 *    `rejectedByServer`, so the only exit left for a capture caught during a maintenance
 *    window was the confirmed destruction below — which the operator would have confirmed in
 *    good faith, having been told replay could not fix it.
 * 2. **Destruction the operator CONFIRMS, having seen the capture enumerated.** A capture
 *    that was shown, itemised and then explicitly discarded is not a capture that was lost.
 *
 * 🛑 What is still forbidden, and it is the whole point: a retention cap, a purge sweep, or
 * any path that drops an entry without a human seeing exactly what is dropped.
 */
export type ServerDeletionPolicy = "serverWinsPreserveLocal";

/**
 * Pull granularity — frozen as `bboxCapped`: bounding box plus a hard feature cap.
 *
 * It uses only mechanisms the OGC loader already implements (`next` pagination, `bbox`,
 * `maxFeatures`, `AbortSignal`), so no transport code is written for it.
 *
 * A cursor-based delta is deliberately NOT frozen here: it needs a backend-side filter
 * that may not exist. Recording a `VersionMarker` per entity from the very first pull is
 * what keeps that door open — delta becomes available later with no schema change and no
 * data migration.
 */
export type PullGranularity = "bboxCapped";

/* -------------------------------------------------------------------------- */
/* Editability — pull does NOT grant it                                        */
/* -------------------------------------------------------------------------- */

/**
 * What a layer's local store is allowed to do.
 *
 * ⚠️ **This is never derived from the offline declaration.** Every layer may be pulled for
 * offline reading; only a layer that is editable ONLINE gets an outbox. Deriving write
 * access from "the user downloaded it" would make the offline path a back door around the
 * layer's own edition flags and around the attribute contract's edition rule.
 *
 * - `readOnly` — pulled, readable offline, no outbox. No queue entry may name this layer.
 * - `readWrite` — pulled, readable offline, and its edits are queued.
 */
export type LayerSyncMode = "readOnly" | "readWrite";

/**
 * What a layer permits, per operation. Declared under the profile key `edition`.
 *
 * Replaced the pair `enableEdition` / `enableEditionFull` on 05/08/2026. The second
 * name did not mean what it said: it was read once
 * usefully, as `canDelete()`, so "full edition" was in fact **the right to delete**.
 *
 * ## Absent means refused — each key independently
 *
 * ```
 * edition absent          → create=false, update=false, delete=false
 * edition: {}             → the same: declaring the block grants NOTHING
 * edition: {create:true}  → create only; update and delete stay false
 * ```
 *
 * **No key implies another.** Deriving one from another is the exact mechanism by which
 * `enableEditionFull` acquired a name that lied — and, at the other end, by which the
 * editor's layer picker briefly read it as a *widener* (it granted edition to a layer that
 * only carried the delete right). Both readings are gone.
 *
 * ⚠️ **The default is restrictive, and that is a deliberate departure from the sibling
 * fallback in `packages/plugins/editor/src/config.ts` (`_acceptsGeometry`)**, which stays
 * permissive on purpose. The difference
 * is what each one gates: `editableGeometryTypes` is a *sub-filter* on an already-editable
 * layer, so making it restrictive would render layers unclickable with no other gate to say
 * why. `edition` **is** the gate. Measured at the migration: 42 of the 48 layer configs
 * declare nothing and are not editable — a restrictive default changes nothing for them,
 * a permissive one would have granted edition to all 42 in silence.
 *
 * ✅ **Enforced on EVERY write path since 07/08/2026.** It was
 * enforced on the **offline** path only (`local-edit-api.ts`), while the online path
 * (`editor/src/persistence/rest-adapter.ts`) issued an unconditional `DELETE`: a connected
 * user could delete from a layer declaring `delete: false`. The rule now lives in the BOOT
 * graph (`kernel/shared/edition-permissions.ts`) because it reads the profile, not IndexedDB —
 * and the editor's persistence factory wraps all four of its outputs with a gate consulting
 * `GeoLeaf.Storage.mayEdit()` before routing, so `online`, `offline`, `auto` and the
 * `collection` dialect are covered by one guard.
 *
 * ⚠️ **What this type still does NOT gate**: the editor's toolbar gates the delete TOOL on its
 * own `enabledTools`, a plugin config, never on the layer. The button may therefore be offered
 * on a layer that refuses — the write itself is refused.
 */
export interface LayerEditionPermissions {
    /** Right to create a feature. Absent or `false` ⟹ refused. */
    readonly create?: boolean;
    /** Right to modify an existing feature. Absent or `false` ⟹ refused. */
    readonly update?: boolean;
    /** Right to delete a feature — what `enableEditionFull` actually gated. */
    readonly delete?: boolean;
}

/** Per-layer synchronisation settings, resolved from the layer configuration. */
export interface LayerSyncConfig {
    readonly layerId: string;
    readonly mode: LayerSyncMode;
    /** Records holding unsynchronised work are always `never`, whatever this says. */
    readonly eviction: EvictionClass;
    /** Hard cap on features pulled for this layer. */
    readonly maxFeatures?: number;
}

/* -------------------------------------------------------------------------- */
/* Write target and declared origins                                           */
/* -------------------------------------------------------------------------- */

/**
 * Wire dialect a write target speaks.
 *
 * Exactly the two the code implements — no third is declared here. An OGC Features write
 * dialect would be a genuine addition to make deliberately, not a value to pre-declare:
 * a dialect nothing dispatches on is indistinguishable from a typo.
 */
export type WriteDialect = "rest" | "collection";

/**
 * How a write endpoint is authenticated — what the layer declares, and what the drain does
 * with it.
 *
 * The drain still sends no authentication header of its own: a write is authenticated by
 * whoever intercepts `fetch` — the connector plugin, which adds its bearer token to the
 * requests under its base URL. The declaration is what tells the two apart from a layer that
 * says nothing:
 *
 * - `"none"` — the endpoint takes no credential. Every request of the write carries the
 *   declaration as the `geoleafWriteAuth` member of its `init`, and the connector attaches
 *   no token to it, even under its base URL.
 * - `"bearer"` — the endpoint requires a session. While the session reader
 *   (`GeoLeaf.Sync.registerSessionReader`) answers `absent`, the capture is not sent: it
 *   stays queued, counted in the pass's `heldForSession`, and the pass goes on with the
 *   captures of the other layers. With no reader
 *   registered, or one that answers `valid`, `expired` or nothing, the capture leaves as it
 *   always did.
 * - absent — unchanged: the request goes out, and gets a token if it falls under the
 *   connector's base URL.
 *
 * `"csrf"` was removed in 3.4.0 with the core's CSRF module, which no server could verify.
 */
export type WriteAuth = "bearer" | "none";

/**
 * Where a layer's edits are pushed.
 *
 * Declared PER LAYER, with a plugin-level default, because on many backends each layer is a
 * distinct collection. Today two mechanisms compete and never meet: a per-layer
 * block read in four places but set by zero layers on 48, and a plugin-level base URL that
 * ignores the layer entirely.
 *
 * Mirrors the shape the persistence adapters actually read; `geometryProperty` and
 * `properties` are consumed only by the `collection` dialect, which sends a flat body.
 */
export interface LayerWriteTarget {
    readonly enabled: boolean;
    readonly endpoint: string;
    readonly dialect?: WriteDialect;
    readonly auth?: WriteAuth;
    /** Property key carrying the geometry in a `collection` body. Defaults to `"geom"`. */
    readonly geometryProperty?: string;
    /** Whitelist of property keys sent in a `collection` body. Absent: every property is sent. */
    readonly properties?: readonly string[];
}

/** What a declared origin is allowed to serve. */
export type DataOriginRole = "layerData" | "tiles" | "sprites" | "glyphs" | "api";

/**
 * An origin the profile declares, with what it may serve and whether it is cacheable.
 *
 * ⚠️ This replaces routing by GUESSWORK. The service worker currently decides by hostname
 * substring (`hostname.includes("tile")` matches `mon-site-hostile.tilerie.com`), by path
 * sniffing, by a hardcoded provider domain, and by a blanket `/api/` exclusion that skips
 * the most common path of a data API. None of those can be reviewed, and two of them are
 * exploitable.
 *
 * `cacheable: false` is meaningful and must stay expressible: a cross-origin tile provider
 * answering opaquely cannot have its content validated, so it is not cached — a correct
 * decision whose CONSEQUENCE (no raster basemap offline) has to be declared rather than
 * discovered.
 *
 * ## The invariant, and the ONE thing it does not cover
 *
 * **Declaring any origin refuses every origin left undeclared.** Silence is a refusal, not a
 * permission — that is what makes a declaration reviewable, and it governs everything below.
 *
 * ⚠️ **It does NOT cover the origin that SERVES the application** (arbitrated
 * 07/08/2026). That origin changes with every deployment — `localhost:8766` on the `ports`
 * target, `demo.geoleaf.local.test` behind nginx, production elsewhere — so no PORTABLE
 * profile can write it. Before the exception, a profile that declared its data origins lost
 * the cache of its own shell, i.e. offline altogether: all-or-nothing, where "nothing" was
 * only reachable by declaring nothing at all.
 *
 * The exception is **narrow, and the narrowness is the point**. It covers what serves the
 * application — profile resources and static assets — and NOT same-origin data. A data API
 * served from the very same origin is still a DATA origin, by the exact motive that grants
 * the exception, and it must be declared like any other. Widening it to "same-origin" would
 * cache an authenticated same-origin response by default, i.e. open one defect while closing
 * another.
 *
 * 🛑 So the invariant is not weakened, it is **delimited**: silence refuses caching of DATA;
 * the application shell is not data. Enforced in `kernel/storage/sw-core.js` (`routeRequest`),
 * which is a standalone worker and cannot import this file — the parity is held by the source
 * guard in `__tests__/storage/sw-core.test.ts`.
 *
 * The offline PREPARATION (`prefetch`) reads the same delimitation from the other side, and **a
 * declaration prevails**. Left undeclared, the application's own origin is prepared — the
 * exception above. Declared, it is judged on its declaration like any other origin
 * (`prefetchVerdict`, `capabilities/offline/data-origins.ts`). Roles are not consulted there, so
 * declaring the application's origin for a same-origin data API also decides for the tiles it
 * serves: `prefetch: true` keeps them prepared, its absence refuses them.
 *
 * The PULL of a layer's entities (`offline.source.url`) obeys a narrower reading of the same
 * invariant: in a profile that declares, a source is pulled from a declared origin or from the
 * application's own, and refused otherwise (`pullVerdict`, same file; the pull reports
 * `originUndeclared`). `cacheable` and `prefetch` are not read — the layer naming its source is
 * the request, and what a pull writes is the `features` store, not the Service Worker's cache —
 * so an `authenticated` origin is pullable. A profile that declares nothing pulls as it always
 * did.
 *
 * **The preparation presents what the display presents.** Every request it makes goes through
 * the page's `fetch` with the browser's default `credentials` mode: the cookies of the
 * application's own origin and no other, plus whatever header the host's `fetch` adds — the
 * connector's `Bearer` under its `baseUrl`, vector tiles and glyphs included.
 */
export interface DataOriginDeclaration {
    /** Origin in `scheme://host[:port]` form. Never a substring, never a bare hostname. */
    readonly origin: string;
    readonly roles: readonly DataOriginRole[];
    readonly cacheable: boolean;
    /** True when requests to this origin carry credentials and must never be cached. */
    readonly authenticated?: boolean;
    /**
     * True when this origin's terms allow its resources to be downloaded AHEAD of use — the
     * deliberate offline preparation of a basemap or a tiled layer. Absent means refused.
     *
     * ⚠️ Distinct from `cacheable`, which only lets a response the page already requested be
     * kept. Tile providers ask for the first and some forbid the second — OpenStreetMap's
     * policy: "Offline use is not permitted on tile.openstreetmap.org". Only operate or license
     * an origin before declaring it here.
     *
     * Honoured only with `cacheable: true`; dropped from an `authenticated` declaration. An
     * UNDECLARED application origin is prepared without it; once declared, that origin is
     * judged on this flag like any other.
     */
    readonly prefetch?: boolean;
}

/* -------------------------------------------------------------------------- */
/* Reporting                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Per-layer offline status, reported rather than guessed.
 *
 * `declaredNeverPulled` is the case that has no observable today: a layer marked for
 * offline use that was never actually fetched looks exactly like one that was, right up
 * to the moment the network drops. "Marked" means it declares a pull source
 * (`offline.source.url`); a layer read from the local store with no source has nothing to
 * pull, and is `notDeclared`.
 */
export type LayerOfflineStatus =
    | "notDeclared"
    | "declaredNeverPulled"
    | "pulled"
    /**
     * A pull reached the source and wrote, but did not finish — the caller aborted, the page
     * closed mid-run, or the source's next page named an origin the profile does not declare.
     *
     * ⚠️ A run the hard cap cuts short is NOT this: it went to its end and is reported
     * `pulled`. What the cap left out is said elsewhere — by the truncation notice the pull
     * raises for a full run — not by this status.
     *
     * 🛑 **Added by R9, when the pull started committing PAGE BY PAGE.** Before that a
     * pull was atomic in practice: one transaction, so it either landed whole or not at
     * all, and two statuses sufficed. Committing per page makes "partly filled" a real,
     * durable state of the store — and reporting it as `pulled` would be the exact defect
     * the `truncated` member exists to prevent, one level up: a partial local copy that
     * looks complete.
     */
    | "pulledPartial"
    | "pulledStale"
    | "pullFailed";

/** What the sync report exposes for one layer. */
export interface LayerSyncReport {
    readonly layerId: string;
    readonly status: LayerOfflineStatus;
    readonly featureCount: number;
    /** Entries still owed to the server. */
    readonly pendingCount: number;
    readonly quarantinedCount: number;
    /** Last successful pull, milliseconds since epoch; null if never. */
    readonly lastPullAt: number | null;
}

/**
 * The write queue as a whole — the facts every surface showing it must agree on.
 *
 * 🛑 **DELIBERATELY NOT PER-LAYER, and that is the difference with {@link LayerSyncReport}.**
 * The question this answers is the one a field user asks before closing the application —
 * "is anything of mine still not sent?" — and it has no layer in it. Splitting it per layer
 * would force every caller to re-aggregate, and each would choose its own set of "owed"
 * states; three such choices already existed in this repository, and they disagreed.
 *
 * `owed` and `quarantined` are disjoint: an entry set aside is blocked, not owed. Summing
 * them would make a drain look idle while captures sat unsent under a named motive.
 */
export interface SyncStatus {
    /** `false` only when the browser positively says so. */
    readonly online: boolean;
    /** Entries still owed to the server — `pending`, `failed` and `inFlight` together. */
    readonly owed: number;
    /**
     * Entries set aside with a named motive; blocked rather than owed. Those counted in
     * {@link SyncStatus.kept} are not among them.
     */
    readonly quarantined: number;
    /** Epoch ms of the last accepted push, or `null` when the server never accepted one. */
    readonly lastSyncAt: number | null;
    /**
     * `true` when the queue could not be read: the zeros and the `null` above are then unknown
     * values, not facts. Absent on every read that succeeded.
     */
    readonly unread?: true;
    /**
     * Captures of a layer that has no server: the profile declares no write address for it. They
     * stay on this device, as intended — nothing is blocked. Absent when there are none.
     */
    readonly kept?: number;
    /**
     * Among `owed`, the writes the server refused at their last try. They are tried again until
     * the budget runs out, then set aside. Absent when there are none.
     */
    readonly refused?: number;
}

/** One zoom level an offline preparation left out, and why it was left. */
interface TileZoomSkip {
    /** What was being prepared — a layer or basemap id, else its tile URL template. */
    source: string;
    /** The zoom level left out. */
    zoom: number;
    /** How many tiles it would have taken — above the per-zoom cap, which is why it went. */
    tiles: number;
}

/**
 * What an offline preparation asked for, and what it left out — kept in the cache manifest so
 * the device can say it later, off-network. Before it, a skipped zoom or a stopped enumeration
 * was only LOGGED, and a console on a device in the field is read by nobody.
 */
export interface TilePreparationTrace {
    /** The download zone the user chose for vector basemaps, or `null` when none was chosen. */
    zone: {
        bounds: { north: number; south: number; east: number; west: number };
        minZoom: number;
        maxZoom: number;
    } | null;
    /** Zoom levels left out because each held too many tiles. */
    skippedZooms: TileZoomSkip[];
    /** `true` when the enumeration stopped at the total tile cap — the rest was never listed. */
    capped: boolean;
    /**
     * What the origin rule refused: one entry per source and origin — `source` names the basemap
     * or the tiled layer (`basemap street`, `layer l1`), `origin` the origin not declared for
     * the preparation. Empty when nothing was refused; absent from a manifest written before
     * 3.15.0, which only logged it.
     */
    refusedOrigins?: Array<{ source: string; origin: string }>;
}

/** Options of `GeoLeaf.Storage.CacheManager.cacheProfile()`. */
export interface CacheProfileOptions {
    /** Called at each step of the download, with a progress tick. */
    onProgress?: (progress: unknown) => void;
    /** The saved selection of what to prepare — layers, basemaps, zone. Absent: everything. */
    selection?: unknown;
}

/** One layer's entity pull, as `cacheProfile()` reports it beside the resource tally. */
export interface CacheProfilePulledLayer {
    readonly layerId: string;
    /** Entities written to the local store. */
    readonly written: number;
    /** True when the pull stopped at its cap: the layer holds more than was fetched. */
    readonly capped: boolean;
    readonly aborted: boolean;
    /** Why nothing was written, or `null`. */
    readonly refused: string | null;
}

/**
 * What `GeoLeaf.Storage.CacheManager.cacheProfile()` resolves with.
 *
 * ⚠️ It does not reject on a failed download: `error` carries the motive, and
 * `failedUrls` what could not be fetched. Every member is optional — a refusal before any
 * request (`error`) carries nothing else.
 *
 * The offline engine and the `GeoLeaf.Storage` façade both read THIS declaration: there is
 * no second copy of it to keep in step.
 */
export interface CacheProfileResult {
    cached?: string[];
    urls?: string[];
    failedUrls?: string[];
    failedDownloads?: string[];
    totalSize?: number;
    duration?: number;
    error?: string;
    profileId?: string;
    /**
     * One entry per layer whose entities were pulled.
     *
     * ⚠️ **Absent, not empty, when nothing declared a source.** A caller can then tell
     * "this profile pulls no entities" from "the pull was attempted and wrote nothing",
     * which is the same distinction the sync report exists for one level down.
     */
    pulledLayers?: CacheProfilePulledLayer[];
    /** What the preparation asked for, and what it left out — kept in the manifest. */
    preparation?: TilePreparationTrace;
    /**
     * True when « Stop » was pressed during this download. What was stored before the stop
     * stays; a pull under way ended at its page and removed nothing.
     */
    cancelled?: boolean;
}

/**
 * Quota regime the origin is running under.
 *
 * ⚠️ **Measured twice on 02/08/2026, and the two readings disagree — deliberately kept
 * both, because the gap IS the finding.**
 *
 * - Headless Chromium, fresh profile: **refused**, quota ~800 MB. The floor.
 * - Real Chrome, same dev origin: **granted**, quota ~10 GB — and `display-mode` was NOT
 *   standalone, so persistence came without installing anything.
 *
 * Chrome grants without prompting on several signals (installed, bookmarked, notification
 * permission, accumulated engagement). A dev origin opened daily satisfies the last one.
 *
 * The consequence for this contract: persistence is **obtainable but never guaranteed**,
 * and it depends on the user's relationship with the ORIGIN — not on any property the
 * application controls. A field device opening a production origin for the first time
 * starts at `bestEffort`. So the engine MUST NOT assume persistence: the per-class
 * eviction rule stays the default, and this value is read back per device rather than
 * inferred.
 */
export type StoragePersistenceRegime = "persistent" | "bestEffort" | "unsupported";

/**
 * The write session, as the one holding the token tells it — read, never renewed.
 *
 * The core does not know it: the token belongs to whoever authenticates the requests — the
 * connector when it manages the session itself, the host when it hands its own token over. So
 * the holder TELLS it, through `GeoLeaf.Sync.registerSessionReader`.
 *
 * - `valid` — a token is held, and its expiry is ahead.
 * - `expired` — a token is held, and its expiry has passed. Whether it can still be renewed is
 *   the server's call, when the network is back.
 * - `absent` — no token: captures made off-network will wait for a sign-in.
 */
export interface WriteSession {
    readonly state: "valid" | "expired" | "absent";
    /** When the token expires, epoch ms — `null` when the holder does not know. */
    readonly expiresAt: number | null;
    /**
     * WHO holds the session — an opaque identifier, stable for one person across their
     * sign-ins on this device, and never shown. Optional: `null` or absent means the holder
     * of the token cannot say, and then nothing is stamped and nothing is held.
     *
     * The core compares it and stores it, nothing more: a capture is stamped with it
     * ({@link OutboxEntry.owner}), and one stamped for somebody else stays queued. It should
     * not be a name or an address — a digest serves as well, and stays in the device's
     * database for as long as the capture waits.
     */
    readonly subject?: string | null;
}

/**
 * "Can I leave?" — the facts a device must be read for before going off-network, in one read.
 *
 * Each fact already had its door (`getSyncReport`, `getSyncStatus`, `getStats`, the cache
 * manifest); two had none — whether the browser keeps this origin's data, which the PWA
 * requested at boot and only logged, and the write session, which only its holder knows.
 * `verdict` says what they mean together:
 *
 * - `notReady` — the device was never prepared (`preparation` is `null`), or a layer that
 *   declares something to pull was never pulled or its last pull failed.
 * - `degraded` — the device can leave, but something will be missing or may go: an unfinished
 *   or stale pull, entries set aside, an origin the browser may evict (`bestEffort` or
 *   `unsupported`), zooms left out of a basemap, resources that failed to download, a write
 *   session absent or expired.
 * - `ready` — none of the above.
 *
 * ⚠️ **A session that is valid now does not make the verdict.** When it will expire is a fact
 * (`session.expiresAt`); whether that falls within the trip is not — nobody here knows how
 * long the trip lasts. And a session that is missing never makes a device `notReady`: no
 * entity leaves the device with it, and the captures wait in the queue for a sign-in.
 */
export interface PreflightReport {
    /** When the check was made, epoch ms. */
    readonly at: number;
    readonly verdict: "ready" | "degraded" | "notReady";
    /** Whether the browser keeps this origin's data — read, never assumed. */
    readonly persistence: StoragePersistenceRegime;
    /** Storage used and available, or `null` when the browser does not say. */
    readonly quota: {
        readonly used: number;
        readonly quota: number;
        readonly percentage: number;
    } | null;
    /** One report per layer that declares something to pull — see {@link LayerSyncReport}. */
    readonly layers: readonly LayerSyncReport[];
    /** The write queue as a whole — see {@link SyncStatus}. */
    readonly queue: SyncStatus;
    /**
     * The last offline preparation, or `null` when the device was never prepared: when it ran,
     * how many resources failed, and what the tile enumeration asked for and left out.
     */
    readonly preparation: {
        readonly cachedAt: number | null;
        readonly failedResources: number;
        readonly tiles: TilePreparationTrace | null;
    } | null;
    /**
     * The write session, as its holder tells it — `null` when nobody does: no reader registered
     * (no connector, or a host token whose holder registered none), or one that failed or did
     * not answer in time. See {@link WriteSession}.
     */
    readonly session: WriteSession | null;
}

/* -------------------------------------------------------------------------- */
/* Replay handlers — the seam both sides read                                  */
/* -------------------------------------------------------------------------- */

/**
 * Shape of an offline sync handler, as registered on `GeoLeaf.Sync`.
 *
 * All members are optional: the engine guards every call (`handler.processSyncQueue?.()`),
 * so a partially-implemented handler is safe. A data plugin that owns an offline flow
 * pushes its handler at its own `entry.ts` — the core never imports a plugin, which is
 * what keeps `no-plugin-in-core` true once the engine lives in-core.
 *
 * 🛑 **It lives in the CONTRACT because it had two declarations, and they lied in
 * concert** (compteur C4, soldé par 4.9). `kernel/shared/sync-handler-seam.ts` held one
 * and `offline-ui/src/core/sync-seam.ts` the other; both typed `restoreBackup(backupId:
 * string)` while the `sync_backups` store is `autoIncrement`, so its keys are numeric.
 * The typecheck was green on both sides for a call that never found anything. Two
 * declarations of one contract do not drift apart loudly — they agree, and are both
 * wrong. The plugin now reads this type through the `types`-only subpath
 * `@geoleaf/core/contracts/sync.contract.js`: erased at build, no runtime coupling.
 */
export interface SyncHandler {
    /** Pending-operation summary (counts by kind). */
    getSyncSummary?(): Promise<{ total: number; add: number; update: number; delete: number }>;
    /** Replay the whole pending queue. */
    processSyncQueue?(): Promise<{ synced?: number; failed?: number; skipped?: number }>;
    /**
    /* 🛑 `restoreBackup?()` is REMOVED from the contract, together with the whole backup
     * chain: no writer left, a motive false on the mechanism (the store lived in the very
     * database an origin purge destroys), and a role covered twice — by the contractual
     * ban on destroying an outbox entry, and by `offline-ui`'s JSON export, which leaves
     * the browser. */
    /** One-shot sync trigger. */
    sync?(): Promise<unknown>;
    [key: string]: unknown;
}
