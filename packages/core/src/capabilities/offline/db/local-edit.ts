/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Local Edit Module — the optimistic write, and the `outbox`'s only writer.
 *
 * 🛑 **WHY A MODULE OF ITS OWN, AND NOT A METHOD OF `features.ts` OR `outbox.ts`.** The
 * invariant this exists to hold is **cross-store**: a capture must land in `features`
 * **and** in the `outbox`, or in neither. Written inside one of the two modules, the
 * operation would open two successive transactions — and a crash between them would
 * leave either a capture nothing will push, or a push that will find no entity. Both
 * are silent losses, the very class the contract's property 1 forbids. A cross-store
 * invariant can live in no store.
 *
 * ## Coalescing — and why it is trivial here
 *
 * ⚠️ **The outbox entry does NOT carry the payload.** It references `localId`, and
 * nothing else (contract: "It references `localId` and never `serverId`"). The payload
 * is **always** the current `features` record. Direct consequence: merging two
 * successive edits requires no data merge — it suffices not to stack a second entry.
 * That shape is what makes replay idempotent.
 *
 * | Already queued    | New edit         | Result                                               |
 * | ----------------- | ---------------- | ---------------------------------------------------- |
 * | `create`          | `update`         | stays `create` — it will push the freshest state     |
 * | `update`          | `update`         | stays `update`, a single entry                       |
 * | `create`          | `delete`         | **CANCELLATION** — both disappear                    |
 * | `update`          | `delete`         | becomes `delete`                                     |
 * | none              | any              | a new entry                                          |
 *
 * 🛑 **Two people's work never merges.** The payload being the one `features` record, an edit
 * made over somebody else's waiting capture would leave under THEIR name with this person's
 * values, and a deletion would cancel a creation that is not theirs. While a capture of the
 * entity is HELD for somebody else (`session-rule.ts`), nothing is written and the tally says so
 * (`heldByAnother`): the edit waits for that capture to leave, or to be discarded.
 *
 * A capture of somebody else that is SET ASIDE blocks nothing: no session sends it, so waiting for
 * it would close the entity for good. The edit is stacked beside it as its own entry, and the
 * entry set aside takes with it the entity as its author left it (`OutboxEntry.ownFeature`): put
 * back in the queue, it sends that, never the other person's values.
 *
 * 🛑 **Cancellation ALSO erases the `features` record.** An entity created offline then
 * deleted offline never existed server-side: keeping its trace would produce a
 * `DELETE` on an identity the server never saw.
 *
 * ⚠️ **`inFlight` and `quarantined` NEVER coalesce.** The first is mid-push — merging
 * it would make what goes on the wire diverge from what the queue believes it sent.
 * The second is set aside deliberately and **stays visible**: merging it would erase
 * it. `pending` and `failed` coalesce, because `failed` is not terminal (contract).
 *
 * @version 1.0.0
 */

import { Log } from "../../../utils/log/index.js";
import { SessionReaderContract } from "../../../kernel/shared/session-reader-seam.js";
import { belongsToActiveProfile, coreActiveProfileId } from "../config-seam.js";
import { isHeldForAnother } from "../session-rule.js";
import { editedMark } from "./device-record.js";
import type {
    FeatureRecord,
    OutboxEntry,
    SyncOperationKind,
    VersionMarker,
} from "../../../contracts/sync.contract.js";

const FEATURES = "features";
const OUTBOX = "outbox";

/** States an entry can still be merged from — see the header banner. */
const COALESCIBLE = new Set(["pending", "failed"]);

/** A local edit, as the seam receives it. */
export interface LocalEditInput {
    readonly layerId: string;
    /**
     * The entity's identity: a store key, or — for an existing entity — the server identity
     * the map shows. It is resolved to the key before anything is read (`resolveEntity`).
     */
    readonly localId: string;
    readonly kind: SyncOperationKind;
    /**
     * What the edit brings. It is merged over the stored entity (`mergeEdit`): its
     * `properties` override the stored ones key by key, and an absent geometry keeps the
     * stored one — a partial entity never erases what it does not carry.
     */
    readonly feature?: unknown;
    /** Marker the edit is based on, forwarded to the push to make the conflict detectable. */
    readonly baseVersion?: VersionMarker | null;
}

