/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description In-core public facade for the offline storage engine (S14 Phase B).
 * Exposes {@link Storage} which orchestrates IndexedDB (`DB`), the CacheAPI
 * cache manager (`CacheManager`) and the offline detector (`OfflineDetector`).
 *
 * @remarks
 * The facade is **decoupled from the engine**: it holds no engine code, only
 * references injected via {@link Storage.wireModules}. It self-mounts on
 * `globalThis.GeoLeaf.Storage` at import time (pulled into the boot graph by
 * `globals.storage`, which re-exports this via the thin `geoleaf.storage` facade)
 * so it is present at boot (getters return `null` until wired).
 *
 * The engine is wired by the `offline` capability's dynamic
 * `offline-engine-entry.ts` — the composition root and the **sole** caller of
 * {@link Storage.wireModules} — loaded on demand via
 * `CapabilityRegistry.ensureLoaded("offline")`, off the boot path.
 *
 * `Storage.init(options)` initialises every available sub-module and emits
 * `geoleaf:storage:initialized`. Service Worker registration lives in the `pwa`
 * capability (unified `sw-core.js`) — not here.
 *
 * @see {@link Storage}
 * @version 3.0.0
 */

import { Log } from "../../utils/log/index.js";
import { StorageContract } from "../shared/storage-contract.js";
import { ForgetDeviceContract, type ForgetStep } from "../shared/forget-device-seam.js";
import {
    DB_NAME,
    forgetDevice,
    type ForgetDeviceOptions,
    type ForgetDeviceReport,
} from "./forget-device.js";
import { mayEditLayer } from "../shared/edition-permissions.js";
import { isOfflineEngineExpected } from "../api/offline-engine-expected.js";
import type {
    CacheProfileOptions,
    CacheProfileResult,
    LayerSyncReport,
    PreflightReport,
    SyncStatus,
} from "../../contracts/sync.contract.js";
import { errorMessage } from "../../utils/errors/error-message.js";

interface GeoLeafStorageGlobal {
    GeoLeaf?: {
        _OfflineDetector?: unknown;
        Storage?: unknown;
    };
}

interface StorageInitOptions {
    /** `name` is accepted only as the engine's own: another one is refused, and said. */
    indexedDB?: { name?: string; version?: number };
    cache?: Record<string, unknown>;
    offline?: Record<string, unknown>;
    enableOfflineDetector?: boolean;
}

/**
 * Optimistic-edit module, injected by the offline capability.
 *
 * Structural, like {@link PullLike}: the facade lives in the boot graph, editing in
 * the deferred chunk.
 */
interface EditLike {
    pushOutbox: () => Promise<StoragePushReport>;
    /** Sorties de quarantaine — voir `write/quarantine-api.ts`. */
    requeueQuarantined: (id: string) => Promise<StorageQuarantineOutcome>;
    requeueAll: (reason?: string) => Promise<StorageBatchRequeueOutcome>;
    discardQuarantined: (id: string, confirmedLocalId: string) => Promise<StorageQuarantineOutcome>;
    /**
     * The motives an operator's gesture can lift — `write/quarantine-api.ts`.
     *
     * ⚠️ Optional for the reason the drain triggers are: an engine built before it existed
     * wires a bag without it.
     */
    requeueableReasons?: () => readonly string[];
    applyEdit: (input: {
        layerId: string;
        kind: "create" | "update" | "delete";
        localId?: string;
        feature?: unknown;
        baseVersion?: { kind: "etag" | "timestamp"; value: string } | null;
    }) => Promise<StorageEditReport>;
    /**
     * Drain triggers — `write/outbox-drain-triggers.ts`.
     *
     * ⚠️ **Optional, unlike their neighbours.** An engine built before these existed wires
     * a bag without them, and the facade must stay typable against it: this interface
     * describes what the deferred chunk INJECTS, and injection is a runtime fact.
     */
    armOutboxDrain?: (options?: { pollIntervalMs?: number }) => void;
    disarmOutboxDrain?: () => void;
    requestDrain?: (cause: string) => Promise<StoragePushReport | null>;
    /** Can this device hold a write to that layer? See `write/local-edit-api.ts`. */
    canHoldWrites?: (layerId: string) => boolean;
    /** Why a layer's write address is refused, or `null`. See `write/local-edit-api.ts`. */
    writeAddressRefusal?: (
        layerId: string
    ) => "unreadable" | "query" | "fragment" | "origin" | null;
    /**
     * The v6 conflict archive — `write/conflict-store.ts`.
     *
     * ⚠️ Optional for the reason the drain triggers are: an engine built before the store
     * existed wires a bag without them, and this interface describes what the deferred chunk
     * INJECTS, which is a runtime fact.
     */
    listConflicts?: (
        layerId?: string,
        scope?: { readonly allProfiles?: boolean }
    ) => Promise<StorageConflictRecord[]>;
    clearConflicts?: (
        layerId?: string,
        scope?: { readonly allProfiles?: boolean }
    ) => Promise<boolean>;
}

/**
 * One archived conflict, as the facade hands it out.
 *
 * Structural like its neighbours — the facade lives in the boot graph and must not import
 * the deferred chunk's types. It mirrors `ConflictRecord` of `contracts/sync.contract.ts`,
 * which stays the single definition of the record's meaning.
 */
interface StorageConflictRecord {
    layerId: string;
    localId: string;
    serverId: string | null;
    kind: "create" | "update" | "delete";
    entryId: string;
    detectedAt: number;
    baseVersion: { kind: "etag" | "timestamp"; value: string } | null;
    serverVersion: { kind: "etag" | "timestamp"; value: string } | null;
    serverFeature: Record<string, unknown> | null;
    readOutcome: "read" | "absent" | "unreadable";
    settledBy: "lastWriteWins";
    /** The profile the conflicting write was queued under; absent before 3.18.0. */
    profileId?: string;
}

/**
 * The capability's own UI, injected by the deferred chunk (`ui/sync-banner.ts`).
 *
 * Structural, like {@link EditLike}: the facade lives in the boot graph, the strip reads
 * the outbox and therefore lives with it.
 */
interface OfflineUiLike {
    mountSyncBanner?: (options?: { enabled?: boolean }) => void;
    unmountSyncBanner?: () => void;
}

/**
 * Report of a quarantine exit — mirror of `write/quarantine-api.ts`.
 *
 * `refused` says WHY the exit did not happen, rather than returning a mute `false`:
 * "the cause is not liftable" and "the cause is still there" call for two different
 * operator gestures.
 */
interface StorageQuarantineOutcome {
    readonly ok: boolean;
    readonly refused?: string;
}

/**
 * Report of a batch requeue — mirror of `write/quarantine-api.ts`.
 *
 * `skipped` counts what the rule refused, so a partial outcome is never a silent
 * difference between what was asked and what happened.
 */
interface StorageBatchRequeueOutcome {
    readonly ok: boolean;
    readonly requeued: number;
    readonly skipped: number;
    readonly refused?: string;
}

/** Report returned by {@link Storage.pushOutbox} — mirrors `capabilities/offline/write/push-engine.ts`. */
interface StoragePushReport {
    readonly attempted: number;
    /** Entries walked past, their retry delay not yet elapsed — see the drain. */
    readonly deferred: number;
    /** What stopped the drain before the end of the queue, or `null`. */
    readonly haltedBy: string | null;
    /** Captures walked past for want of a session their layer requires — see the drain. */
    readonly heldForSession: number;
    /** Captures walked past because another session made them — see the drain. */
    readonly heldForOwner: number;
    readonly pushed: number;
    readonly failed: number;
    readonly alreadyPresent: number;
    readonly conflicts: number;
    readonly refused: string | null;
}

