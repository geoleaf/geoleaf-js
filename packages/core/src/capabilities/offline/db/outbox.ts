/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Outbox Module — the write queue, with the key-collision fix IN THE KEY.
 *
 * Implements {@link OutboxEntry} of `contracts/sync.contract.ts`. It **replaced**
 * `sync_queue`, which is gone: both producers were rewired first, then the store was removed
 * with its 691 LOC.
 *
 * ⚠️ This sentence carried a future tense over a finished fact until 08/08/2026, and it
 * attributed the retirement to the wrong lot twice. The prose below is kept in the past
 * tense on purpose; `sync_queue` is described here only because the key design below cannot be
 * justified without it.
 *
 * 🛑 WHY THE KEY IS `seq` AND NOT `id` — this is the whole point of doing it now.
 *
 * `sync_queue` mints `sync_<ms>_<random>` as its PRIMARY key. `getAll()` returns primary-key
 * order, so at equal millisecond it is `Math.random()` that decides the replay order. The
 * sort that was supposed to fix it — `results.sort((a,b) => a.timestamp - b.timestamp)` — is
 * STABLE since ES2019, so it faithfully TRANSPORTS that random order instead of correcting
 * it. Three writes in the same millisecond come back reversed; reproduced in
 * `e2e/fixtures/offline/db-v3-dump.json`, which asserts `[3,2,1]` for a `[1,2,3]` capture.
 *
 * `autoIncrement` puts the generator INSIDE the database. Its monotonicity is that of
 * transaction commit order — the only clock two tabs share. A JS counter does not have it; a
 * timestamp does not have it at millisecond resolution; a random suffix never had it.
 *
 * ⚠️ THE CONSEQUENCE IS THAT THERE IS NO SORT HERE. Not a better sort — none. `getAll()`
 * already returns insertion order, and `index("state").getAll(s)` returns insertion order
 * within a state. A sort would be a second ordering authority, i.e. the defect's own shape.
 *
 * ⚠️ AND A SECOND DEFECT DIES WITH IT. On `keyPath: "id"`, two entries sharing an id
 * OVERWROTE each other silently — a capture vanished. Here `id` is a UNIQUE index, so the
 * collision THROWS. A loud failure instead of a disappearance.
 *
 * ⚠️ `seq` is deliberately NOT in `OutboxEntry`: the contract describes the ENTRY, not the
 * key. It is a storage detail, and putting it in a public surface for the sake of persistence
 * would widen that surface for nothing.
 *
 * @version 3.0.0
 */

import { Log } from "../../../utils/log/index.js";
import type {
    OutboxEntry,
    QuarantineReason,
    VersionMarker,
} from "../../../contracts/sync.contract.js";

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
 * Whether an entry was left on the wire by a session that ended: `inFlight`, and older than any
 * request of ours can be.
 *
 * One rule for the pass that takes such an entry back and for {@link OutboxDBInstance.countDue},
 * which wakes that pass: apart, the pass was never woken for an entry it alone would have taken.
 *
 * @param entry - The queue entry.
 * @param now - The clock it is judged against.
 */
export function isAbandonedInFlight(
    entry: Pick<OutboxEntry, "state" | "inFlightAt">,
    now: number
): boolean {
    // An entry stamped by no writer predates this field, hence a previous session: reading its
    // absence as "just departed" would keep stuck exactly the entries this rule exists to free.
    return entry.state === "inFlight" && now - (entry.inFlightAt ?? 0) >= IN_FLIGHT_GRACE_MS;
}

/**
 * An {@link OutboxEntry} as stored, i.e. carrying the key the database minted.
 *
 * ⚠️ NOT exported, deliberately: `seq` is a persistence detail, and the only
 * consumer is `OutboxDBInstance` below. Exporting it would make it a
 * `check-orphan-exports` orphan — whose baseline can only SHRINK — to widen a public
 * surface with no reader.
 */