/** What the optimistic write really did. */
export interface LocalEditTally {
    /** The key the edit landed on, once resolved — which the caller may not have named. */
    readonly localId: string;
    /** Identifier of the outbox entry carrying this edit, or `null` when cancelled. */
    readonly entryId: string | null;
    /** True when a NEW entry was stacked. False when the edit merged. */
    readonly queued: boolean;
    /** Identifier of the entry that absorbed this edit, if any. */
    readonly coalescedInto: string | null;
    /** True when a pending `create` and a `delete` cancelled each other. */
    readonly annulled: boolean;
    /** `true` when NOTHING was written: a capture of this entity made by somebody else waits. */
    readonly heldByAnother?: true;
}

/** Public surface of the module. */
export interface LocalEditDBInstance {
    /** Applies an edit locally AND enqueues it, in ONE transaction. */
    applyLocalEdit(input: LocalEditInput): Promise<LocalEditTally>;
    /** What the queue says of one layer's entities, for the active profile ({@link LayerQueueView}). */
    layerQueueView(layerId: string): Promise<LayerQueueView>;
}

/**
 * What the queue says of one layer's entities, read for the ACTIVE profile.
 *
 * 🛑 The `features` store is shared by every profile of the origin; the queue is what knows whose
 * work an entity carries (`OutboxEntry.profileId`). An entry without a profile — written before
 * 3.18.0 — belongs to every profile, as it does for the drain.
 */
export interface LayerQueueView {
    /** Entities this profile deleted and has not yet pushed — hidden from the layer. */
    readonly deleted: ReadonlySet<string>;
    /**
     * Entities carrying ANOTHER profile's queued work and none of this one's — their stored
     * state is that other profile's edit, not something this profile may draw.
     */
    readonly foreign: ReadonlySet<string>;
}

/**
 * Monotonic id-minting counter — the part the clock cannot provide.
 *
 * 🛑 **`Date.now()` ALONE IS NOT ENOUGH, and the UNIQUE index proved it.** The first
 * draft composed `kind:layerId:localId:now`, asserting that entity plus instant were
 * "already unique together for a single-threaded writer". False: `Date.now()` has
 * millisecond resolution, and two edits of the same entity within the same
 * millisecond mint the SAME identifier. The collision made the transaction THROW —
 * the intended behaviour (a collision throws instead of silently overwriting), but on
 * a perfectly legitimate case. The defect only appeared under the full suite, fast
 * enough for two calls to land in the same millisecond.
 */
let _mintCounter = 0;

/**
 * Outbox entry identifier — monotonic by construction, never random.
 *
 * ⚠️ No `Math.random()`: the `id` index is **unique**, so a collision throws. A
 * randomly-drawn identifier would make that guard probabilistic instead of making it
 * unnecessary. The counter, by contrast, cannot collide in a single-threaded context.
 *
 * @param input - The edit in progress.
 * @param now - Timestamp of the edit.
 * @returns A unique identifier, stable and readable in logs.
 */
function mintEntryId(input: LocalEditInput, now: number): string {
    _mintCounter += 1;
    return `${input.kind}:${input.layerId}:${input.localId}:${now}-${_mintCounter}`;
}

/**
 * Puts the absorbing entry back at the start of its budget.
 *
 * 🛑 **A NEW EDIT IS A NEW INTENTION, NOT A REPLAY.** The entry that absorbs a fresh
 * edit used to keep the `attempts` its previous failures had spent: an operator who
 * corrected their capture saw it set aside one attempt later, for failures that PREDATE
 * the correction — and that the correction may well have fixed. The deferral goes with
 * it, for the same reason: the delay belonged to the failure, not to the entry. So does the refusal a server
 * gave the former payload.
 *
 * ⚠️ **The SAME `seq` is rewritten** (the object comes from the index, key included), so
 * the replay order does not move because a state changed — the invariant `updateState`
 * holds. And `inFlight` never coalesces (`COALESCIBLE`), so this can never re-arm an
 * entry that is on the wire.
 *
 * @param outbox - The queue store, inside the caller's transaction.
 * @param absorber - The mergeable entry the edit lands on.
 */
function _rearmAbsorber(outbox: IDBObjectStore, absorber: OutboxEntry & { seq: number }): void {
    const spent = absorber.state !== "pending" || (absorber.attempts ?? 0) > 0;
    if (!spent && !absorber.nextAttemptAt && absorber.ownFeature === undefined) return;
    // `ownFeature` goes too: the record now holds what this entry must send.
    const { quarantineStatus: _refusal, ownFeature: _former, ...kept } = absorber;
    outbox.put({ ...kept, state: "pending", attempts: 0, nextAttemptAt: 0 });
}