/** Report returned by {@link Storage.applyEdit} — mirrors `capabilities/offline/write/local-edit-api.ts`. */
interface StorageEditReport {
    readonly layerId: string;
    readonly localId: string;
    readonly kind: "create" | "update" | "delete";
    readonly entryId: string | null;
    readonly queued: boolean;
    readonly coalescedInto: string | null;
    readonly annulled: boolean;
    readonly refused: string | null;
}

/**
 * Bounded-pull module, injected by the offline capability.
 *
 * Structural rather than imported: the façade lives in the boot graph, the pull lives in the
 * deferred offline chunk. A type-only import would be free at runtime, but naming the chunk
 * here is what makes the next reader believe the façade owns it — it does not.
 */
interface PullLike {
    pullLayer: (
        layerId: string,
        options?: {
            bbox?: [number, number, number, number];
            signal?: AbortSignal;
        }
    ) => Promise<StorageLayerPullReport>;
}

/**
 * The report module, injected by the deferred chunk.
 *
 * ⚠️ **`LayerSyncReport` is IMPORTED from the contract, not re-described here**,
 * unlike {@link StorageLayerPullReport} above. The import is `type`-only hence
 * erased at build: it costs the boot graph nothing, and it avoids opening a second
 * copy of a shape the contract already declares. The duplication lesson — two
 * declarations of one contract do not diverge loudly, they agree and go wrong
 * together.
 */
interface ReportLike {
    buildSyncReport: (now?: number) => Promise<readonly LayerSyncReport[]>;
    /**
     * The queue as a whole — see `write/sync-status.ts`.
     *
     * ⚠️ **Optional, like the drain triggers next door and for the same reason.** An engine
     * built before this existed wires a bag without it, and the facade must stay typable
     * against that bag: this interface describes what the deferred chunk INJECTS, and
     * injection is a runtime fact.
     */
    readSyncStatus?: () => Promise<SyncStatus>;
    /** The pre-departure check — see `report/preflight.ts`. Optional for the same reason. */
    buildPreflight?: () => Promise<PreflightReport>;
    /** The origin rule's verdict for one URL — see `cache/resource-enumerator.ts`. Optional too. */
    prefetchVerdict?: (url: string) => StoragePrefetchVerdict;
}

/**
 * What the origin rule of the offline preparation answers for one URL.
 *
 * Structural, like its neighbours: the facade lives in the boot graph, the rule in the
 * deferred chunk (`capabilities/offline/data-origins.ts`).
 */
interface StoragePrefetchVerdict {
    /** Whether the preparation may download this URL ahead of use. */
    allowed: boolean;
    /** The origin judged — the raw URL when it does not parse, empty with no engine. */
    origin: string;
    /**
     * Why not, on a refusal: `"undeclared"` — a third-party origin no declaration names;
     * `"notPrefetchable"` — declared without `cacheable: true` and `prefetch: true`, an
     * `authenticated` origin included; `"unparsable"`; `"engineUnavailable"` — no offline
     * engine is wired, so nothing is prepared at all.
     */
    reason?: "undeclared" | "notPrefetchable" | "unparsable" | "engineUnavailable";
}

/**
 * The option-list module, injected by the deferred chunk (`capabilities/offline/options/`).
 * The facade never fetches a list itself: it is in the boot graph, the module is not.
 */
interface OptionsLike {
    resolveOptionList: (url: string) => Promise<Array<{ value: string; label: string }> | null>;
}

/** Report returned by {@link Storage.pullLayer} — mirrors `capabilities/offline/pull/layer-pull.ts`. */
interface StorageLayerPullReport {
    readonly layerId: string;
    readonly fetched: number;
    readonly written: number;
    readonly preserved: number;
    readonly unchanged: number;
    readonly removed: number;
    readonly skipped: number;
    readonly capped: boolean;
    readonly aborted: boolean;
    /** True when the source's next page named an origin the profile does not declare. */
    readonly cursorRefused: boolean;
    /** `"delta"`, `"full"`, or `null` when the pull was refused before any request. */
    readonly mode: "full" | "delta" | null;
    readonly refused: string | null;
}

/**
 * Cap on the engine wait in {@link Storage.pullLayer}.
 *
 * Same value and same motive as `OFFLINE_ENGINE_WAIT_MS` in
 * `kernel/geojson/loader/single-layer.ts`: the chunk wires in ~85 ms at measured
 * boot, and `whenReady()` never resolves without `modules.offline`. Paid only when the
 * engine is expected (`isOfflineEngineExpected`); otherwise the refusal is immediate.
 */
const PULL_ENGINE_WAIT_MS = 3000;

/** Why the engine is missing, in the words of the actual cause. */
function _engineMissing(): string {
    return isOfflineEngineExpected()
        ? `offline engine not wired after ${PULL_ENGINE_WAIT_MS} ms.`
        : "offline engine unavailable: `offline` and `pwa` must be embedded and switched on.";
}

/**
 * The engine as this façade drives it. Its lifecycle members are written here — they are
 * the engine's internals, which the namespace does not name. The two relays it reads are a
 * `Pick` of the namespace's declaration, typed from the engine: a signature rewritten here
 * would be checked against nothing.
 */
interface DBLike extends Pick<GeoLeafStorageDB, "getStorageStats" | "getLayersByProfile"> {
    _db?: IDBDatabase | null;
    _dbName?: string;
    _dbVersion?: number;
    init: () => Promise<unknown>;
    close?: () => void;
}

interface CacheManagerLike {
    init: (config: Record<string, unknown>) => void;
    listCachedProfiles: () => Promise<string[]>;
    clearProfile: (profileId: string) => Promise<number>;
    estimateProfileSize: (
        profileId: string
    ) => Promise<{ totalSize: number; totalSizeFormatted?: string }>;
    getStorageQuota: () => Promise<{ available?: number }>;
    /**
     * Downloads a profile's resources and pulls its declared layers. Does not reject on a
     * failed download: the result's `error` and `failedUrls` say what went wrong.
     */
    cacheProfile: (profileId: string, options?: CacheProfileOptions) => Promise<CacheProfileResult>;
    isProfileCached: (profileId: string) => Promise<boolean>;
}

interface OfflineDetectorLike {
    init: (opts: Record<string, unknown>) => void;
    isOnline: () => boolean;
    /**
     * Checks real connectivity, with a ping when one is configured. Named here because the
     * detector's own documentation teaches it through `GeoLeaf.Storage.OfflineDetector`: this
     * view is what the ambient namespace publishes, so a taught member missing from it does
     * not compile.
     */
    checkConnectivity?: () => Promise<boolean>;
    destroy?: () => void;
}

const _g: GeoLeafStorageGlobal =
    typeof globalThis !== "undefined"
        ? (globalThis as unknown as GeoLeafStorageGlobal)
        : typeof window !== "undefined"
          ? window
          : {};
_g.GeoLeaf = _g.GeoLeaf || {};

