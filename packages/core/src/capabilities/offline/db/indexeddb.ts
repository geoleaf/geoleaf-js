/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Storage - IndexedDB Module
 *
 * Local persistent storage management with IndexedDB.
 * Enables layer caching, user preferences, and offline synchronization queue.
 *
 * @version 3.0.0
 */

import { Log } from "../../../utils/log/index.js";
import { isUnsafeKey } from "../../../utils/general/object-path-guard.js";
import { StorageHelperModule as StorageHelper } from "./storage-helper.js";
import { DBModulesRegistry } from "./db-modules-registry.js";
import { clearPullMarks, readPullState } from "../report/pull-state.js";
import { activeSourceKey, fromActiveSource } from "../pull/source-key.js";
import { presentRecordFeature, type PreservingPutTally } from "./features.js";
import { holdsServedRows, sentFromHere } from "./device-record.js";
import { mergeIdentityTwins } from "./identity-twins.js";
import { reflagLocalImages } from "./local-images-v3.js";
import type { LayerQueueView, LocalEditInput, LocalEditTally } from "./local-edit.js";
import type { FeatureRecord, QuarantineReason } from "../../../contracts/sync.contract.js";
import { belongsToActiveProfile } from "../config-seam.js";
import { isHeldForAnother } from "../session-rule.js";
import { SessionReaderContract } from "../../../kernel/shared/session-reader-seam.js";
import { errorMessage } from "../../../utils/errors/error-message.js";

type StorageDBInstance = IDBDatabase | { _isStub: boolean };

/** Canonical name of an IndexedDB sub-module — a key of {@link DBModulesRegistry}. */
type DBModuleName = keyof typeof DBModulesRegistry;

/**
 * The instance each sub-module's `init()` returns, keyed by its registry name.
 *
 * Derived from the registry rather than declared: a relay below is then checked against the REAL
 * signature of the module it forwards to. The index signature this replaces accepted any
 * argument for any method, so a relay could drift from its module without a single error.
 */
type DBModuleInstances = {
    [K in DBModuleName]: ReturnType<(typeof DBModulesRegistry)[K]["init"]>;
};

/** What `DB.Layers` stores — read off the module, so the relay cannot widen it again. */
type LayerPayload = Parameters<DBModuleInstances["Layers"]["cacheLayer"]>[1];

/** A cached layer as its module returns it — `getLayer` relays it without erasing it. */
type CachedLayerRecord = NonNullable<Awaited<ReturnType<DBModuleInstances["Layers"]["getLayer"]>>>;

/** What `DB.Images` stores — read off the module, for the same reason. */
type LocalImageInput = Parameters<DBModuleInstances["Images"]["storeImageLocally"]>[0];

/**
 * The storage report as `DB.Preferences` returns it — four stores counted.
 *
 * `featuresCount` and `outboxCount` exist since 03/08/2026: without them, a pull of
 * 27 entities left `getStats()` reporting 0. `conflictsCount` joins them with the v6 store,
 * on the same argument: a store nothing counts is a store nothing notices filling up.
 */
interface StorageStatsReport {
    used: number;
    quota: number;
    percentage: number;
    layersCount: number;
    featuresCount: number;
    outboxCount: number;
    conflictsCount: number;
}

/**
 * IndexedDB management module
 *
 * Object Stores :
 * - layers : GeoJSON layer cache (id, profileId, data, timestamp, size)
 * - preferences : User preferences (key, value)
 * - metadata : Cache metadata (key, value, timestamp)
 * - features : one record per entity, keyed `[layerId, localId]` (v4)
 * - outbox : write queue, `seq` autoIncrement (v4)
 * - conflicts : one settled conflict per entity, keyed `[layerId, localId]` (v6)
 * - local_images : images held for deferred upload
 *
 * ⚠️ This list used to cite `sync_queue` and omit `features`, `outbox` and
 * `local_images` — it described the v2 schema. `sync_queue` has since been removed from
 * the schema, `sync_backups` goes with the backup chain.
 */
/**
 * True when a COMPLETE pull has concluded for this layer — the only state that lets an empty
 * store speak for the layer instead of handing the read back to the network.
 *
 * ⚠️ `partial` (cut by the cap, or aborted) and `failed` are deliberately excluded: their store
 * is empty because the run stopped, not because the source is.
 *
 * @param db - The storage facade, which is also where the pull state is read from.
 * @param layerId - Layer identifier.
 * @returns Whether a complete pull has spoken for this layer.
 */
async function concludedPull(
    db: { getPreference?: (key: string, defaultValue?: unknown) => Promise<unknown> },
    layerId: string
): Promise<boolean> {
    const state = await readPullState(db);
    return state[layerId]?.outcome === "ok";
}

/** An outbox row as `listPendingEdits` reads it — every field unvalidated. */
interface PendingEntryRow {
    id?: string;
    kind?: string;
    layerId?: string;
    localId?: string;
    createdAt?: number;
    quarantine?: QuarantineReason;
    quarantineStatus?: number;
    profileId?: string;
    owner?: string;
}

/** One pending edit, as `listPendingEdits` returns it. */
interface PendingEditItem {
    entryId: string;
    kind: string;
    layerId: string;
    localId: string;
    state: string;
    createdAt: number;
    feature: unknown;
    quarantine?: QuarantineReason;
    quarantineStatus?: number;
    profileId?: string;
    heldForOwner?: true;
}

/** What an outbox row does not say of itself, and its listed item needs. */
interface PendingEditContext {
    /** The state the row was listed under. */
    readonly state: string;
    /** The edited entity, or `null` when the store no longer carries it. */
    readonly feature: unknown;
    /** Who holds the session now, `null` when nobody can be named. */
    readonly subject: string | null;
}

/**
 * Builds one item of `listPendingEdits` from its outbox row and the entity it edits.
 *
 * The optional members appear only when the row carries them: an entry the drain still holds
 * has no `quarantine`, and one queued before core 3.18.0 has no `profileId`.
 *
 * @param entry - The outbox row, its key members checked by the caller.
 * @param context - The state it was listed under, its entity, and who holds the session.
 * @returns The item.
 */
function pendingEditOf(
    entry: PendingEntryRow & { layerId: string; localId: string },
    { state, feature, subject }: PendingEditContext
): PendingEditItem {
    const isHeld = state !== "inFlight" && isHeldForAnother({ ...entry, state }, subject);
    return {
        entryId: String(entry.id ?? ""),
        kind: String(entry.kind ?? ""),
        layerId: entry.layerId,
        localId: entry.localId,
        state,
        createdAt: Number(entry.createdAt ?? 0),
        feature,
        ...(entry.quarantine ? { quarantine: entry.quarantine } : {}),
        ...(typeof entry.quarantineStatus === "number"
            ? { quarantineStatus: entry.quarantineStatus }
            : {}),
        ...(entry.profileId !== undefined ? { profileId: entry.profileId } : {}),
        ...(isHeld ? { heldForOwner: true as const } : {}),
    };
}