interface StoredOutboxEntry extends OutboxEntry {
    /** Monotonic, database-minted. The replay order, and nothing else. */
    readonly seq: number;
}

/** Public API of the outbox store. */
export interface OutboxDBInstance {
    /** Appends an entry. `seq` is minted here; any `seq` on the argument is ignored. */
    append(entry: OutboxEntry): Promise<number>;
    /** Every entry, in INSERTION order. */
    list(): Promise<StoredOutboxEntry[]>;
    /** Entries in one state, in insertion order within that state. */
    listByState(state: string): Promise<StoredOutboxEntry[]>;
    /** Looks an entry up by its contract id (unique index). */
    getById(id: string): Promise<StoredOutboxEntry | null>;
    /** Entries touching one entity — coalescence (3.10) and join to `features`. */
    listByEntity(layerId: string, localId: string): Promise<StoredOutboxEntry[]>;
    /**
     * Changes an entry's state, and — when `patch` is given — its attempt counter and
     * quarantine motive, in the SAME transaction.
     *
     * ⚠️ **`patch` exists because a quarantine state without a motive says nothing**:
     * the contract declares `quarantine?: QuarantineReason` on the entry, and until
     * now no path could write it. Writing the state first then the motive would have
     * opened a window where the entry is set aside with nobody knowing why.
     */
    updateState(
        id: string,
        state: string,
        patch?: {
            attempts?: number;
            quarantine?: QuarantineReason | null;
            /** HTTP status of the refusal. `null` erases it on requeue. */
            quarantineStatus?: number | null;
            /**
             * When the entry went on the wire. Written WITH the `inFlight` state, never
             * after: a state saying "in flight" without the date that dates it is exactly
             * the entry no reclaim can tell from one another tab is sending.
             */
            inFlightAt?: number | null;
            /** Earliest replay date. `0` or `null` makes the entry replayable now. */
            nextAttemptAt?: number | null;
            /**
             * The marker the entry's filter is built from. Moved when the write it was
             * stacked behind returned a new one (`push-engine.ts#rebaseFollowers`).
             */
            baseVersion?: VersionMarker | null;
        }
    ): Promise<void>;
    remove(id: string): Promise<void>;
    count(): Promise<number>;
    /**
     * How many entries are replayable RIGHT NOW — `pending` or `failed`, and past their
     * retry delay, or left on the wire by a session that ended ({@link isAbandonedInFlight}).
     *
     * 🛑 **`count()` cannot answer this question, and using it would be worse than not
     * asking.** It counts everything the store holds, `quarantined` included — an entry
     * that is by definition NOT replayable. A periodic trigger reading `count()` would
     * therefore wake the device forever after the first quarantine, on a queue nothing
     * can move. And it ignores `nextAttemptAt`, so it also wakes for entries the drain
     * would walk straight past.
     *
     * @param now - The clock the deferral is judged against, passed in so the caller
     *   holds ONE reading for its whole decision.
     */
    countDue(now: number): Promise<number>;
}

const STORE = "outbox";

/** Whether a pass would take the entry now: replayable and not deferred, or cut off while leaving. */
function _isDue(entry: StoredOutboxEntry, now: number): boolean {
    if (entry.state === "inFlight") return isAbandonedInFlight(entry, now);
    return (entry.nextAttemptAt ?? 0) <= now;
}

/**
 * Initialises the outbox module.
 * @param db - An open IndexedDB connection.
 * @returns The module's public API.
 * @throws When `db` is missing.
 * @example
 * const outbox = DBOutbox.init(db);
 * await outbox.append({ id: "op-1", kind: "create", layerId: "poi", localId: "l1",
 *                       baseVersion: null, state: "pending", attempts: 0, createdAt: Date.now() });
 */