/** Key prefix the pull gives a record known only by its server identity (`pull/layer-pull.ts`). */
export const SERVER_KEY_PREFIX = "srv:";

/** Key prefix of a client identity (`write/local-edit-api.ts`). */
export const CLIENT_KEY_PREFIX = "loc:";

/**
 * Resolves the identity an edit names to the key the store holds the entity under.
 *
 * 🛑 **THE EDITOR NEVER KNEW THE STORE'S KEYS.** It names an existing entity by the id the
 * map shows — `properties.id`, the SERVER identity — while the pull keys a record under
 * `properties.local_id` or `srv:<id>`. An update addressed to `42` found nothing, a second
 * record was written with `serverId: null`, and the push went out as `?id=eq.null`. With
 * the offline engine present every write is queued, so this missed the row for EVERY
 * modification and deletion of an existing entity, pulled or not.
 *
 * Three answers, in order:
 *  1. a record under that very key — the identity already was a store key;
 *  2. a record of the SAME layer whose `serverId` is that identity — a pulled entity;
 *  3. nothing: the key is kept as it is for a client identity; any other identity is a
 *     server one this device never pulled, and the record goes under `srv:<id>`, the key
 *     the pull would give it.
 *
 * ⚠️ A `create` is never resolved: its identity is minted or given, not looked up.
 *
 * @param features - The entity store, inside the caller's transaction.
 * @param input - The edit in progress.
 * @param done - Receives the resolved key and the record already held under it.
 */
function resolveEntity(
    features: IDBObjectStore,
    input: LocalEditInput,
    done: (localId: string, current: FeatureRecord | undefined) => void
): void {
    const direct = features.get([input.layerId, input.localId]);
    direct.onsuccess = () => {
        const found = direct.result as FeatureRecord | undefined;
        if (found || input.kind === "create") {
            done(input.localId, found);
            return;
        }
        const twins = features.index("serverId").getAll(input.localId);
        twins.onsuccess = () => {
            const records = (twins.result as FeatureRecord[] | undefined) ?? [];
            const pulled = records.find((record) => record.layerId === input.layerId);
            if (pulled) done(pulled.localId, pulled);
            else if (isKeyed(input.localId)) done(input.localId, undefined);
            else done(`${SERVER_KEY_PREFIX}${input.localId}`, undefined);
        };
    };
}

/** True when an identity already carries one of the store's key prefixes. */
function isKeyed(localId: string): boolean {
    return localId.startsWith(CLIENT_KEY_PREFIX) || localId.startsWith(SERVER_KEY_PREFIX);
}

/**
 * The server identity a record carries after an edit.
 *
 * ⚠️ **Derived from the KEY only when nothing else can name the row.** A record already
 * identified keeps its identity; an entity whose `create` is still in the queue has no row
 * yet, whatever its key says; a client key never names a row. Past those, the key IS the
 * server identity: `srv:<id>`, or a bare id written by a queue that predates the resolution
 * above — such a record carried `serverId: null` and could never reach its row.
 *
 * @param localId - The resolved key.
 * @param current - The record already held under it.
 * @param createQueued - Whether a `create` for this entity is in the queue, in any state, or is
 *   the edit being written.
 * @returns The server identity, or `null` when there is none yet.
 */
function serverIdentity(
    localId: string,
    current: FeatureRecord | undefined,
    createQueued: boolean
): string | null {
    if (current?.serverId != null) return current.serverId;
    if (createQueued || localId.startsWith(CLIENT_KEY_PREFIX)) return null;
    return localId.startsWith(SERVER_KEY_PREFIX)
        ? localId.slice(SERVER_KEY_PREFIX.length)
        : localId;
}