const StorageDB = {
    /**
     * Database name
     * @private
     */
    _dbName: "geoleaf-db",

    /**
     * Initialized sub-modules
     * @private
     */
    _modules: {} as Partial<DBModuleInstances>,

    /**
     * Per layer, the keys of what the device sent and its source may not show — as the last
     * device-first read left it. See {@link IndexedDB.deviceOverlay}.
     * @private
     */
    _overlay: new Map<string, readonly string[]>(),

    /**
     * Builds one sub-module on the open database and records it, replacing any earlier instance.
     *
     * @param moduleName - Registry name of the sub-module.
     * @returns The instance, or `null` when no real database is open (closed, or the stub).
     * @private
     */
    _initModule<K extends DBModuleName>(moduleName: K): DBModuleInstances[K] | null {
        if (!this._db || "_isStub" in this._db) return null;
        // A caller outside TypeScript — a plugin reading `GeoLeaf.Storage.DB` — may hand over any
        // string: an unknown name answers `null`, it does not throw, and a prototype key never
        // reaches the write below.
        if (isUnsafeKey(moduleName)) return null;
        const entry: { init(db: IDBDatabase): unknown } | undefined = DBModulesRegistry[moduleName];
        if (typeof entry?.init !== "function") return null;
        // The one assertion left: `init()` is reached through a registry entry picked by a
        // generic key, which TypeScript cannot correlate with that key's instance type.
        const api = entry.init(this._db) as DBModuleInstances[K];
        this._modules[moduleName] = api;
        return api;
    },

    /**
     * Lazy initialize a specific module
     * @private
     */
    _ensureModule<K extends DBModuleName>(moduleName: K): DBModuleInstances[K] | null {
        const known = this._modules[moduleName];
        if (known) return known;

        const api = this._initModule(moduleName);
        if (api) Log.debug(`[StorageDB] ${moduleName} module lazily initialized`);
        return api;
    },

    /**
     * Database version.
     *
     * ⚠️ The Service Worker does NOT read it and must not: it opens `geoleaf-db` with NO
     * version. That is what makes desynchronisation inexpressible — there is only one
     * place left where this number exists, this one.
     *
     * v4 adds `features` and `outbox`. No data migration — decided while the app had no
     * users (see the v4 block below).
     * @private
     */
    // ⚠️ 4 → 5: the `routes` store. The bump is ADDITIVE — every creation in
    // `_upgradeDatabase` is guarded by `objectStoreNames.contains(...)`, so an existing
    // database gains the store and keeps the rest.
    //
    // 🛑 The service worker does NOT have to track this number, and that is what makes
    // the bump safe: it opens `geoleaf-db` with NO second argument, and
    // `sw-core.test.ts` refuses any call carrying one, witness included. A versioned
    // worker would refuse to open a database the engine upgraded — that named risk is
    // ruled out by construction rather than by discipline.
    // ⚠️ 5 → 6: the `conflicts` store. Additive in the same way, and the FIRST bump made
    // while a field device could already hold data — which is why it is the first to be
    // proven against a real base of the previous version
    // (`__tests__/capabilities/offline/schema-v6-migration.test.ts`). Decision of
    // 17/09/2026: it carries NO zone index, and no index at all.
    // ⚠️ 6 → 7: no store, a DATA repair — the twin records the identity defect left on a
    // device until 3.4.0 are merged (`db/identity-twins.ts`), proven against a real v6 base
    // (`schema-v7-twins.test.ts`).
    _dbVersion: 7,

    /**
     * Database instance
     * @private
     */
    _db: null as StorageDBInstance | null,

    /**
     * Initialises the IndexedDB connection
     *
     * @returns {Promise<IDBDatabase>}
     * @example
     * await GeoLeaf.Storage.DB.init();
     */
    init() {
        if (this._db) {
            Log.debug("[StorageDB] Already initialized");
            return Promise.resolve(this._db);
        }

        // Use StorageHelper.openDatabase with timeout and unified error handling
        return StorageHelper.openDatabase(
            this._dbName,
            this._dbVersion,
            (event: IDBVersionChangeEvent) => this._upgradeDatabase(event),
            15000 // 15 second timeout for IndexedDB
        )
            .then((db) => {
                this._db = db;
                this._initializeModules();

                // YIELD ON `versionchange` — without this, WE are the blocker.
                //
                // Fires when another context (a second tab, or the same app after a deploy)
                // asks to upgrade the schema. A connection that does not close makes that
                // upgrade hang until it times out, and the other side then falls back to
                // `_isStub` — no storage, silently, on a device that may hold unsynced field
                // captures. Holding a connection open is the ONLY thing that can block a
                // migration, so every holder must let go on request.
                //
                // ⚠️ This becomes load-bearing the moment the schema moves. Until
                // then it costs nothing and is invisible — which is exactly why it has to be
                // posted BEFORE the migration, not with it.
                db.onversionchange = () => {
                    Log.warn(
                        "[StorageDB] Another connection requested a version change — closing ours"
                    );
                    this.close();
                };

                // ⚠️ `geoleaf:storage:ready` WAS REMOVED HERE (03/08/2026). It fired on
                // EVERY database open — hence every startup — **with no payload**, and
                // had no listener anywhere. The repo's rule is that an emitter without a
                // listener gets removed **or** consumed; dedicating a listener to it
                // would have closed the counter to the letter while bringing nothing,
                // and one notification per boot is noise that teaches people to stop
                // reading them.
                //
                // ⚠️ And it did not say what matters: on iOS the state to observe is not
                // "the database opens" but "the database was PURGED" after 7 days of
                // inactivity. The day that need arrives, it will be a new signal with
                // its payload, not this one rewired.

                return db;
            })
            .catch((error: unknown) => {
                // Fallback: if IndexedDB fails, continue without persistence.
                Log.warn(
                    "[StorageDB] IndexedDB initialization failed, continuing without storage:",
                    errorMessage(error)
                );
                // Remember the failure (B.47b). The stub used to be returned WITHOUT being
                // stored, so the `if (this._db)` short-circuit above never fired and every
                // later façade call paid another full open attempt — up to the 15 s timeout
                // each time. On a database that is durably unopenable (quota exceeded,
                // private browsing, IDB disabled) that is not an edge case, it is the
                // steady state.
                //
                // `_db` is typed `IDBDatabase | { _isStub: boolean }` and the three guards
                // that read it (`_ensureModule`, `_initializeModules`, `close`) already test
                // `"_isStub" in this._db` — the stub was always meant to live here.
                // `close()` clears it, which is the recovery path for a database that
                // becomes available again.
                this._db = { _isStub: true };
                return this._db;
            });
    },

    /**
     * Initialize database modules using DBModulesRegistry
     * @private
     */
    _initializeModules() {
        for (const name of Object.keys(DBModulesRegistry) as DBModuleName[]) {
            if (this._initModule(name)) Log.debug(`[StorageDB] ${name} module initialized`);
        }
    },

    /**
     * Upgrade database schema
     * @private
     */
    _upgradeDatabase(event: IDBVersionChangeEvent) {
        const db = (event.target as IDBOpenDBRequest).result;
        Log.info(
            `[StorageDB] Upgrading database from version ${event.oldVersion} to ${event.newVersion}`
        );

        // Store 'layers' : GeoJSON layer cache
        if (!db.objectStoreNames.contains("layers")) {
            const layersStore = db.createObjectStore("layers", { keyPath: "id" });
            layersStore.createIndex("profileId", "profileId", { unique: false });
            layersStore.createIndex("timestamp", "timestamp", { unique: false });
            Log.info("[StorageDB] Created 'layers' object store");
        }

        // Store 'preferences': User preferences
        if (!db.objectStoreNames.contains("preferences")) {
            db.createObjectStore("preferences", { keyPath: "key" });
            Log.info("[StorageDB] Created 'preferences' object store");
        }

        // Store 'routes': persisted itineraries — the route, its DECODED line, and the
        // identity of the downloaded corridor.
        //
        // ⚠️ The decoded line is stored, not just the polyline: decoding it takes a
        // codec that lives in a plugin, and a core store keeping only the encoded form
        // would force every reader to own a decoder — something this repo already has a
        // gate and a scar for.
        if (!db.objectStoreNames.contains("routes")) {
            const routes = db.createObjectStore("routes", { keyPath: "id" });
            // Sorted at read time to serve "what I prepared last"; the index makes that
            // sort possible without loading the whole store once it grows.
            routes.createIndex("timestamp", "timestamp", { unique: false });
            Log.info("[StorageDB] Created 'routes' object store");
        }

        // 🛑 The 'sync_queue' store is NO LONGER CREATED. Announced since 02/08 — "it
        // does not survive into v4" — and the `outbox` replaces it entirely.
        //
        // ⚠️ An existing database keeps its store: the no-migration decision rules out
        // deleting it in flight. It becomes an orphan, never opened, and goes with the
        // database.

        // Store 'metadata': General metadata
        if (!db.objectStoreNames.contains("metadata")) {
            db.createObjectStore("metadata", { keyPath: "key" });
            Log.info("[StorageDB] Created 'metadata' object store");
        }

        // 🛑 The 'sync_backups' store is NO LONGER CREATED. The whole backup chain is
        // removed: it had no writer left, and its motive — surviving an origin purge —
        // was false, since it lived in THIS very database.
        //
        // ⚠️ An existing database keeps its store: the no-migration decision (no field
        // device carries data) rules out deleting it in flight. It becomes an orphan
        // store, never opened, and will disappear with the database.

        // Store 'local_images': Images stored locally for deferred upload (v2)
        if (!db.objectStoreNames.contains("local_images")) {
            const imagesStore = db.createObjectStore("local_images", { keyPath: "id" });
            imagesStore.createIndex("uploaded", "uploaded", { unique: false });
            imagesStore.createIndex("timestamp", "timestamp", { unique: false });
            Log.info("[StorageDB] Created 'local_images' object store");
        }

        // ── v4 — the per-ENTITY foundation, and the queue that replaced `sync_queue` ──
        //
        // Two new stores, created EMPTY. No data migration, by decision: the application
        // had no users, so no device carried a v3 to convert. That decision expires at
        // the first field deployment; it is to be reread then, not before.
        //
        // 🛑 `sync_queue` SURVIVED into v4, and NOT as legacy. Its replacement by
        // `outbox` has since been completed.
        //
        // ⚠️ **THIS LINE ANNOUNCED its removal UNTIL 04/08/2026, AND THE REMOVAL HAD NOT
        // HAPPENED.** The targeted batch had indeed settled its three deposits — the two
        // vocabularies, `POI_KINDS`, the duplicated seams — but the roadmap line did not
        // carry the store's removal, and nobody confronted the two statements.
        //
        // What changed, measured at closure: `addpoi` and `editor` **no longer wrote to
        // it**, `poi-restore` **reads the outbox**, and the rescue export was repointed.
        // **The one remaining production writer was `addpoi/sync-handler-backup.ts`**,
        // for BACKUP RESTORATION — a live feature whose move to the `outbox` was costed
        // nowhere.
        //
        // Deleting it here would therefore still have broken the application. The
        // removal has since been executed at the schema, with what it really required.

        // Store 'features': one ENTITY per record (`FeatureRecord` contract).
        //
        // ⚠️ It is NOT "protected from eviction", it is UNREACHABLE by it:
        // `db/eviction.ts` knows a single store name (`layers`). That is the hardest
        // possible form of the contract's rule — "what carries unsynchronised work is
        // never evicted" — because it depends on no correctly-written field.
        if (!db.objectStoreNames.contains("features")) {
            // Composite key: it gives per-layer traversal for free, via
            // `IDBKeyRange.bound([layerId], [layerId, []])` — an array sorts after any
            // string. An extra `layerId` index would be a second truth for nothing.
            const features = db.createObjectStore("features", {
                keyPath: ["layerId", "localId"],
            });
            // ⚠️ `null` is not a valid IndexedDB key: an entity created offline
            // (`serverId: null`) does NOT enter this index. Not a defect as long as the
            // index only serves to find an entity by its server id — but counting
            // entities through it would UNDER-COUNT. Same mechanism as the
            // boolean-`uploaded` bug below, where booleans stayed out of an index.
            features.createIndex("serverId", "serverId", { unique: false });
            features.createIndex("syncState", "syncState", { unique: false });
            features.createIndex("updatedAt", "updatedAt", { unique: false });
            Log.info("[StorageDB] Created 'features' object store (v4)");
        }

        // Store 'outbox': the write queue, `OutboxEntry` contract.
        //
        // 🛑 THE KEY-COLLISION FIX IS IN THE KEY, which is why it sits here and not
        // later: adding it afterwards would cost a v5.
        //
        // `sync_queue` minted `sync_<ms>_<random>` as its primary key. At equal
        // milliseconds it is therefore CHANCE that orders, and the timestamp sort —
        // stable since ES2019 — merely TRANSPORTS that order instead of fixing it.
        // Three writes within the same millisecond read back in reverse order
        // (reproduced: `e2e/fixtures/offline/db-v3-dump.json`).
        //
        // `autoIncrement` puts the generator IN the database: its monotonicity is that
        // of transaction commit order — the only clock two tabs share. A JS counter
        // does not have it, a timestamp does not at the millisecond, a random suffix
        // never did. Consequence: there is no longer a sort to fix, there is a sort to
        // DELETE.
        if (!db.objectStoreNames.contains("outbox")) {
            const outbox = db.createObjectStore("outbox", {
                keyPath: "seq",
                autoIncrement: true,
            });
            // `id` stays the contract's address (`OutboxEntry.id`) but no longer
            // carries the order. UNIQUE deliberately: on a `keyPath: "id"`, two entries
            // with the same id overwrote each other silently — a capture vanished. Here
            // the collision THROWS.
            outbox.createIndex("id", "id", { unique: true });
            outbox.createIndex("state", "state", { unique: false });
            // Composite: serves coalescing and the join towards `features`.
            outbox.createIndex("localId", ["layerId", "localId"], { unique: false });
            Log.info("[StorageDB] Created 'outbox' object store (v4)");
        }

        // ── v6 — what a settled conflict leaves behind (`ConflictRecord` contract) ──
        //
        // 🛑 ONE RECORD PER ENTITY, AND THE KEY IS THE BOUND. This store is UNREACHABLE by
        // eviction for the same reason `features` is — `db/eviction.ts` knows one store name
        // — so nothing will ever purge it. Keying by entity caps it at one row per entity,
        // i.e. bounded by the layer it describes. A journal would have needed a ceiling, and
        // a ceiling here would be a number posted in the noise band.
        //
        // 🛑 NO INDEX, AND NOT EVEN A ZONE ONE (decision of 17/09/2026). Reading a layer from
        // disk costs 0,45 to 0,8 s at 30 000 entities, measured — it does not justify one. And
        // the composite key already gives per-layer traversal by key range, the reasoning
        // `db/features.ts` carries in full: a companion index would be a second truth for the
        // same question.
        //
        // ⚠️ First bump made while a field device could hold data: unlike the v4 stores, this
        // one arrives NEXT TO records that must survive it. `schema-v6-migration.test.ts`
        // opens a real v5 base and checks exactly that.
        if (!db.objectStoreNames.contains("conflicts")) {
            db.createObjectStore("conflicts", { keyPath: ["layerId", "localId"] });
            Log.info("[StorageDB] Created 'conflicts' object store (v6)");
        }

        // v3 — rewrite `local_images.uploaded` from boolean to 0/1 (`local-images-v3.ts`).
        //
        // Guarded on oldVersion so a fresh database (created just above, already 0/1) does
        // not pay for a pointless cursor pass.
        if (event.oldVersion > 0 && event.oldVersion < 3) {
            const tx = (event.target as IDBOpenDBRequest).transaction;
            if (tx && db.objectStoreNames.contains("local_images")) reflagLocalImages(tx);
        }

        // v7 — merge the twin records the identity defect left (until 3.4.0). Only a base that
        // already had `features` (v4 and later) can hold one; a fresh one pays nothing.
        if (event.oldVersion >= 4 && event.oldVersion < 7) {
            const tx = (event.target as IDBOpenDBRequest).transaction;
            if (tx) mergeIdentityTwins(tx);
        }
    },

    // ========================================
    // LAYER METHODS (Delegated to DB.Layers)
    // ========================================

    async cacheLayer(
        id: string,
        data: LayerPayload,
        profileId: string | null,
        metadata: Record<string, unknown> = {}
    ): Promise<unknown> {
        if (!this._db) await this.init();
        const module = this._ensureModule("Layers");
        if (module) {
            return module?.cacheLayer?.(id, data, profileId, metadata);
        }
        return undefined;
    },

    async getLayer(id: string): Promise<CachedLayerRecord | null | undefined> {
        if (!this._db) await this.init();
        const module = this._ensureModule("Layers");
        if (module) {
            return module?.getLayer?.(id);
        }
        return undefined;
    },

    /**
     * Reads a layer's offline entities back as a GeoJSON FeatureCollection.
     *
     * 🛑 FIRST READER OF THE `features` STORE. The store existed with **neither
     * producer nor consumer**: `DBFeatures` was referenced only by
     * `db-modules-registry.ts`. Its writer came later — see
     * {@link IndexedDB.putLayerFeatures} just below.
     *
     * ⚠️ Returns a **FeatureCollection** and not the raw records, because the caller is
     * the kernel's layer loader: it expects the same shape a `fetch` would have handed
     * it, and diverging would force the seam to distinguish two shapes — the very
     * distinction this read exists to remove.
     *
     * ⚠️ Returns `null` — not an EMPTY collection — when the layer was NEVER PULLED, so the
     * caller can fall back to the network rather than display zero entities believing it has
     * read.
     *
     * 🛑 **An empty store is not an unread one, and reading them alike showed STALE DATA.** A
     * layer whose source no longer holds anything — or whose download zone holds nothing — left
     * an empty store; the loader read that `null` as "never pulled" and fell back to `data.*`, a
     * static display file possibly months old, presented as the user's own entities, silently.
     * The convergence of 19/09/2026 made it frequent, a complete pull now removing what it did
     * not return. The distinction lived in `offline.pullState` and nothing read it: a COMPLETE
     * run (`outcome: "ok"`) speaks for the layer's content, empty included. A run that failed or
     * was cut does not — its store is empty because it stopped — and the fallback stays.
     *
     * 🛑 **Only the active profile's work is drawn.** The store is shared by every profile of the
     * origin and keyed by layer id; the queue says whose capture an entity holds. An entity
     * holding only another profile's queued work is left out — and a layer that work alone fills
     * reads as never pulled —, and only this profile's deletions are hidden. An entry captured
     * before 3.18.0 carries no profile and counts for every one. ⚠️ Known limit: an entity the
     * other profile edited, and that this profile's own pull also serves under the same key,
     * stays out of this layer until that edit leaves the queue.
     *
     * 🛑 **Only the cache of this layer's own source is drawn.** A `synced` record carries the
     * source that served it (`FeatureRecord.sourceKey`): what another profile's layer of the same
     * id pulled from another source is left out, and a pull concluded from that other source does
     * not make this layer read as pulled (`offline.pullState` carries its source too). A record
     * written before 3.18.0 carries none and is drawn, as before.
     *
     * 🛑 **What the device wrote does not stand for the layer, sent or not.** On a layer no pull
     * concluded, a store holding only records no source served (`FeatureRecord.device`) reads as
     * never pulled: the loader takes the layer's own source, and the restore puts back over it
     * the edits still queued, then what was sent and that source may not show
     * ({@link IndexedDB.deviceOverlay}). After a complete pull the same store is the layer, and a
     * store holding one row a pull — or a host — served is a cache: it is served whatever the
     * last run concluded.
     *
     * @param layerId - Layer identifier.
     * @returns The collection — empty when a complete pull of this layer's source returned
     *   nothing — or `null` when no pull of it ever concluded and the store holds no cache of
     *   one (it is empty, or holds only what the device wrote), or when only another profile's
     *   work or another source's cache fills it.
     */
    async getLayerFeatureCollection(
        layerId: string
    ): Promise<{ type: "FeatureCollection"; features: unknown[] } | null> {
        if (!this._db) await this.init();
        this._overlay.delete(layerId);
        const module = this._ensureModule("Features");
        if (!module?.listByLayer) return null;
        const stored = (await module.listByLayer(layerId)) as FeatureRecord[] | null;

        // 🛑 A LOCAL DELETION MUST DISAPPEAR FROM THE MAP.
        //
        // The record of an entity deleted offline SURVIVES deliberately: it is the only
        // place its `serverId` lives, and the push needs to know WHAT to delete — the
        // outbox entry carries only the `localId`. So it must not be destroyed, but it
        // must not be RENDERED either: a user deleting off-network would see their
        // entity stay on screen, and "the edit applies locally" would be half false.
        // The only place that knows the difference is the queue, hence this join.
        // An empty layer pays no read of the queue: there is nothing for it to hide.
        const edits = this._ensureModule("LocalEdit");
        const view: LayerQueueView =
            Array.isArray(stored) && stored.length > 0 && edits?.layerQueueView
                ? await edits.layerQueueView(layerId)
                : { deleted: new Set<string>(), foreign: new Set<string>() };

        // 🛑 ANOTHER PROFILE'S WORK IS NOT THIS LAYER'S. The store is shared by every profile of
        // the origin, keyed by layer id: an entity holding a capture queued under another
        // profile — whose layer merely shares the id — would be drawn here as this profile's
        // own. Its record is dropped BEFORE the emptiness test below, so a layer that only that
        // work fills still reads as never pulled and falls back to the network. A `synced` record
        // is never dropped for that: it is the cache, and holds no one's unsent work.
        //
        // 🛑 …BUT THE CACHE IS A SOURCE'S, and another source's is not this layer's either. A
        // `synced` record carries the source that served it; one served by a source this
        // profile's layer does not pull from is dropped here, before the emptiness test, for
        // the same reason (`../pull/source-key.ts`).
        const source = activeSourceKey(layerId);
        const records = Array.isArray(stored)
            ? stored.filter((r) =>
                  r.syncState === "synced"
                      ? fromActiveSource(r, source)
                      : !view.foreign.has(String(r.localId))
              )
            : null;
        if (!records || records.length === 0) {
            return (await concludedPull(this, layerId))
                ? { type: "FeatureCollection", features: [] }
                : null;
        }
        // 🛑 WHAT THE DEVICE WROTE DOES NOT STAND FOR THE LAYER. On a layer no pull ever reached,
        // the first edit made the store non-empty, and the store was served in place of the
        // layer's own source: one entity on the map, everything else gone at the next load.
        // `null` hands the layer back to its source; the restore
        // (`../poi-restore/poi-restore.ts`) puts the edits back on it, deletions included — and
        // what was SENT too, which no queue entry names any more: noted here, while the records
        // are in hand, rather than read a second time.
        // ⚠️ A store holding one row a source served — edited here since, or not — is a cache and
        // stays served whatever the last run concluded: a pull that failed in the field must not
        // send the layer back to a display file that may be months old.
        if (!holdsServedRows(records) && !(await concludedPull(this, layerId))) {
            this._overlay.set(layerId, sentFromHere(records));
            return null;
        }

        const visible = records.filter(
            (r) =>
                r.feature !== undefined &&
                r.device?.deleted !== true &&
                !view.deleted.has(String(r.localId))
        );
        // Every entity of the layer is locally deleted: that is an EMPTY layer, not an
        // unstored one. Returning `null` here would re-trigger the network and make
        // what the user just deleted reappear.
        // ⚠️ Each entity carries its record's identity: a creation is stored without one
        // (`presentRecordFeature`), and an id-less feature can be neither found nor edited.
        return { type: "FeatureCollection", features: visible.map(presentRecordFeature) };
    },

    /**
     * What the device sent, per layer drawn from its own source, for the restore to put back.
     *
     * An entity created here and accepted by the server has no queue entry left, and a source
     * that is a frozen file never learns of it: it left the map at the next load. The keys are
     * those the last {@link IndexedDB.getLayerFeatureCollection} of each layer found before
     * answering `null`; a layer served from its store has none. The records are read by the
     * restore itself, so what changed since is not redrawn from a stale copy.
     *
     * @returns The `localId` of each record, by layer.
     * @internal
     */
    deviceOverlay(): ReadonlyMap<string, readonly string[]> {
        return this._overlay;
    },

    /**
     * Applies a local edit — the entity AND its enqueueing, in ONE transaction.
     *
     * Write mirror of {@link IndexedDB.getLayerFeatureCollection}: the facade delegates,
     * it does not arbitrate. Coalescing and cancellation live in `db/local-edit.ts`,
     * the only place where both stores fit in a single transaction.
     *
     * ⚠️ **Checks NO edit right.** The standing invariant — pulling never confers
     * editability — is held one layer up, where the layer's declaration is readable.
     * Putting it here would make it a storage rule, hence bypassable by any caller
     * speaking to the database directly.
     *
     * @param input - The edit to apply.
     * @returns What was done (merge, cancellation, new entry), or `null` without the module.
     */
    async applyLocalEdit(input: LocalEditInput): Promise<LocalEditTally | null> {
        if (!this._db) await this.init();
        const module = this._ensureModule("LocalEdit");
        if (!module?.applyLocalEdit) return null;
        return await module.applyLocalEdit(input);
    },

    /**
     * Writes a pulled batch into the `features` store — the store's FIRST writer.
     *
     * Mirror of {@link IndexedDB.getLayerFeatureCollection}: the facade delegates, it
     * does not arbitrate. The rule "never overwrite an unsynchronised capture" lives in
     * `db/features.ts`, the only place where read and write fit in **one** transaction.
     *
     * ⚠️ Every record must carry a defined `feature`. `getLayerFeatureCollection`
     * decides its `null` on `records.length === 0`, **before** filtering undefined
     * `feature`s: a batch written without geometry would make it return a collection
     * that is **empty rather than null**, and the loader would display zero entities
     * believing it has read.
     *
     * @param records - Complete records, `feature` included.
     * @param tombstones - Entities the source served as deleted: never written, their
     *   synchronised copy removed. Optional.
     * @returns The real tally — `written`, `preserved`, `unchanged`, `removed`, and the keys the
     *   batch named (`seen`) — or `null` when the module is absent.
     */
    async putLayerFeatures(
        records: readonly FeatureRecord[],
        tombstones: readonly FeatureRecord[] = []
    ): Promise<PreservingPutTally | null> {
        if (!this._db) await this.init();
        const module = this._ensureModule("Features");
        if (!module?.putManyPreservingLocal) return null;
        return await module.putManyPreservingLocal(records, tombstones);
    },

    /**
     * Removes what a complete pull did not return — the second half of its convergence.
     *
     * Mirror of {@link IndexedDB.putLayerFeatures}: the facade delegates, it does not
     * arbitrate. What is removed is decided in `db/features.ts` (`sweepSynced`), in one
     * transaction: `synced` records carrying a server identity that `keep` does not name.
     * Local work and records without a server identity are never touched.
     *
     * @param layerId - The layer the pull covered.
     * @param keep - The keys every page of the pull named.
     * @param sourceKey - The source pulled: only its records, and those written before records
     *   carried one, are candidates. Omitted, every record of the layer is.
     * @returns How many records were removed, or `null` when the module is absent.
     */
    async sweepLayerFeatures(
        layerId: string,
        keep: ReadonlySet<string>,
        sourceKey?: string
    ): Promise<number | null> {
        if (!this._db) await this.init();
        const module = this._ensureModule("Features");
        if (!module?.sweepSynced) return null;
        return await module.sweepSynced(layerId, keep, sourceKey);
    },

    /**
     * Counts what the sync report needs, per layer, in one pass.
     *
     * 🛑 **ONE method rather than four.** Composing the report needs three per-layer
     * tallies; exposing them one by one (`countByLayer`, `listByState`…) would widen the
     * facade by four members for a single consumer, and move knowledge of the stores
     * out of the layer that owns them. The facade delegates, it does not arbitrate —
     * but what it delegates is the tally, not the stores.
     *
     * ⚠️ **Only the active profile's entries are counted**: an entry captured under another
     * profile cannot leave from here, and a layer of the same id would otherwise count it.
     *
     * ⚠️ **`pendingCount` aggregates `pending` + `inFlight` + `failed`.** It is "what is
     * still owed to the server", and `failed` belongs there: it was explicitly put back
     * into the replayable set, precisely because a failed entry is a field capture with
     * no other copy. `quarantined` is counted apart — the contract describes it as
     * "kept, visible, but not replayable as-is", so it is not the same debt.
     *
     * @param layerIds - Layers to count. A layer with no entity yields zeros, never nothing.
     * @returns The tallies per layer identifier, or `null` when the modules are absent.
     * @example
     * const counts = await GeoLeaf.Storage.DB.getSyncCounts?.(["carnet"]);
     * console.info(counts?.["carnet"]?.featureCount);
     */
    async getSyncCounts(
        layerIds: readonly string[]
    ): Promise<Record<
        string,
        { featureCount: number; pendingCount: number; quarantinedCount: number }
    > | null> {
        if (!this._db) await this.init();
        const features = this._ensureModule("Features");
        const outbox = this._ensureModule("Outbox");
        // Captured as locals: the type narrowing on `features?.countByLayer` is lost at
        // the first closure boundary (the loop below), and `strict` says so.
        const countByLayer = features?.countByLayer;
        const listByState = outbox?.listByState;
        if (!countByLayer || !listByState) return null;

        const out: Record<
            string,
            { featureCount: number; pendingCount: number; quarantinedCount: number }
        > = {};
        for (const layerId of layerIds) {
            // The identifiers come from the profile, that is from a `JSON.parse`: a
            // layer named `__proto__` is an OWN property there, and `out[k] = …` would
            // route it onto the prototype setter. A layer so named is simply not
            // reported.
            if (isUnsafeKey(layerId)) continue;
            // The bucket is held LOCALLY then re-read through this reference:
            // `out[layerId]!` would silence `noUncheckedIndexedAccess` with an
            // assertion, i.e. make the probe come out green BECAUSE the assertion is
            // there (rule NNA-04, no baseline).
            const bucket = { featureCount: 0, pendingCount: 0, quarantinedCount: 0 };
            out[layerId] = bucket;
            const count: number = await countByLayer.call(features, layerId);
            bucket.featureCount = count;
        }

        const tally = async (states: readonly string[], field: "pending" | "quarantined") => {
            for (const state of states) {
                const entries = ((await listByState.call(outbox, state)) ?? []) as ReadonlyArray<{
                    layerId?: string;
                    profileId?: string;
                }>;
                for (const entry of entries) {
                    // Another profile's entry is not counted under a layer that merely
                    // shares its id: it cannot leave from here (`OutboxEntry.profileId`).
                    if (!belongsToActiveProfile(entry)) continue;
                    const bucket = entry.layerId ? out[entry.layerId] : undefined;
                    if (!bucket) continue;
                    if (field === "pending") bucket.pendingCount += 1;
                    else bucket.quarantinedCount += 1;
                }
            }
        };
        await tally(["pending", "inFlight", "failed"], "pending");
        await tally(["quarantined"], "quarantined");

        return out;
    },

    /**
     * Lists the edits still owed to the server, each joined to the entity it edits (4.10).
     *
     * This is what the "local POIs" panel exports: the WORK, not the cache. An outbox
     * entry does not carry the payload — it references `[layerId, localId]` — so the
     * join towards `features` happens here, where both stores are open.
     *
     * ⚠️ An entry whose entity has vanished from the store is returned with
     * `feature: null` rather than discarded. A capture we can no longer describe is
     * still a capture owed to the server; silencing it in an export whose very role is
     * to get everything out would be losing it.
     *
     * An entry SET ASIDE says why: `quarantine` carries the motive, and `quarantineStatus` the
     * HTTP status of the refusal when a server answer caused it. Both are absent from an entry
     * the drain still holds — an interface can tell "stuck, and for this reason" from "waiting".
     *
     * `heldForOwner` marks an entry made under another person's session, which the drain will not
     * send under this one: it leaves when its author signs in again, or is discarded
     * (`Storage.discardQuarantined`).
     *
     * 🛑 **By default, only the ACTIVE profile's edits.** Its readers count and act —
     * a pending tally, a quarantine panel —, and an edit captured under another profile can
     * neither leave nor be judged from here. An EXPORT, whose role is to get everything out,
     * passes `allProfiles: true`; each edit then says whose it is (`profileId`, absent on an
     * edit captured before the field existed, which every profile lists).
     *
     * @param options - `allProfiles: true` lists the edits of every profile.
     * @returns One entry per pending edit, oldest first; `[]` without the module.
     * @example
     * const pending = (await GeoLeaf?.Storage?.DB?.listPendingEdits?.()) ?? [];
     * console.info(`${pending.length} edit(s) not yet accepted by the server`);
     * for (const edit of pending) {
     *     if (edit.state === "quarantined") console.warn(edit.localId, edit.quarantine);
     * }
     * const everything = (await GeoLeaf?.Storage?.DB?.listPendingEdits?.({ allProfiles: true })) ?? [];
     * console.info(`${everything.length - pending.length} edit(s) of another profile`);
     */
    async listPendingEdits(options?: {
        readonly allProfiles?: boolean;
    }): Promise<PendingEditItem[]> {
        if (!this._db) await this.init();
        const features = this._ensureModule("Features");
        const outbox = this._ensureModule("Outbox");
        const listByState = outbox?.listByState;
        const get = features?.get;
        if (!listByState || !get) return [];

        const subject = await SessionReaderContract.subject();
        const out = [];
        for (const state of ["pending", "inFlight", "failed", "quarantined"]) {
            const entries = ((await listByState.call(outbox, state)) ??
                []) as ReadonlyArray<PendingEntryRow>;
            for (const entry of entries) {
                const { layerId, localId } = entry;
                if (!layerId || !localId) continue;
                if (options?.allProfiles !== true && !belongsToActiveProfile(entry)) continue;
                const record = (await get.call(features, layerId, localId)) as {
                    feature?: unknown;
                } | null;
                out.push(
                    pendingEditOf(
                        { ...entry, layerId, localId },
                        { state, feature: record?.feature ?? null, subject }
                    )
                );
            }
        }
        return out.sort((a, b) => a.createdAt - b.createdAt);
    },

    /**
     * Removes the entities that are pure CACHE — synchronised, and re-pullable (4.10).
     *
     * 🛑 **WHAT MAKES THE BUTTON'S NAME TRUE.** The `features` store IS the cache: its
     * `synced` records re-pull through `pullLayer()`. The outbox, by contrast, carries
     * field work that exists nowhere else. A purge announcing "clear the cache" must
     * therefore touch only the former — cache vocabulary, re-downloadable data, and
     * nothing else.
     *
     * ⚠️ **The outbox guard is here although the single-transaction invariant makes it
     * theoretically useless**: `applyEdit` writes the entity as `pending` together with
     * the entry, so a `synced` record should have no pending entry. "Should not"
     * guards nothing — and the stake here is an irreversible destruction of capture.
     *
     * @returns `{ removed, preserved }` — `preserved` counts the entities spared
     *   because an outbox entry still claims them. Both are displayable.
     * @example
     * const result = await GeoLeaf.Storage.DB.purgeCachedFeatures?.();
     * if (result) console.info(`${result.removed} supprimée(s), ${result.preserved} conservée(s)`);
     */
    async purgeCachedFeatures(): Promise<{ removed: number; preserved: number }> {
        if (!this._db) await this.init();
        const features = this._ensureModule("Features");
        const outbox = this._ensureModule("Outbox");
        const listByState = features?.listByState;
        const removeOne = features?.remove;
        if (!listByState || !removeOne) return { removed: 0, preserved: 0 };

        // The entities still claimed by an outbox entry, as `layerId\u0000localId`.
        // ⚠️ `Set` and not an object: the key is composed from data, and an object
        // would expose `__proto__` (cf. `check-dynamic-key-writes`).
        const owed = new Set<string>();
        if (outbox?.listByState) {
            for (const state of ["pending", "inFlight", "failed", "quarantined"]) {
                const entries = ((await outbox.listByState(state)) ?? []) as ReadonlyArray<{
                    layerId?: string;
                    localId?: string;
                }>;
                for (const e of entries) {
                    if (e.layerId && e.localId) owed.add(`${e.layerId}\u0000${e.localId}`);
                }
            }
        }

        const synced = ((await listByState.call(features, "synced")) ?? []) as ReadonlyArray<{
            layerId: string;
            localId: string;
        }>;
        let removed = 0;
        let preserved = 0;
        for (const record of synced) {
            if (owed.has(`${record.layerId}\u0000${record.localId}`)) {
                preserved += 1;
                continue;
            }
            await removeOne.call(features, record.layerId, record.localId);
            removed += 1;
        }
        // 🛑 The delta's starting points go with what they described: after a purge, a delta
        // from an old mark would refill the layer with its latest edits alone.
        if (removed > 0) await clearPullMarks(this);
        return { removed, preserved };
    },

    async removeLayer(id: string): Promise<unknown> {
        if (!this._db) await this.init();
        const module = this._ensureModule("Layers");
        if (module) {
            return module?.removeLayer?.(id);
        }
        return undefined;
    },

    async getLayersByProfile(profileId: string): Promise<unknown> {
        if (!this._db) await this.init();
        const module = this._ensureModule("Layers");
        if (module) {
            return module?.getLayersByProfile?.(profileId);
        }
        return undefined;
    },

    async clearProfile(profileId: string): Promise<unknown> {
        if (!this._db) await this.init();
        const module = this._ensureModule("Layers");
        if (module) {
            return module?.clearProfile?.(profileId);
        }
        return undefined;
    },

    // ========================================
    // 🛑 THE SEVEN `sync_queue` RELAYS ARE REMOVED
    // ========================================
    //
    // `addToSyncQueue`, `getAllFromSyncQueue`, `getPendingSyncQueue`,
    // `updateSyncQueueStatus`, `getSyncQueueEntry`, `getSyncQueueSummary` and
    // `removeSyncQueueEntry` delegated to the `DB.Sync` module (`db/sync.ts`), deleted
    // with the `sync_queue` store.
    //
    // The decision had said since 02/08 that the store "does not survive into v4". The
    // schema comment attributed its removal to a batch that never carried it — two
    // documents, two truths, no common reader. The gap was established by measurement,
    // then the removal executed.
    //
    // What had already moved: `addpoi` then `editor` write through
    // `Storage.applyEdit` → outbox, `poi-restore` reads the outbox, `offline-ui` reads
    // `features` + outbox. The one remaining use was backup restoration, removed with
    // its chain just above.
    //
    // ⚠️ **What goes with it, and must be known**: `MAX_REPLAY_ATTEMPTS = 3` was
    // enforced HERE, at write time, and it was the repo's only replay cap. The outbox
    // does carry an `attempts` field, but `write/push-engine.ts` neither incremented
    // nor capped it — the budget was therefore ALREADY absent from the v4 path, and
    // this removal reveals it instead of causing it.

    // ========================================
    // PREFERENCES & STATS (Delegated to DB.Preferences)
    // ========================================

    /**
     * Relays the storage report of `DB.Preferences`.
     *
     * ⚠️ **This relay declared LESS than what the module returns, and declared it
     * wrong.** Its shape was `{ used, quota, percentage, layersCount, syncQueueCount }`:
     * it named a counter of the v3 store — since removed — and **omitted
     * `featuresCount` and `outboxCount`**, which `preferences.ts` fills. A caller on
     * the degraded path thus received an object with two fields missing without the
     * type saying so.
     *
     * @returns Quota, usage, and the tallies of the four data-bearing stores.
     */
    async getStorageStats(): Promise<StorageStatsReport> {
        if (!this._db) await this.init();
        const module = this._ensureModule("Preferences");
        const empty: StorageStatsReport = {
            used: 0,
            quota: 0,
            percentage: 0,
            layersCount: 0,
            featuresCount: 0,
            outboxCount: 0,
            conflictsCount: 0,
        };
        return module ? module.getStorageStats() : empty;
    },

    async setPreference(key: string, value: unknown): Promise<unknown> {
        if (!this._db) await this.init();
        const module = this._ensureModule("Preferences");
        if (!module) {
            throw new Error(
                "[StorageDB] Preferences module not available. Ensure storage/db/preferences.js is loaded."
            );
        }
        return module?.setPreference?.(key, value);
    },

    async getPreference(key: string, defaultValue: unknown = null): Promise<unknown> {
        if (!this._db) await this.init();
        const module = this._ensureModule("Preferences");
        if (!module) {
            throw new Error(
                "[StorageDB] Preferences module not available. Ensure storage/db/preferences.js is loaded."
            );
        }
        return module?.getPreference?.(key, defaultValue);
    },

    // ========================================
    // 🛑 THE FOUR BACKUP RELAYS ARE REMOVED
    // ========================================
    //
    // `createBackup`, `getBackups`, `getBackup` and `cleanOldBackups` delegated to the
    // `DB.Backups` module, itself deleted with the `sync_backups` store. The removal
    // rests not on "it's dead code" but on three measurements:
    //
    //   1. **No writer.** The only caller of `createBackup` was
    //      `addpoi/sync-handler-backup.ts`, reachable from `_createBackup()`, which
    //      itself had NO production caller since `processSyncQueue` was rewritten to
    //      delegate to `pushOutbox`. The store received nothing any more, and the
    //      `offline-ui` panel displayed "no backup" by construction.
    //   2. **The motive was false on the mechanism.** The chain was justified as "the
    //      last rampart after an origin purge" — the iOS case, WebKit purging after 7
    //      days. But `sync_backups` was a store of THIS database: the purge it was
    //      meant to cover destroyed it with the rest.
    //   3. **The role is covered twice elsewhere.** The outbox contractually forbids
    //      destroying an entry, and `offline-ui`'s JSON export leaves the browser — it
    //      genuinely survives an origin purge.
    //
    // ⚠️ The note below said `cleanOldBackups` "is still called at the sync manager's
    // init()", and that was true. Purging a store nobody feeds preserves nothing: it
    // goes with what it purged.

    // ========================================
    // IMAGE STORAGE METHODS (Delegated to DB.Images)
    // ========================================

    async storeImageLocally(imageData: LocalImageInput): Promise<unknown> {
        if (!this._db) await this.init();
        const module = this._ensureModule("Images");
        if (module) {
            return module?.storeImageLocally?.(imageData);
        }
        return undefined;
    },

    // ⚠️ `getLocalImage()` was removed from the facade on 08/08/2026 as redundant with the
    // base64 data-URL `storeImageLocally` also wrote into the POI's data — and 04/09/2026 RESTORED it
    // for that same reason, inverted: the data-URL is gone (it was the defect, shipping whole
    // photos inside the create), the attribute now holds an opaque token, so this read is no
    // longer a second path to the bytes. It is the only one.
    //
    /**
     * Reads one stored image back — the preview path for a locally-held capture.
     *
     * @param id - Local image id.
     */
    async getLocalImage(id: string): Promise<unknown> {
        if (!this._db) await this.init();
        const module = this._ensureModule("Images");
        if (module) {
            return module?.getLocalImage?.(id);
        }
        return undefined;
    },

    //
    // ⚠️ `getPendingImages` and `updateImageUploadStatus` STAY, and it is no longer a
    // reservation: they are WIRED by `editor/persistence/image-store.ts`
    // (`retryPendingImages`), itself armed by `initImageUpload()`. This line said "they
    // serve `retryPendingUploads()`" until 08/08/2026: nothing had wired it then, and a
    // later batch is what made the chain live — under another name, in another
    // package.
    async getPendingImages(): Promise<unknown> {
        if (!this._db) await this.init();
        const module = this._ensureModule("Images");
        if (module) {
            return module?.getPendingImages?.();
        }
        return undefined;
    },

    /**
     * Whether a stored image may leave under the session open now — see the module's
     * `mayUploadImage`. `false` when the store cannot be read.
     *
     * @param id - Local image id.
     */
    async mayUploadImage(id: string): Promise<boolean> {
        if (!this._db) await this.init();
        return (await this._ensureModule("Images")?.mayUploadImage?.(id)) ?? false;
    },

    /**
     * Marks a local image uploaded, and records the URL the server gave it.
     *
     * 🛑 THE `status` PARAMETER WAS TYPED `string`, AND THAT IS WHAT MADE THE BUG INVISIBLE.
     * The module behind this relay reads `status.uploaded` and `status.url`; the editor
     * plugin passed the STRING `"uploaded"`. `("uploaded").uploaded` is `undefined`, so the
     * record was rewritten as still pending and the URL was never stored — the same photo
     * left again on every reconnection and every boot, and `cleanUploadedImages` (a cursor
     * over the index at `1`) found nothing to purge, forever. Three layers declared it loose:
     * this signature, the plugin's own local interface, and the index signature every module
     * was typed with (`(...args: unknown[]) => unknown`). That last one is gone: each relay is
     * now checked against the module it forwards to (`DBModuleInstances`).
     *
     * @param id - Local image id.
     * @param status - `{ uploaded, url? }` — an OBJECT, never a string.
     */
    async updateImageUploadStatus(
        id: string,
        status: { uploaded: boolean; url?: string }
    ): Promise<unknown> {
        if (!this._db) await this.init();
        const module = this._ensureModule("Images");
        if (module) {
            return module?.updateImageUploadStatus?.(id, status);
        }
        return undefined;
    },

    /**
     * Binds a stored image to the feature that carries it — see the module's `bindLocalImage`.
     *
     * @param id - Local image id.
     * @param owner - Layer and client identity of the owning feature.
     */
    async bindLocalImage(
        id: string,
        owner: { layerId: string; localId: string }
    ): Promise<unknown> {
        if (!this._db) await this.init();
        const module = this._ensureModule("Images");
        if (module) {
            return module?.bindLocalImage?.(id, owner);
        }
        return undefined;
    },

    async deleteLocalImage(id: string): Promise<unknown> {
        if (!this._db) await this.init();
        const module = this._ensureModule("Images");
        if (module) {
            return module?.deleteLocalImage?.(id);
        }
        return undefined;
    },

    // 🛑 RELAY ADDED ON 08/08/2026 — the purge existed and was REACHABLE BY NOBODY.
    // `cleanUploadedImages` lived in the `Images` module with no relay here, hence
    // absent from `GeoLeaf.Storage.DB` and the namespace: 0 possible callers, while
    // `storeImageLocally` was writing field photos. The store had a writer and no purge
    // — exactly the damage the header of `db/images.ts` said it wanted to avoid,
    // realised from the other end.
    async cleanUploadedImages(): Promise<unknown> {
        if (!this._db) await this.init();
        const module = this._ensureModule("Images");
        if (module) {
            return module?.cleanUploadedImages?.();
        }
        return undefined;
    },

    /**
     * Closes the database connection
     */
    close() {
        if (this._db && !("_isStub" in this._db)) {
            this._db.close();
        }
        this._db = null;
        this._modules = {};
        this._overlay.clear();
        Log.info("[StorageDB] Database connection closed");
    },
};

// The `if (Log)` guard was dead (Log is a Proxy, always truthy) and it
// wrapped a module-load introspection dump: key counts, the first ten keys, sample
// `typeof` probes. Its arguments were built on EVERY load whatever the log level, since
// `Log.debug` only tests the level once called. Removed; what remains is the one line
// its five sibling `db/` modules also emit.
Log.debug("[StorageDB] Module loaded");

/**
 * Public name of the {@link StorageDB} façade: opens the offline database, wires the
 * `db/` modules through {@link DBModulesRegistry}, and forwards the layer/sync/image/
 * backup/preference operations to whichever module owns each object store.
 *
 * This is the handle `offline-engine-entry.ts` passes to `GeoLeaf.Storage.wireModules()`.
 */
const IndexedDB = StorageDB;

export { IndexedDB };