const Storage = {
    /** Implementation modules injected by `entry.ts` (composition root) at boot. */
    _modules: {} as {
        db?: DBLike;
        cacheManager?: CacheManagerLike;
        cache?: unknown;
        pull?: PullLike;
        report?: ReportLike;
        edit?: EditLike;
        ui?: OfflineUiLike;
        options?: OptionsLike;
    },

    /**
     * Wire the assembled implementation modules into the facade. Called once by
     * `entry.ts` after every sub-module has been imported and assembled.
     */
    wireModules(modules: {
        db?: unknown;
        cacheManager?: unknown;
        cache?: unknown;
        pull?: unknown;
        report?: unknown;
        edit?: unknown;
        ui?: unknown;
        options?: unknown;
    }): void {
        this._modules = modules as {
            db?: DBLike;
            cacheManager?: CacheManagerLike;
            cache?: unknown;
            pull?: PullLike;
            report?: ReportLike;
            edit?: EditLike;
            ui?: OfflineUiLike;
            options?: OptionsLike;
        };
    },

    /**
     * IndexedDB layer accessor — read by `StorageContract.DB`.
     * @returns the IndexedDB module, or `undefined` if the plugin is not loaded.
     */
    get DB(): DBLike | undefined {
        return this._modules.db;
    },

    /**
     * CacheAPI cache manager accessor — read by `StorageContract.CacheManager`.
     * @returns the CacheManager module, or `undefined` if unavailable.
     */
    get CacheManager(): CacheManagerLike | undefined {
        return this._modules.cacheManager;
    },

    /**
     * Network state detector resolved lazily from `globalThis.GeoLeaf`.
     * @returns the OfflineDetector module, or `undefined` if disabled/unavailable.
     */
    get OfflineDetector(): OfflineDetectorLike | undefined {
        return _g.GeoLeaf?._OfflineDetector as OfflineDetectorLike | undefined;
    },

    /**
     * Cache namespace (`{ Storage }`) — read by `StorageContract.Cache`
     * (download-handler, selection-cache, cache-control-zone).
     */
    get Cache(): unknown {
        return this._modules.cache;
    },

    /**
     * Plugin Contract v1 accessor for the IndexedDB layer.
     * @returns the IndexedDB module, or `undefined` if the plugin is not loaded.
     */
    get db(): DBLike | undefined {
        return this.DB;
    },

    /**
     * Plugin Contract v1 accessor for the CacheAPI cache manager.
     * @returns the CacheManager module, or `undefined` if unavailable.
     */
    get cacheManager(): CacheManagerLike | undefined {
        return this.CacheManager;
    },

    /**
     * Plugin Contract v1 accessor for the cache namespace (`{ Storage }`).
     */
    get cache(): unknown {
        return this.Cache;
    },

    /**
     * Initialise every available storage sub-module (IndexedDB, CacheManager, and
     * optionally the offline detector).
     * @param options - per-module options; `enableOfflineDetector` is opt-in (default
     * `false`). `indexedDB.name` is refused, with a warning, when it is not the engine's own. The Service Worker is not started from here: it is the PWA capability's.
     * @returns `true` once all available modules are initialised.
     * @throws if a sub-module initialisation fails.
     * @remarks Emits `geoleaf:storage:initialized` on success.
     */
    async init(options: StorageInitOptions = {}): Promise<boolean> {
        Log.info("[Storage] Initializing storage modules...");

        const { indexedDB = {}, cache = {}, offline = {}, enableOfflineDetector = false } = options;

        try {
            if (this.DB) {
                // 🛑 THE DATABASE IS NOT RENAMED. Under another name, `forgetDevice` emptied a
                // database nobody used and answered that all was erased, and the service
                // worker found no tile: both know the engine's by this one name.
                if (indexedDB.name && indexedDB.name !== DB_NAME) {
                    Log.warn(
                        `[Storage] \`indexedDB.name\` is not accepted: the database stays "${DB_NAME}", the one \`forgetDevice()\` empties.`
                    );
                }
                if (indexedDB.version) this.DB._dbVersion = indexedDB.version;

                await this.DB.init();
                Log.info("[Storage] IndexedDB initialized");
            } else {
                Log.warn("[Storage] IndexedDB module not available");
            }

            if (this.CacheManager) {
                this.CacheManager.init(cache);
                Log.info("[Storage] Cache Manager initialized");
            } else {
                Log.warn("[Storage] Cache Manager module not available");
            }

            if (enableOfflineDetector && this.OfflineDetector) {
                this.OfflineDetector.init(offline);
                Log.info("[Storage] Offline Detector enabled and initialized");
            } else if (!enableOfflineDetector) {
                Log.info("[Storage] Offline Detector disabled (enableOfflineDetector: false)");
            } else {
                Log.warn("[Storage] Offline Detector module not available");
            }

            // Service Worker registration is owned by the core PWA capability now
            // (unified sw-core.js, gated by `modules.pwa.enabled` — S14 Phase A). The
            // storage plugin no longer registers its own SW; the unified SW serves
            // tiles from the IndexedDB `layers` store that this engine fills.

            Log.info("[Storage] All storage modules initialized successfully");

            document.dispatchEvent(new CustomEvent("geoleaf:storage:initialized"));

            return true;
        } catch (error) {
            const errorMsg = `[Storage] Initialization failed: ${errorMessage(error)}`;
            Log.error(errorMsg);
            throw new Error(errorMsg, { cause: error });
        }
    },

    /**
     * @returns `true` when the IndexedDB connection is open. `false` when the browser refuses
     *   storage: the engine then runs on a stand-in that keeps nothing.
     */
    isAvailable(): boolean {
        const db = this.DB?._db;
        return Boolean(db) && !("_isStub" in (db ?? {}));
    },

    /**
     * `true` as soon as the offline engine registered — independently of IndexedDB
     * opening, which {@link isAvailable} tests.
     *
     * ⚠️ Delegation added so `@geoleaf-plugins/offline-ui` stops importing
     * `StorageContract`. The contract is a SINGLETON whose state is a module-scoped
     * `let`: a plugin loaded as `<script type="module">` has its own graph and
     * cannot share it. The copy it embedded was never initialised — this member
     * gives it the real one, through the namespace.
     */
    isPluginLoaded(): boolean {
        return StorageContract.isPluginLoaded();
    },

    /**
     * Resolves when the offline engine is ready to drive.
     *
     * ⚠️ NEVER resolves while `modules.offline` is disabled — the engine does not
     * load, and UI actions awaiting it defer indefinitely. That is the contract's
     * behaviour, taken as-is. Same delegation motive as {@link isPluginLoaded}.
     */
    whenReady(): Promise<void> {
        return StorageContract.whenReady();
    },

    /**
     * Pulls a declared layer's entities into the local `features` store.
     *
     * Bounded by the layer's `offline.maxFeatures` and, optionally, by a bounding box.
     * Downloading NEVER grants write access: the records land as `synced` and no queue entry
     * is created (invariant S6 of the sync contract).
     *
     * A layer that is on the map and declares `offline.enabled` is given what the store
     * holds as the pull ends: the map follows without a reload, and `geoleaf:layer:updated`
     * announces it. Since 3.15.0 — the layer kept its previous drawing until the next load.
     *
     * ⏱ **Waits for the engine, but not indefinitely.** The implementation lives in
     * the offline chunk, loaded via `import()` **after** boot — calling it at the
     * first frame would find it absent. The race is bounded by
     * {@link PULL_ENGINE_WAIT_MS} because `StorageContract.whenReady()` **never
     * resolves** when `modules.offline` is disabled: unbounded, the call would hang
     * forever on an engine-less variant.
     *
     * ⚠️ Unlike the layer read, there is **no network fallback** here. A pull
     * without an engine must SAY SO — `refused: "engineUnavailable"` — and not
     * return a zero nothing distinguishes from an empty layer.
     *
     * @param layerId - Identifier of the layer to pull.
     * @param options - `bbox` extent and abort signal.
     * @returns The pull report; `refused` is non-null when nothing was written.
     * @example
     * const report = await GeoLeaf?.Storage?.pullLayer?.("carnet");
     * console.info(report?.written, report?.preserved, report?.capped);
     */
    async pullLayer(
        layerId: string,
        options?: { bbox?: [number, number, number, number]; signal?: AbortSignal }
    ): Promise<StorageLayerPullReport> {
        if (!this._modules.pull && isOfflineEngineExpected()) {
            let timer: ReturnType<typeof setTimeout> | undefined;
            const timedOut = new Promise<void>((resolve) => {
                timer = setTimeout(resolve, PULL_ENGINE_WAIT_MS);
            });
            await Promise.race([StorageContract.whenReady(), timedOut]);
            if (timer) clearTimeout(timer);
        }

        const pull = this._modules.pull;
        if (!pull) {
            Log.warn(`[GeoLeaf.Storage] pullLayer("${layerId}") — ${_engineMissing()}`);
            return {
                layerId,
                fetched: 0,
                written: 0,
                preserved: 0,
                unchanged: 0,
                removed: 0,
                skipped: 0,
                capped: false,
                aborted: false,
                cursorRefused: false,
                mode: null,
                refused: "engineUnavailable",
            };
        }
        return pull.pullLayer(layerId, options);
    },

    /**
     * Applies an edit locally AND queues it for the server — the optimistic write.
     *
     * The entity goes into the `features` store and the operation into the
     * `outbox`, **in a single transaction**: a field capture has no other copy, and
     * a half-done write would be undetectable after the fact.
     *
     * ⚠️ **Nothing written here confers editability** — on the contrary, the call is
     * REFUSED, with its motive, when the layer is not modifiable online. Downloading
     * a layer never made a layer modifiable.
     *
     * Bounded engine wait, same motive as {@link Storage.pullLayer}: the offline
     * chunk is deferred, and `whenReady()` never resolves without
     * `modules.offline`.
     *
     * @param input - The layer, operation kind, identity and entity. For an existing entity the
     *   identity may be the server one the map shows: the store resolves it to its own key. The
     *   entity may be partial: its `properties` are merged over the stored ones, and the stored
     *   geometry is kept when it carries none.
     * @returns The report: entry created, merged, or cancelled; `localId` is the key the edit
     *   landed on; `refused` carries the motive.
     * @example
     * const report = await GeoLeaf?.Storage?.applyEdit?.({
     *     layerId: "carnet", kind: "update", localId: "loc:abc", feature
     * });
     * console.info(report?.queued, report?.coalescedInto);
     */
    async applyEdit(input: {
        layerId: string;
        kind: "create" | "update" | "delete";
        localId?: string;
        feature?: unknown;
        baseVersion?: { kind: "etag" | "timestamp"; value: string } | null;
    }): Promise<StorageEditReport> {
        if (!this._modules.edit && isOfflineEngineExpected()) {
            let timer: ReturnType<typeof setTimeout> | undefined;
            const timedOut = new Promise<void>((resolve) => {
                timer = setTimeout(resolve, PULL_ENGINE_WAIT_MS);
            });
            await Promise.race([StorageContract.whenReady(), timedOut]);
            if (timer) clearTimeout(timer);
        }

        const edit = this._modules.edit;
        if (!edit) {
            Log.warn(`[GeoLeaf.Storage] applyEdit("${input.layerId}") — ${_engineMissing()}`);
            return {
                layerId: input.layerId,
                localId: input.localId ?? "",
                kind: input.kind,
                entryId: null,
                queued: false,
                coalescedInto: null,
                annulled: false,
                refused: "engineUnavailable",
            };
        }
        return edit.applyEdit(input);
    },

    /**
     * Does the layer grant this operation? — to consult BEFORE writing.
     *
     * 🛑 **It is SYNCHRONOUS AND ENGINE-LESS, deliberately.**
     * The permission is read from the active profile, not IndexedDB: routing it
     * through the `edit` bag (like {@link Storage.applyEdit}) would have made it
     * unavailable when the offline chunk is not loaded — i.e. **exactly** the case
     * that carried the hole, `@geoleaf-plugins/editor` declaring `requires: []` and
     * running in `persistence.mode: "online"` without this engine.
     *
     * ⚠️ **Does not replace `applyEdit`'s guard, it precedes it.** `applyEdit`
     * keeps refusing on its own account: a caller not consulting this predicate
     * bypasses nothing. Both apply `grantsEdition`, the same function.
     *
     * ⚠️ An unknown layer yields `false` — refuse the unknown, otherwise a typo in
     * an identifier would amount to authorisation.
     *
     * @param layerId - The layer identifier from the active profile.
     * @param kind - The submitted operation.
     * @returns `true` only when the layer literally grants this operation.
     * @example
     * if (GeoLeaf?.Storage?.mayEdit?.("reference-points", "delete")) {
     *     console.info("la couche accorde la suppression");
     * }
     */
    mayEdit(layerId: string, kind: "create" | "update" | "delete"): boolean {
        return mayEditLayer(layerId, kind);
    },

    /**
     * Drains the outbox: pushes every queued edit and reconciles server identities (4.5).
     *
     * ⚠️ **Runs in the PAGE, never in the Service Worker** — contract point 5. The
     * connector's `fetch` patch lives in the page; a replay from the worker does not
     * see it and would leave without a token. That is the motive that removed the
     * Background Sync path.
     *
     * Does not throw: a failing entry stays queued, `failed` not being terminal.
     *
     * @returns The drain tally; `refused` is non-null when the engine is not wired.
     * @example
     * const report = await GeoLeaf?.Storage?.pushOutbox?.();
     * console.info(report?.pushed, report?.failed);
     */
    async pushOutbox(): Promise<StoragePushReport> {
        const edit = this._modules.edit;
        if (!edit) {
            Log.warn("[GeoLeaf.Storage] pushOutbox — offline engine not wired.");
            return {
                attempted: 0,
                deferred: 0,
                haltedBy: null,
                heldForSession: 0,
                heldForOwner: 0,
                pushed: 0,
                failed: 0,
                alreadyPresent: 0,
                conflicts: 0,
                refused: "engineUnavailable",
            };
        }
        return edit.pushOutbox();
    },

    /**
     * Arms the drain triggers — lifecycle only, hence the underscore.
     *
     * 🛑 **UNDERSCORED ON PURPOSE, AND IT IS NOT SHYNESS.** `namespace-surface.mjs` drops
     * `_`-prefixed members from the measured surface, so the golden master and
     * `EXPECTED_FACADE_MEMBERS` do not move for a lifecycle concern. A public
     * `armOutboxDrain()` would be a promise to integrators that arming is theirs to make —
     * it is not: the capability arms once its storage is ready, and calling it from
     * outside could only duplicate that.
     *
     * @param options - `{ pollIntervalMs }`, from `modules.offline.drain`.
     */
    _armOutboxDrain(options?: { pollIntervalMs?: number }): void {
        this._modules.edit?.armOutboxDrain?.(options);
    },

    /**
     * Can a write to `layerId` be HELD here, to be sent later?
     *
     * 🛑 **THE PREDICATE THAT MAKES ONE WRITE PATH SAFE — and its first draft asked the
     * wrong question.** It asked whether the DRAIN could push the layer, and answered
     * `false` when the layer declared no `write` target, so a caller sent those writes down
     * its own online path. The E2E suite refuted it on the shipped bundle: deliverables have
     * their write endpoints stripped, so nothing was holdable there and an offline save
     * stopped reaching the outbox. **Holding beats losing** — a held capture is visible,
     * counted, and eventually set aside with a named motive; one sent to a dead endpoint is
     * gone.
     *
     * `false` when the engine is not wired at all — the capability is opt-in, so a caller
     * must be able to learn that the queue simply does not exist here.
     *
     * @param layerId - The layer about to be written to.
     * @returns `true` when a local write will be accepted and kept.
     * @example
     * const held = GeoLeaf?.Storage?.canQueueWrites?.("carnet") ?? false;
     * if (!held) console.warn("no local queue for this layer");
     */
    canQueueWrites(layerId: string): boolean {
        return this._modules.edit?.canHoldWrites?.(layerId) === true;
    },

    /**
     * Why the address `layerId` declares for its writes is refused, or `null`.
     *
     * A capture on such a layer is held, then set aside at the next pass: nothing is sent to
     * an address that carries a query or a fragment, that cannot be read as `http(s)`, or
     * whose origin the host does not let the page write to (`GeoLeaf.Sync.setWriteOrigins`).
     * A form asks this when the layer is chosen, so the user learns it before entering
     * anything.
     *
     * `null` when the address is sound — and also for a layer that declares no write address or
     * whose `write.enabled` is not `true`, for one the profile does not know, and when the engine is not wired: there is then
     * nothing to judge.
     *
     * @param layerId - The layer about to be written to.
     * @returns `"unreadable"`, `"query"`, `"fragment"` or `"origin"`; else `null`.
     * @example
     * const refusal = GeoLeaf?.Storage?.getWriteAddressRefusal?.("carnet") ?? null;
     * if (refusal) console.warn(`captures on this layer will not be sent (${refusal})`);
     */
    getWriteAddressRefusal(layerId: string): "unreadable" | "query" | "fragment" | "origin" | null {
        return this._modules.edit?.writeAddressRefusal?.(layerId) ?? null;
    },

    /** Releases the drain triggers — the capability's teardown owes this. */
    _disarmOutboxDrain(): void {
        this._modules.edit?.disarmOutboxDrain?.();
    },

    /**
     * Mounts the permanent sync strip — lifecycle only, hence the underscore.
     *
     * @param options - `{ enabled }`, from `modules.offline.banner`.
     */
    _mountSyncBanner(options?: { enabled?: boolean }): void {
        this._modules.ui?.mountSyncBanner?.(options);
    },

    /** Removes the sync strip and its listeners. */
    _unmountSyncBanner(): void {
        this._modules.ui?.unmountSyncBanner?.();
    },

    /**
     * Asks for a drain now — used by a write that has just landed in the queue.
     *
     * ⚠️ Fire-and-forget by design: a caller that awaited it would tie its own latency to
     * the network, which is the very coupling the outbox exists to break. The exception is a
     * button that says what the send did: it reads the tally this resolves to.
     *
     * @param cause - What asked. `"banner"`, `"cache-modal"` and `"button"` are a person's
     *   press: they try what is still in its retry delay, once.
     * @returns The tally of the pass, or `null` when none ran for this call.
     */
    async _requestOutboxDrain(cause = "write"): Promise<StoragePushReport | null> {
        return (await this._modules.edit?.requestDrain?.(cause)) ?? null;
    },

    /**
     * Requeues a quarantined entry, when its cause is LIFTED.
     *
     * Reserved for motives whose cause can be observed as lifted —
     * `retryBudgetExhausted`, `layerNoLongerWritable`, `notImplementedByServer`,
     * `authRequired` and `dialectNotSupported`. The other two, `deletedOnServer` and
     * `rejectedByServer`, name a server fact no local gesture undoes: their exit is
     * {@link Storage.discardQuarantined}. A requeued entry starts a fresh replay budget.
     *
     * An entry that goes back is announced — `geoleaf:offline:quarantine-exited`, with
     * `exit: "requeued"` — and a pass is asked for: no `pushOutbox()` has to follow.
     *
     * @param id - The entry's contract identifier.
     * @returns `{ok}` and, on refusal, its motive.
     * @example
     * const out = await GeoLeaf?.Storage?.requeueQuarantined?.("create:sites:loc:abc:1");
     * if (!out?.ok) console.warn(out?.refused);
     */
    async requeueQuarantined(id: string): Promise<StorageQuarantineOutcome> {
        const edit = this._modules.edit;
        if (!edit) {
            Log.warn("[GeoLeaf.Storage] requeueQuarantined — offline engine not wired.");
            return { ok: false, refused: "engineUnavailable" };
        }
        return edit.requeueQuarantined(id);
    },

    /**
     * Requeues EVERY requeueable quarantined entry, in one gesture.
     *
     * 🛑 **The per-entry exit takes a contract id, which nothing displays** — so the
     * only way to use it was to list the queue in a console. Yet what produces
     * quarantines is never one entry: an expired token or a maintenance window sets
     * aside a whole tour's captures at once.
     *
     * The rule that decides stays {@link Storage.requeueQuarantined}'s — motive
     * requeueable, cause observed as lifted — so what it refuses is COUNTED in
     * `skipped`, never silently taken.
     *
     * The gesture is announced ONCE, whatever the number of entries it brings back
     * (`geoleaf:offline:quarantine-exited`), and asks for one pass. Bringing nothing back
     * announces nothing.
     *
     * @param reason - Restrict to this motive; omitted, every requeueable entry. Only the active
     *   profile's entries are taken: another profile's stay set aside, uncounted.
     * @returns How many came back, how many the rule left, or the refusal.
     * @example
     * const out = await GeoLeaf?.Storage?.requeueAll?.("retryBudgetExhausted");
     * console.info(`${out?.requeued ?? 0} saisie(s) remise(s) en file`);
     */
    async requeueAll(reason?: string): Promise<StorageBatchRequeueOutcome> {
        const edit = this._modules.edit;
        if (!edit) {
            Log.warn("[GeoLeaf.Storage] requeueAll — offline engine not wired.");
            return { ok: false, requeued: 0, skipped: 0, refused: "engineUnavailable" };
        }
        return edit.requeueAll(reason);
    },

    /**
     * Destroys a quarantined entry, on EXPLICIT confirmation — or one that waits for another
     * person's session (`heldForOwner` in `listPendingEdits`), which nobody present can send.
     * Any other waiting entry is refused (`notQuarantined`).
     *
     * 🛑 `confirmedLocalId` must be the entry's `localId` — a value the caller only
     * knows by having LISTED it. That is what makes it structurally true that the
     * capture was enumerated before being discarded, as `ServerDeletionPolicy`
     * requires since its amendment: what the contract forbids is the loss the
     * operator did not SEE.
     *
     * The entity's local record then returns to the server's truth, unless another queue
     * entry still names it: removed when the server has nothing to give back (a creation that
     * never landed, `deletedOnServer`), marked `synced` otherwise, so the next pull replaces it.
     *
     * A destroyed entry is announced — `geoleaf:offline:quarantine-exited`, with
     * `exit: "discarded"` — once the local record has settled. No pass follows: nothing is left
     * to send.
     *
     * @param id - The entry's contract identifier.
     * @param confirmedLocalId - This entry's `localId`, as the caller read it.
     * @returns `{ok}` and, on refusal, its motive.
     * @example
     * const listed = (await GeoLeaf?.Storage?.DB?.listPendingEdits?.()) ?? [];
     * const e = listed.find((p) => p.state === "quarantined");
     * if (e) await GeoLeaf?.Storage?.discardQuarantined?.(e.entryId, e.localId);
     */
    async discardQuarantined(
        id: string,
        confirmedLocalId: string
    ): Promise<StorageQuarantineOutcome> {
        const edit = this._modules.edit;
        if (!edit) {
            Log.warn("[GeoLeaf.Storage] discardQuarantined — offline engine not wired.");
            return { ok: false, refused: "engineUnavailable" };
        }
        return edit.discardQuarantined(id, confirmedLocalId);
    },

    /**
     * Which quarantine motives an operator's gesture can lift.
     *
     * 🛑 **ONE AUTHOR FOR THE RULE.** A window offering "retry all (motive X)" must know
     * which motives that sentence is true for BEFORE the click — a button that does nothing
     * when pressed teaches the user to stop pressing it. Without this read every surface
     * would hard-code the list, and a plugin cannot import the core (`INV-NS`), so its copy
     * would diverge unfalsifiably.
     *
     * ⚠️ It does NOT promise an entry will come back: {@link Storage.requeueQuarantined}
     * still verifies that the cause is observed as lifted where that is checkable. It says
     * which motives have an exit at all — the others exit through
     * {@link Storage.discardQuarantined}.
     *
     * @returns The requeueable motives — empty when the offline engine is not wired.
     * @example
     * const exits = GeoLeaf?.Storage?.requeueableReasons?.() ?? [];
     * if (exits.includes("retryBudgetExhausted")) {
     *     await GeoLeaf?.Storage?.requeueAll?.("retryBudgetExhausted");
     * }
     */
    requeueableReasons(): readonly string[] {
        const edit = this._modules.edit;
        if (!edit?.requeueableReasons) {
            Log.warn("[GeoLeaf.Storage] requeueableReasons — offline engine not wired.");
            return [];
        }
        return edit.requeueableReasons();
    },

    /**
     * The versions a settled conflict CRUSHED, and that the device kept (v6 store).
     *
     * 🛑 **`lastWriteWins` overwrites, and until 17/09/2026 it overwrote BLIND.** The drain
     * detected the conflict and logged it, then re-sent the write unfiltered without ever
     * reading the row it was about to destroy. After a settled update the server still holds
     * a row; after a settled DELETE it holds nothing, and neither did anything else.
     *
     * ⚠️ **One record per entity**: a second conflict on the same entity replaces the first.
     * That is the store's bound — nothing evicts it, so the key is what keeps it finite.
     *
     * ⚠️ `readOutcome` says how much of the crushed row could be established. `"unreadable"`
     * means the overwrite happened anyway and the version is lost — recorded rather than
     * invented, because making the write depend on a read the server may not grant would
     * repeal the policy in silence.
     *
     * ⚠️ **Only the active profile's conflicts, unless asked otherwise.** The archive is shared
     * by every profile of the origin; a conflict belongs to the profile its write was queued
     * under (`profileId`). One archived before 3.18.0 has none, and is listed under every
     * profile.
     *
     * @param layerId - Restrict to this layer; omitted, every layer.
     * @param scope - `allProfiles: true` lists every profile's conflicts, each with its
     *   `profileId`.
     * @returns The archived conflicts — empty when the offline engine is not wired.
     * @example
     * const crushed = await GeoLeaf?.Storage?.listConflicts?.("sites");
     * console.info(`${crushed?.length ?? 0} version(s) écrasée(s) conservée(s)`);
     */
    async listConflicts(
        layerId?: string,
        scope?: { readonly allProfiles?: boolean }
    ): Promise<StorageConflictRecord[]> {
        const edit = this._modules.edit;
        if (!edit?.listConflicts) {
            Log.warn("[GeoLeaf.Storage] listConflicts — offline engine not wired.");
            return [];
        }
        return edit.listConflicts(layerId, scope);
    },

    /**
     * Drops the archived conflicts of one layer, or all of them.
     *
     * ⚠️ **The only purge there is, and its being manual is deliberate.** `db/eviction.ts`
     * names one store (`layers`), so nothing reclaims this one on its own — the same
     * property that keeps unsynchronised work out of eviction's reach.
     *
     * ⚠️ **Only the active profile's conflicts, unless asked otherwise** — the scope
     * {@link Storage.listConflicts} reads: a purge under one profile must not erase what
     * another profile's operator has not looked at yet.
     *
     * @param layerId - Restrict to this layer; omitted, every layer.
     * @param scope - `allProfiles: true` purges every profile's conflicts.
     * @returns `true` when the purge ran, `false` when the engine is not wired.
     * @example
     * await GeoLeaf?.Storage?.clearConflicts?.("sites");
     */
    async clearConflicts(
        layerId?: string,
        scope?: { readonly allProfiles?: boolean }
    ): Promise<boolean> {
        const edit = this._modules.edit;
        if (!edit?.clearConflicts) {
            Log.warn("[GeoLeaf.Storage] clearConflicts — offline engine not wired.");
            return false;
        }
        return edit.clearConflicts(layerId, scope);
    },

    /**
     * Reports, layer by layer, what offline really has at hand.
     *
     * 🛑 **The case it exists to make visible**: a layer that declares a pull source
     * (`offline.source`) but was never pulled. The contract describes it as "the case with
     * no observable until the outage" — everything works, until the field. It shows up here
     * as `declaredNeverPulled`. A layer read from the local store with no source has nothing
     * to pull, and is `notDeclared`.
     *
     * Never throws. With no engine wired, returns an **empty** array rather than a
     * reassuring report: a report saying "all is well" having read nothing would be
     * worse than no report, since it would believe itself complete.
     *
     * @returns One report per active-profile layer; empty when the engine is not wired.
     * @example
     * const report = await GeoLeaf?.Storage?.getSyncReport?.();
     * const jamais = report?.filter((r) => r.status === "declaredNeverPulled") ?? [];
     * if (jamais.length) console.warn("déclarées hors-ligne, jamais rapatriées :", jamais);
     */
    async getSyncReport(): Promise<readonly LayerSyncReport[]> {
        const report = this._modules.report;
        if (!report) {
            Log.warn("[GeoLeaf.Storage] getSyncReport — offline engine not wired.");
            return [];
        }
        return report.buildSyncReport();
    },

    /**
     * "Can I leave?" — what a device must be read for before going off-network, in one read.
     *
     * Assembles facts that each had their own door — the per-layer report, the queue, the
     * quota, the last preparation (when it ran, what failed, which zooms of a basemap were
     * left out) — and one that had none: whether the browser keeps this origin's data
     * (`navigator.storage.persisted()`, which the PWA requested at boot and only logged).
     * `verdict` says what they mean together: `notReady` when the device was never prepared
     * or a layer declaring something to pull is not on it, `degraded` when the device can
     * leave with something missing or evictable, `ready` otherwise. The write session is
     * reported as its holder tells it — the core never reads the token.
     *
     * Never throws. With no engine wired, it answers `null` rather than a report that would
     * reassure without having read anything. Since 3.10.0.
     *
     * @returns The check, or `null` when the engine is not wired.
     * @example
     * const check = await GeoLeaf?.Storage?.preflight?.();
     * if (check?.verdict === "notReady") {
     *     const missing = check.layers.filter((l) => l.status === "declaredNeverPulled");
     *     console.warn("not on the device:", missing.map((l) => l.layerId));
     * }
     */
    async preflight(): Promise<PreflightReport | null> {
        const build = this._modules.report?.buildPreflight;
        if (!build) {
            Log.warn("[GeoLeaf.Storage] preflight — offline engine not wired.");
            return null;
        }
        return build();
    },

    /**
     * "Forget this device" — erases what GeoLeaf keeps on it, for a device handed to someone
     * else.
     *
     * Erased: what each plugin registered a step for ({@link Storage.registerForgetStep}) — a
     * plugin loaded on demand that registered one in an earlier page is loaded for it, and named
     * in `failed` when it cannot be (off-network, say) —, every store of the offline database (entities, write queue, conflicts, local images, metadata,
     * preferences), the service worker's caches (tiles, profile resources, responses kept at run
     * time), the core's own `localStorage` and `sessionStorage` keys (theme, profile, palette,
     * language, dismissed install prompts), and the log's record.
     *
     * Kept: the cache of the application shell and the worker's registration, so the page still
     * opens off-network; whatever the host page stored itself; the data of a plugin that
     * registered no step. The write session is ended only by whoever holds the token and
     * registered a step for it — a host that hands its own token over signs out by its own
     * means.
     *
     * 🛑 **It refuses while captures wait.** A queued capture no server has exists nowhere else:
     * by default nothing is erased and the answer is `forgotten: false`, with their count in
     * `unsent` (`null` when the queue cannot be read). `discardUnsent: true` erases them too.
     *
     * Works without the offline engine. A part that fails does not stop the others — `failed`
     * names it — and the call never throws. The database is emptied, not deleted, so this page
     * keeps working; views already drawn still show what they loaded, so reload before handing
     * the device over. Since 3.32.0.
     *
     * @param options - `discardUnsent` to erase captures that were never sent.
     * @returns What was erased, what failed, and the unsent captures found.
     * @example
     * const report = await GeoLeaf?.Storage?.forgetDevice?.();
     * if (report && !report.forgotten) {
     *     console.warn(`${report.unsent ?? "unknown"} capture(s) not sent yet — nothing erased`);
     * }
     */
    async forgetDevice(options: ForgetDeviceOptions = {}): Promise<ForgetDeviceReport> {
        return forgetDevice(options);
    },

    /**
     * Registers what a plugin erases of its own when the device is forgotten; `null` removes
     * the step.
     *
     * The core erases what the core wrote. An identifier, a drawing or a database a plugin
     * keeps is that plugin's to erase: it says how, here, at its own evaluation.
     * {@link Storage.forgetDevice} runs every step before erasing its own part, reports each as
     * `plugin:<id>`, and a step that throws is reported in `failed` without stopping the rest.
     * A step is not run when the call refuses.
     *
     * @param id - Stable identifier of the step, e.g. the plugin's id.
     * @param step - Erases the plugin's data, synchronously or with a promise; `null` unregisters.
     * @example
     * GeoLeaf?.Storage?.registerForgetStep?.("my-plugin", () => {
     *     localStorage.removeItem("my-plugin.draft");
     * });
     */
    registerForgetStep(id: string, step: ForgetStep | null): void {
        ForgetDeviceContract.register(id, step);
    },

    /**
     * Will the offline preparation download this URL — and if not, why?
     *
     * The preparation only downloads a basemap or a tiled layer from the application's own
     * origin while it is undeclared, or from an origin declared `cacheable: true` and
     * `prefetch: true` in `modules.offline.dataOrigins`. The refusal used to be a console
     * warning during the download: an interface offering the basemap could neither know it
     * beforehand nor say it afterwards. This is the same rule, asked before.
     *
     * `url` may be a tile URL TEMPLATE: it is judged on the concrete tile the preparation
     * would request (`{s}` read as `a`).
     *
     * ⚠️ One URL, one verdict. A vector basemap is judged twice by the preparation — its
     * style, then the tiles, glyphs and sprite the style names, which may live on other
     * origins: a favourable verdict on the style URL does not promise everything behind it.
     * What a download actually left out is in its result, `preparation.refusedOrigins`.
     *
     * Never throws. With no engine wired it answers a refusal — nothing is prepared at all.
     * Since 3.15.0.
     *
     * @param url - A resource URL, a tile URL template, or a style URL.
     * @returns `allowed`, the `origin` judged and, on a refusal, its `reason`.
     * @example
     * const verdict = GeoLeaf?.Storage?.prefetchVerdict?.(
     *     "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
     * );
     * if (verdict && !verdict.allowed) {
     *     console.warn(`not prepared: ${verdict.origin} (${verdict.reason})`);
     * }
     */
    prefetchVerdict(url: string): StoragePrefetchVerdict {
        const verdict = this._modules.report?.prefetchVerdict;
        if (!verdict) {
            Log.warn("[GeoLeaf.Storage] prefetchVerdict — offline engine not wired.");
            return { allowed: false, origin: "", reason: "engineUnavailable" };
        }
        return verdict(url);
    },

    /**
     * What the write queue still owes, as a whole.
     *
     * 🛑 **THE SINGLE READ, AND IT IS PUBLIC BECAUSE A PLUGIN NEEDED IT.** The sync strip had
     * its own private version; `offline-ui`'s modal has to show the same four numbers, and it
     * cannot reach that one — deep imports of `@geoleaf/core` are bundled as a COPY, whose
     * `StorageContract` singleton nothing in the plugin's graph initialises, so the copy would
     * read an outbox that stays empty forever. Publishing the read is what stops the two from drifting.
     *
     * ⚠️ **`owed` and `quarantined` are disjoint.** An entry set aside is blocked, not owed;
     * adding them would report work the drain will never do.
     *
     * Never throws. With no engine wired it answers zeros and `null` — which is what "there is
     * no queue on this device" actually looks like, the capability being opt-in.
     *
     * @returns Network state, entries owed, entries set aside, and the last accepted push.
     * @example
     * const s = await GeoLeaf?.Storage?.getSyncStatus?.();
     * if (s?.owed) console.warn(`${s.owed} écriture(s) encore dues`);
     */
    async getSyncStatus(): Promise<SyncStatus> {
        const read = this._modules.report?.readSyncStatus;
        if (!read) {
            return {
                online: typeof navigator === "undefined" || navigator.onLine !== false,
                owed: 0,
                quarantined: 0,
                lastSyncAt: null,
            };
        }
        return read();
    },

    /**
     * The choices of a dropdown declared by URL (`fetchOptions`) — held on the device first,
     * fetched and kept otherwise when the network is there.
     *
     * A form that works off-network needs its lists: they are kept where the cache budget
     * evicts nothing (the `preferences` store), filled by the offline preparation
     * (`CacheManager.cacheProfile`) and by any form opened online. A held list is answered
     * at once, and refreshed behind the answer while online. The request is the page's own
     * `fetch`, so a connector that authenticates its origin authenticates it too.
     *
     * Never throws. It answers `null` — with no engine wired, when nothing is held off-network,
     * or when the list cannot be fetched — and the caller then fetches the URL itself, which is
     * what a dropdown with no resolver does. Since 3.10.0.
     *
     * @param url - The list's URL, as the field declares it.
     * @returns The choices, or `null`.
     * @example
     * const choices = await GeoLeaf?.Storage?.resolveOptions?.("lists/statut.json");
     * if (choices) console.log(choices.map((c) => c.label));
     */
    async resolveOptions(url: string): Promise<Array<{ value: string; label: string }> | null> {
        const options = this._modules.options;
        if (!options?.resolveOptionList) return null;
        try {
            return await options.resolveOptionList(url);
        } catch (err) {
            Log.warn("[GeoLeaf.Storage] resolveOptions:", errorMessage(err));
            return null;
        }
    },

    /**
     * @returns `true` when offline — uses the OfflineDetector if present,
     * otherwise falls back to `navigator.onLine`.
     */
    isOffline(): boolean {
        return this.OfflineDetector ? !this.OfflineDetector.isOnline() : !navigator.onLine;
    },

    /**
     * Aggregate storage usage across IndexedDB and the cache manager.
     *
     * ⚠️ **`features` and `outbox` are counted since 03/08/2026.** This method read
     * only `layersCount` and `syncQueueCount` — the two v3 stores — so after a pull
     * of 27 entities it still reported 0, and `offline-ui` displayed that zero. Not
     * observable while `features` had no writer: the zero was TRUE. It became false
     * the day the pull landed.
     *
     * 🛑 **The `sync: { pending, failed }` block is REMOVED.** Its only source was
     * `syncQueueCount`, i.e. the v3 store nobody wrote any more: it reported `0` in
     * all circumstances, and `failed` was never assigned at all. The real tally of
     * owed writes is `outbox.count` above, and the per-state breakdown is
     * {@link StorageDB.getSyncCounts}, which yields `pendingCount` and
     * `quarantinedCount` per layer.
     *
     * @returns storage quota/usage, layer counts (total + per profile), entity, outbox and
     * conflict counts, cached profile ids and the online flag.
     * @remarks Never throws — errors are logged and partial stats returned.
     */
    async getStats(): Promise<{
        storage: { used: number; quota: number; percentage: number };
        layers: { count: number; byProfile: Record<string, number> };
        features: { count: number };
        outbox: { count: number };
        /**
         * Versions a settled conflict crushed and the device kept (v6).
         *
         * ⚠️ Counted for the reason `features` and `outbox` are: nothing evicts this store,
         * so it is the second one whose growth no quota mechanism will ever report.
         */
        conflicts: { count: number };
        cache: { profiles: string[] };
        online: boolean;
    }> {
        const stats = {
            storage: { used: 0, quota: 0, percentage: 0 },
            layers: { count: 0, byProfile: {} as Record<string, number> },
            features: { count: 0 },
            outbox: { count: 0 },
            conflicts: { count: 0 },
            cache: { profiles: [] as string[] },
            online: true,
        };

        try {
            if (this.DB && this.DB.getStorageStats) {
                const dbStats = await this.DB.getStorageStats();
                stats.storage.used = dbStats.used;
                stats.storage.quota = dbStats.quota;
                stats.storage.percentage = dbStats.percentage;
                stats.layers.count = dbStats.layersCount ?? 0;
                stats.features.count = dbStats.featuresCount ?? 0;
                stats.outbox.count = dbStats.outboxCount ?? 0;
                stats.conflicts.count = dbStats.conflictsCount ?? 0;
            }

            if (this.CacheManager) {
                const cachedProfiles = await this.CacheManager.listCachedProfiles();
                stats.cache.profiles = cachedProfiles;

                if (this.DB?.getLayersByProfile) {
                    for (const profileId of cachedProfiles) {
                        const layers = await this.DB.getLayersByProfile(profileId);
                        stats.layers.byProfile[profileId] = Array.isArray(layers)
                            ? layers.length
                            : 0;
                    }
                }
            }

            if (this.OfflineDetector?.isOnline) {
                stats.online = this.OfflineDetector.isOnline();
            }
        } catch (error) {
            Log.error(`[Storage] Failed to get stats: ${errorMessage(error)}`);
        }

        return stats;
    },

    /**
     * Wipe every cached profile plus the `preferences` and `metadata` IndexedDB stores.
     * Field captures are never touched: `features` and `outbox` are left as they are.
     * @throws if the IndexedDB transaction fails.
     * @remarks Emits `geoleaf:storage:cleared` on success.
     */
    async clearAll(): Promise<void> {
        Log.warn("[Storage] Clearing all storage data...");

        try {
            if (this.CacheManager) {
                const profiles = await this.CacheManager.listCachedProfiles();
                for (const profileId of profiles) {
                    await this.CacheManager.clearProfile(profileId);
                }
            }

            const db = this.DB;
            if (db?._db && typeof db._db.transaction === "function") {
                // ⚠️ `sync_queue` used to be listed here; the store is removed, and
                // naming it in the transaction would make it THROW on a fresh
                // database. `features` and `outbox` stay deliberately absent: this
                // method's rule is to never destroy a field capture.
                const transaction = db._db.transaction(["preferences", "metadata"], "readwrite");

                transaction.objectStore("preferences").clear();
                transaction.objectStore("metadata").clear();

                await new Promise<void>((resolve, reject) => {
                    transaction.oncomplete = () => resolve();
                    transaction.onerror = () => reject(transaction.error);
                });
            }

            Log.info("[Storage] All storage data cleared");

            document.dispatchEvent(new CustomEvent("geoleaf:storage:cleared"));
        } catch (error) {
            Log.error(`[Storage] Failed to clear all: ${errorMessage(error)}`);
            throw error;
        }
    },

    /**
     * Close the IndexedDB connection and tear down the offline detector.
     */
    close(): void {
        if (this.DB?.close) {
            this.DB.close();
        }

        if (this.OfflineDetector?.destroy) {
            this.OfflineDetector.destroy();
        }

        Log.info("[Storage] All connections closed");
    },

    /**
     * @param profileId - the profile to check.
     * @returns `true` if the profile is fully cached for offline use.
     */
    async isProfileAvailableOffline(profileId: string): Promise<boolean> {
        if (!this.isAvailable()) {
            return false;
        }

        return await this.CacheManager!.isProfileCached(profileId);
    },

    /**
     * @returns the ids of every profile currently available offline.
     */
    async getOfflineProfiles(): Promise<string[]> {
        if (!this.isAvailable()) {
            return [];
        }

        return await this.CacheManager!.listCachedProfiles();
    },
};

if (Log?.debug) {
    Log.debug("[Storage] Module loaded and ready");
}

// Mount the canonical public facade: GeoLeaf.Storage = { db, cache, cacheManager, init, … }.
// Single owner of this assignment; entry.ts injects the implementation modules via
// Storage.wireModules(). INV-FACADE: the facade is separate from the implementation modules.
_g.GeoLeaf.Storage = Storage;

StorageContract.init(Storage);

export { Storage };