/** True for a non-null, non-array object — the only shape a merge can read keys from. */
function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * What an edit brings, without the CLIENT key it may carry as an attribute.
 *
 * 🛑 **THE IDENTITY TRAVELS AS THE KEY, NEVER AS AN ATTRIBUTE.** A layer holds an entity created
 * on the device under its client key (`features.ts#presentRecordFeature`), in `id` and
 * `properties.id` — the only way the map, the store's lookups and a later edit can name it. An
 * edit of that entity sends its properties back, the key with them: stored as an attribute, it
 * would leave for the server as `id: "loc:…"` on any layer that declares no property whitelist
 * (`write/push-engine.ts`, `buildCollectionBody`), and the key is already sent, as the client
 * identity, where it belongs.
 *
 * ⚠️ **Compared with the RESOLVED key, and only a client one.** An entity the server named is
 * addressed by its server id — `PT-42`, resolved to `srv:PT-42` — and its `properties.id` IS
 * that server id: an attribute the server gave it, which must stay. Compared with the edit's
 * raw identity instead, it would be removed, and the stored entity would come back id-less.
 *
 * @param incoming - What the edit brings, if anything.
 * @param key - The key the store resolved the edit's identity to.
 * @returns `incoming` itself when it carries no client key; otherwise a copy without it.
 */
function withoutClientKey(incoming: unknown, key: string): unknown {
    if (!key.startsWith(CLIENT_KEY_PREFIX) || !isRecord(incoming)) return incoming;
    const props = isRecord(incoming.properties) ? incoming.properties : null;
    const keyInProps = props !== null && props.id === key;
    if (incoming.id !== key && !keyInProps) return incoming;
    const { id, ...rest } = incoming;
    const stripped: Record<string, unknown> = id === key ? rest : { ...rest, id };
    if (keyInProps) {
        const { id: _key, ...attributes } = props;
        stripped.properties = attributes;
    }
    return stripped;
}

/**
 * The entity an edit leaves behind: what the edit brings, over what the store already holds.
 *
 * 🛑 **A PARTIAL ENTITY USED TO REPLACE THE WHOLE ONE.** The rule "an edit does not destroy
 * what it does not bring" held only when the edit brought NO entity at all. The photo
 * reconciliation brings one that carries a single attribute — the URL the upload answered —
 * and it replaced the stored entity: position and every other attribute gone from the device,
 * and, while the create was still queued, a create sent with nothing but that URL.
 *
 * `properties` merge key by key: what the edit names wins, an explicit `null` included (a
 * cleared attribute); what it does not name stays. The geometry is kept when the edit carries
 * none (`undefined`); an explicit `null` is a value, and replaces it. Every other member of the
 * edit (`type`, `id`…) overrides the stored one.
 *
 * ⚠️ Object spread, never assignment through a computed key: a stored `__proto__` becomes an
 * own data property of the copy and never reaches a prototype.
 *
 * @param current - The entity already held, if any.
 * @param incoming - What the edit brings, if anything.
 * @returns The merged entity — `current` when the edit brings nothing, `incoming` when there is
 *   nothing to merge it over.
 */
export function mergeEdit(current: unknown, incoming: unknown): unknown {
    if (incoming === undefined) return current;
    if (!isRecord(current) || !isRecord(incoming)) return incoming;
    const merged: Record<string, unknown> = { ...current, ...incoming };
    if (incoming.geometry === undefined) merged.geometry = current.geometry;
    if (isRecord(current.properties) && isRecord(incoming.properties)) {
        merged.properties = { ...current.properties, ...incoming.properties };
    } else if (incoming.properties === undefined) {
        merged.properties = current.properties;
    }
    return merged;
}

/**
 * Leaves each set-aside capture of somebody else with the entity as its author left it.
 *
 * The queue carries no payload, so the edit about to be written would otherwise become what that
 * capture sends the day it is put back in the queue, under its author's name. Written once: a
 * second edit by the same newcomer finds it there.
 *
 * @param outbox - The queue store, inside the caller's transaction.
 * @param entries - Everything the queue holds for this entity.
 * @param edit - The entity `before` the edit, `undefined` when none is held, and the `owner` who
 *   makes it, `null` when nobody could be named.
 */
function keepOwnFeature(
    outbox: IDBObjectStore,
    entries: readonly (OutboxEntry & { seq: number })[],
    { before, owner }: { readonly before: unknown; readonly owner: string | null }
): void {
    if (owner === null || before === undefined) return;
    for (const entry of entries) {
        const isTheirs = entry.owner !== undefined && entry.owner !== owner;
        if (!isTheirs || entry.state !== "quarantined" || entry.ownFeature !== undefined) continue;
        outbox.put({ ...entry, ownFeature: before });
    }
}

/** The two stores an edit lands in, inside one transaction. */
interface EditStores {
    readonly features: IDBObjectStore;
    readonly outbox: IDBObjectStore;
}