function init(db: IDBDatabase): OutboxDBInstance {
    if (!db) {
        throw new Error("[DB.Outbox] Database instance is required");
    }

    const read = <T>(fn: (store: IDBObjectStore) => IDBRequest, map: (r: unknown) => T) =>
        new Promise<T>((resolve, reject) => {
            const tx = db.transaction([STORE], "readonly");
            const req = fn(tx.objectStore(STORE));
            req.onsuccess = () => resolve(map(req.result));
            req.onerror = () => reject(new Error(`[DB.Outbox] read failed: ${req.error}`));
        });

    const byId = (store: IDBObjectStore, id: string) => store.index("id").get(id);

    return {
        append(entry) {
            return new Promise<number>((resolve, reject) => {
                const tx = db.transaction([STORE], "readwrite");
                // `seq` is stripped if a caller supplied one: the store is the sole minter,
                // exactly as `SyncDB` is the sole minter of a `sync_queue` id.
                const { ...rest } = entry as OutboxEntry & { seq?: number };
                delete (rest as { seq?: number }).seq;
                const req = tx.objectStore(STORE).add(rest);
                req.onsuccess = () => resolve(req.result as number);
                req.onerror = () =>
                    reject(new Error(`[DB.Outbox] append failed: ${req.error?.name}`));
            });
        },

        list() {
            return read(
                (store) => store.getAll(),
                (r) => (r as StoredOutboxEntry[]) ?? []
            );
        },

        listByState(state) {
            return read(
                (store) => store.index("state").getAll(state),
                (r) => (r as StoredOutboxEntry[]) ?? []
            );
        },

        getById(id) {
            return read(
                (store) => byId(store, id),
                (r) => (r === undefined ? null : (r as StoredOutboxEntry))
            );
        },

        listByEntity(layerId, localId) {
            return read(
                (store) => store.index("localId").getAll([layerId, localId]),
                (r) => (r as StoredOutboxEntry[]) ?? []
            );
        },

        updateState(id, state, patch) {
            return new Promise<void>((resolve, reject) => {
                const tx = db.transaction([STORE], "readwrite");
                const store = tx.objectStore(STORE);
                const req = byId(store, id);
                req.onsuccess = () => {
                    const found = req.result as StoredOutboxEntry | undefined;
                    if (!found) {
                        reject(new Error(`[DB.Outbox] no entry with id "${id}"`));
                        return;
                    }
                    // `put` on the SAME `seq` — the replay order never moves because a state
                    // changed. A `failed` that is requeued keeps its place in the queue.
                    store.put({ ...found, state, ...(patch ?? {}) });
                };
                req.onerror = () => reject(new Error(`[DB.Outbox] lookup failed: ${req.error}`));
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(new Error(`[DB.Outbox] updateState failed: ${tx.error}`));
            });
        },

        remove(id) {
            return new Promise<void>((resolve, reject) => {
                const tx = db.transaction([STORE], "readwrite");
                const store = tx.objectStore(STORE);
                const req = byId(store, id);
                req.onsuccess = () => {
                    const found = req.result as StoredOutboxEntry | undefined;
                    if (found) store.delete(found.seq);
                };
                req.onerror = () => reject(new Error(`[DB.Outbox] lookup failed: ${req.error}`));
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(new Error(`[DB.Outbox] remove failed: ${tx.error}`));
            });
        },

        count() {
            return read(
                (store) => store.count(),
                (r) => (r as number) ?? 0
            );
        },

        countDue(now) {
            // Index reads and a filter rather than a full scan: the replayable states are
            // the two the drain replays and the one it takes back, and the store's `state`
            // index already separates them. `getAll` on the index yields the rows, which is what the
            // deferral needs — a `count()` on the index would answer without
            // `nextAttemptAt`, i.e. the very approximation this method exists to refuse.
            return Promise.all([
                this.listByState("pending"),
                this.listByState("failed"),
                this.listByState("inFlight"),
            ]).then((byState) => byState.flat().filter((entry) => _isDue(entry, now)).length);
        },
    };
}

Log.debug("[DB.Outbox] Module loaded");

/** Registry entry consumed by `db-modules-registry.ts`. */
export const DBOutbox = { init };