/**
 * Writes the entity and its queue entry — the body of one optimistic write.
 *
 * Split from `applyLocalEdit` for the function-length ceiling, and the cut is where the
 * identity stops being a question: everything here works on the key `resolveEntity` settled
 * and on the entries already queued for it.
 *
 * @param stores - The two stores, inside the caller's transaction.
 * @param input - The edit, carrying the resolved key.
 * @param current - The record already held under that key, if any.
 * @param entries - Everything the queue holds for this entity, whatever its state.
 * @param now - One timestamp for the whole write.
 * @param owner - Who makes the edit, as the session reader named them before the transaction
 *   opened — `null` when nobody could be named, and then the entry carries no owner.
 * @returns What the write really did.
 */
function landEdit(
    stores: EditStores,
    input: LocalEditInput,
    current: FeatureRecord | undefined,
    entries: readonly (OutboxEntry & { seq: number })[],
    now: number,
    owner: string | null
): LocalEditTally {
    const { features, outbox } = stores;
    const tally: LocalEditTally = {
        localId: input.localId,
        entryId: null,
        queued: false,
        coalescedInto: null,
        annulled: false,
    };
    if (entries.some((e) => isHeldForAnother(e, owner))) return { ...tally, heldByAnother: true };
    // ⚠️ Only an entry of the ACTIVE profile absorbs this edit: merged into another
    // profile's entry, the edit would leave under that profile, towards its target.
    const mergeable = entries.filter((e) => COALESCIBLE.has(e.state) && belongsToActiveProfile(e));
    const pendingCreate = mergeable.find((e) => e.kind === "create");

    // CANCELLATION — created then deleted offline: the server never saw it.
    if (input.kind === "delete" && pendingCreate) {
        for (const entry of mergeable) outbox.delete(entry.seq);
        features.delete([input.layerId, input.localId]);
        return { ...tally, annulled: true };
    }

    // The entity record. A `delete` KEEPS its own: it is the only place the `serverId`
    // lives, and the push needs it to know WHAT to delete — the outbox entry carries only
    // the `localId`.
    const device = editedMark(input.layerId, current);
    const record: FeatureRecord = {
        layerId: input.layerId,
        localId: input.localId,
        // ⚠️ The create being written counts: the queue is read BEFORE it lands, and a create
        // under a bare key the host chose (`host-42`) took that key for a server identity.
        serverId: serverIdentity(
            input.localId,
            current,
            input.kind === "create" || entries.some((e) => e.kind === "create")
        ),
        syncState: "pending",
        updatedAt: now,
        version: input.baseVersion !== undefined ? input.baseVersion : (current?.version ?? null),
        // 🛑 A PARTIAL EDIT DOES NOT DESTROY WHAT IT DOES NOT BRING. An attribute
        // modification does not necessarily resend the geometry — measured:
        // `updateExistingPoi` logs "missing geometry" and enqueues anyway — and the photo
        // reconciliation sends one attribute and nothing else. Both are merged over the
        // stored entity rather than written in its place (`mergeEdit`).
        feature: mergeEdit(current?.feature, withoutClientKey(input.feature, input.localId)),
        // Nothing served this entity to the store: the record says so (`device-record.ts`).
        ...(device ? { device } : {}),
    };
    features.put(record);
    keepOwnFeature(outbox, entries, { before: current?.feature, owner });

    // A mergeable entry makes stacking unnecessary — the payload being the record, it is
    // already up to date.
    const absorber =
        input.kind === "delete" ? mergeable.find((e) => e.kind === "delete") : mergeable[0];
    if (absorber) {
        _rearmAbsorber(outbox, absorber);
        return { ...tally, entryId: absorber.id, coalescedInto: absorber.id };
    }

    // A `delete` following a pending `update` REPLACES that update: pushing a modification
    // then a deletion is work for nothing, and the modification can fail on an entity about
    // to vanish.
    if (input.kind === "delete") {
        for (const entry of mergeable) outbox.delete(entry.seq);
    }

    const profileId = coreActiveProfileId();
    const entry: OutboxEntry = {
        id: mintEntryId(input, now),
        kind: input.kind,
        layerId: input.layerId,
        localId: input.localId,
        baseVersion: record.version,
        state: "pending",
        attempts: 0,
        createdAt: now,
        // The profile is stamped at capture: the drain resolves the target from the
        // active profile, so it must know whose edit this is (`OutboxEntry.profileId`).
        ...(profileId !== null ? { profileId } : {}),
        // Whose capture this is, when the holder of the session can be named: the drain
        // sends it under that same subject only (`OutboxEntry.owner`).
        ...(owner !== null ? { owner } : {}),
    };
    outbox.add(entry);
    return { ...tally, entryId: entry.id, queued: true };
}

/**
 * Initialises the optimistic-write module.
 *
 * @param db - An open IndexedDB connection.
 * @returns The module's public surface.
 * @throws When `db` is absent.
 * @example
 * const edits = DBLocalEdit.init(db);
 * await edits.applyLocalEdit({ layerId: "sites", localId: "l1", kind: "update", feature });
 */
function init(db: IDBDatabase): LocalEditDBInstance {
    if (!db) {
        throw new Error("[DB.LocalEdit] Database instance is required");
    }

    return {
        async applyLocalEdit(request) {
            // 🛑 Asked BEFORE the transaction opens, never inside it: an IndexedDB transaction
            // commits as soon as the task that opened it yields without a pending request, so
            // awaiting the reader in its midst would close it under the writes that follow.
            const owner = await SessionReaderContract.subject();
            return new Promise<LocalEditTally>((resolve, reject) => {
                const now = Date.now();
                const tx = db.transaction([FEATURES, OUTBOX], "readwrite");
                const features = tx.objectStore(FEATURES);
                const outbox = tx.objectStore(OUTBOX);

                let tally: LocalEditTally = {
                    localId: request.localId,
                    entryId: null,
                    queued: false,
                    coalescedInto: null,
                    annulled: false,
                };

                tx.oncomplete = () => resolve(tally);
                tx.onerror = () => reject(new Error(`[DB.LocalEdit] failed: ${tx.error}`));
                tx.onabort = () => reject(new Error(`[DB.LocalEdit] aborted: ${tx.error}`));

                // The key the entity is held under — settled BEFORE anything is read by key.
                resolveEntity(features, request, (localId, current) => {
                    const input: LocalEditInput = { ...request, localId };
                    // What is already queued for THIS entity — the composite index laid down
                    // for exactly this, and the reason coalescing could not live on
                    // `sync_queue` (there it would have required inferring identity from
                    // vocabulary).
                    const queued = outbox.index("localId").getAll([input.layerId, localId]);
                    queued.onsuccess = () => {
                        const entries = (queued.result as (OutboxEntry & { seq: number })[]) ?? [];
                        tally = landEdit({ features, outbox }, input, current, entries, now, owner);
                    };
                });
            });
        },

        layerQueueView(layerId) {
            return new Promise<LayerQueueView>((resolve, reject) => {
                const tx = db.transaction([OUTBOX], "readonly");
                const req = tx.objectStore(OUTBOX).getAll();
                req.onerror = () => reject(new Error(`[DB.LocalEdit] read failed: ${req.error}`));
                req.onsuccess = () => {
                    const entries = ((req.result as OutboxEntry[]) ?? []).filter(
                        (e) => e.layerId === layerId
                    );
                    resolve(queueViewOf(entries));
                };
            });
        },
    };
}

/**
 * Splits one layer's queued entries into what the active profile hides and what it must not draw.
 *
 * A deletion set aside (`quarantined`) is not hidden: the contract keeps a set-aside entry
 * visible. An entity is `foreign` only when no entry of the active profile claims it — an entity
 * both profiles edited is this profile's too, and stays drawn.
 *
 * @param entries - The layer's queued entries, every state and every profile.
 * @returns The two sets, by `localId`.
 */
function queueViewOf(entries: readonly OutboxEntry[]): LayerQueueView {
    const deleted = new Set<string>();
    const own = new Set<string>();
    const other = new Set<string>();
    for (const e of entries) {
        if (!belongsToActiveProfile(e)) {
            other.add(e.localId);
            continue;
        }
        own.add(e.localId);
        if (e.kind === "delete" && e.state !== "quarantined") deleted.add(e.localId);
    }
    const foreign = new Set([...other].filter((id) => !own.has(id)));
    return { deleted, foreign };
}

Log.debug("[DB.LocalEdit] Module loaded");

/** Registry entry consumed by `db-modules-registry.ts`. */
export const DBLocalEdit = { init };
