/*!
 * @geoleaf-plugins/offline-ui
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description Typed adapter over the core's `GeoLeaf.Storage` facade.
 *
 * `@geoleaf/core` deliberately types its Storage facade loosely (`DB: any`,
 * `CacheManager`/`Cache`: `unknown`) so the kernel never couples to the optional
 * plugin. The **plugin is the source of truth** for the concrete shape of its own
 * facade: it exposes it here through the `StorageContractShape` declared below.
 *
 * All plugin consumers import `StorageContract` from THIS file so member access / calls are
 * type-safe and the `no-unsafe-*` gate stays green.
 *
 * ## ⚠️ Public-API review — it no longer RE-EXPORTS, it ADAPTS
 *
 * This file did `import { StorageContract as _Core } from
 * "@core/shared/storage-contract.js"` then a cast. The comment asserted "runtime
 * object is unchanged (same core singleton)". **That was false in the published
 * package.**
 *
 * `StorageContract` is a singleton whose state (`_storageRef`) is a module-scoped
 * `let`, initialised by the CORE (`kernel/storage/facade.ts`). A plugin loaded as
 * `<script type="module">` has its OWN module graph: it cannot share that `let`.
 * The import therefore embedded a SECOND, never-initialised instance —
 * `isAvailable()` returned `false` forever and `whenReady()` never resolved. All
 * the offline UI going through `ensureEngineReady()` was dead at runtime in the
 * shipped bundle.
 *
 * The adapter reads `globalThis.GeoLeaf.Storage` — the core's facade, the only
 * instance by construction. The 8 consumer files do not change by a line: they
 * still import `StorageContract` from here, with the same shape.
 */

import { getGeoLeaf } from "@geoleaf/host-runtime";

// `type`-only, through the published subpath with no `import` condition — erased at build,
// exactly like `core/sync-seam.ts` does for `SyncHandler`. Re-declaring the shape here is
// what this whole file exists to stop: the four diverging copies of the toolbar seam.
import type { PreflightReport, SyncStatus } from "@geoleaf/core/contracts/sync.contract.js";

/** The core namespace, or `undefined` before boot. */
function _gl(): Record<string, unknown> | undefined {
    // `@geoleaf/host-runtime`'s canonical accessor rather than a local
    // `globalThis as { GeoLeaf?: … }`: it is exactly what that package exists to
    // replace, and the local form is no longer convertible under
    // `exactOptionalPropertyTypes` (the namespace is declared PRESENT carrying
    // `undefined`, which a `GeoLeaf?:` does not accept).
    return getGeoLeaf();
}

/** The `GeoLeaf.Storage` facade, or `undefined` when the core is not there. */
function _storage(): Record<string, unknown> | undefined {
    return _gl()?.["Storage"] as Record<string, unknown> | undefined;
}

/** An edit still owed to the server, as `listPendingEdits()` returns it. */
export interface PendingEdit {
    entryId: string;
    kind: string;
    layerId: string;
    localId: string;
    state: string;
    createdAt: number;
    /** The edited entity, or `null` when the store no longer carries it. */
    feature: unknown;
    /**
     * The profile the edit was captured under — absent on an edit captured before core
     * 3.18.0. Only an `allProfiles: true` listing can hold another profile's edits.
     */
    profileId?: string;
    /** Waits for the session of the person who made it, somebody else holding the open one. */
    heldForOwner?: true;
}

/**
 * IndexedDB layer surface (`Storage.DB`) reached through the contract.
 *
 * 🛑 **The four `sync_queue` members and `getBackups` are REMOVED.** The previous
 * version of this sentence said they "STAY", because `addpoi`'s backup module
 * still restored its backups through that queue — true on the morning of 04/08.
 * It is deleted with the whole chain, and **none of the five members was called
 * from this package**: they declared a surface nobody took, which is precisely
 * the "fiction of the global" root cause no. 1 describes.
 */
export interface StorageContractDB {
    /**
     * A database sub-module, by its registry name — `"Routes"`, `"Outbox"`…
     *
     * ⚠️ **Declared here rather than cast at the caller.** The facade injects the
     * ENTIRE engine (`db: IndexedDB`), so this member really exists; omitting it
     * from the contract forced every consumer into a double cast — which the
     * non-null-assertion ratchet refuses, rightly: a repeated `as unknown as` is
     * a declaration written N times instead of once, diverging N times.
     *
     * ⚠️ The `_` prefix comes from the core and is not adopted by convention:
     * `editor` reads the `outbox` this way. It is the only route the facade
     * offers to a sub-module.
     *
     * @param name The module's registry name.
     * @returns Its API, or `null` when the engine is not ready or the name unknown.
     */
    _ensureModule?(name: string): Record<string, unknown> | null;
    /**
     * Opens the database, once. ⚠️ A browser that refuses it does not make this reject: the
     * core answers a stand-in marked `_isStub`, so that nothing tries again at every read.
     */
    init?(): Promise<object>;
    /**
     * The captures still owed to the server, joined to their entity — the active profile's
     * only, unless `allProfiles: true`.
     */
    listPendingEdits(options?: { readonly allProfiles?: boolean }): Promise<PendingEdit[]>;
    /** Removes the `synced` entities (the cache), never the outbox. */
    purgeCachedFeatures(): Promise<{ removed: number; preserved: number }>;
}

/** CacheAPI manager surface (`Storage.CacheManager`). */
export interface StorageContractCacheManager {
    cacheProfile(profileId: string, opts?: unknown): Promise<unknown>;
    clearCache(profileId: string): Promise<number>;
    getCacheStatus(profileId: string): Promise<unknown>;
    getStorageQuota(): Promise<{ usage: number; quota: number; percentage: number }>;
    cancelDownload(): void;
}

/** Layer-selection persistence surface (`Storage.Cache.Storage`). */
export interface StorageContractCacheStorage {
    loadLayerSelection(profileId: string): Promise<Record<string, unknown> | null>;
    saveLayerSelection(profileId: string, selection: unknown): Promise<void>;
}

/**
 * Cache namespace (`Storage.Cache`) — exactly what the core's offline engine wires:
 * `{ Storage }`, nothing else.
 *
 * 🛑 No layer-selector member: the selector is this package's own UI (`LayerSelectorCore`)
 * and is called directly. A refresher declared here was never filled by the core, so every
 * call routed through it was skipped without a word.
 */
export interface StorageContractCache {
    Storage: StorageContractCacheStorage;
}

/**
 * Rich, plugin-owned view of the Storage contract singleton. `DB` / `CacheManager`
 * / `Cache` are typed non-nullable: consumers guard availability at runtime via
 * `isAvailable()` / `isPluginLoaded()` before dereferencing.
 */
export interface StorageContractShape {
    init(storage: unknown): void;
    isAvailable(): boolean;
    isPluginLoaded(): boolean;
    /**
     * Resolves once the in-core offline engine is loaded and initialised (IndexedDB
     * open). UI actions await this so they defer until the engine is ready; it stays
     * pending while `modules.offline` is disabled (the engine never loads).
     */
    whenReady(): Promise<void>;
    /**
     * Whether the browser refuses this origin its database: nothing can then be kept on the
     * device. `false` while the engine is not there — it has not been asked yet.
     */
    isStorageRefused(): Promise<boolean>;
    /**
     * The facade's aggregated tallies.
     *
     * ⚠️ `features` and `outbox` were not filled originally: the facade counted
     * only the v3 stores, so after a pull of 27 entities it reported 0 — and this
     * panel displayed that zero.
     *
     * 🛑 The `sync: { pending, failed }` block is removed: its only source was
     * the v3 store's counter, so it was 0 in all circumstances. Declaring it here
     * would be exactly the fiction this file exists to remove.
     */
    getStats(): Promise<{
        features?: { count: number };
        outbox?: { count: number };
        layers?: { count: number };
    }>;
    /**
     * What the write queue still owes — the core's single read, published on the facade.
     *
     * 🛑 **AND IT IS A CALL INTO THE CORE RATHER THAN A COUNT DONE HERE.** This panel could
     * add up `listPendingEdits()` itself, and that is precisely the mistake: three tallies
     * of "what is owed" already existed in this repository and they disagreed, because each
     * picked its own set of states. The core owns the set; this package asks.
     */
    getSyncStatus(): Promise<SyncStatus>;
    /**
     * "Can I leave?" — the core's pre-departure check, in one read (core ≥ 3.10.0). The
     * verdict is the core's: this package shows it, it never re-judges it.
     */
    preflight(): Promise<PreflightReport | null>;
    /**
     * The origin rule's verdict for one URL (core ≥ 3.15.0) — `null` when the core has no
     * such member. Asked, never re-judged here.
     */
    prefetchVerdict(url: string): OriginVerdict | null;
    /**
     * Sends everything owed, retry delays included — the press of a person. `null` when no pass
     * ran. A failure of a try made before its delay costs the capture nothing: the core's rule.
     */
    sendNow(): Promise<PushTally | null>;
    // ⚠️ `undefined` is part of the three types, not a precaution: the facade does not
    // exist before `boot()`, and its members appear when the offline engine initialises.
    readonly DB: StorageContractDB | undefined;
    readonly CacheManager: StorageContractCacheManager | undefined;
    readonly Cache: StorageContractCache | undefined;
}

/**
 * The cache manager, or a refusal that says what is missing.
 *
 * For the gestures that cannot go on without it. Each already reports a failure to the
 * user: thrown from inside their `try`, this reaches the same message instead of
 * « Cannot read properties of undefined ».
 *
 * @returns The live cache manager.
 * @throws When the offline engine has not initialised it.
 */
export function requireCacheManager(): StorageContractCacheManager {
    const manager = StorageContract.CacheManager;
    if (!manager) throw new Error("The offline engine is not available");
    return manager;
}

/** What a pass over the queue did, as far as this package reads it. */
interface PushTally {
    pushed: number;
    failed: number;
    /** Entries walked past, their retry delay not elapsed — absent on an older core. */
    deferred?: number;
}

/** The two doors to a pass: the one of a person's press, and the ordinary one. */
interface SendingStorage {
    _requestOutboxDrain?(cause: string): Promise<PushTally | null> | undefined;
    pushOutbox?(): Promise<PushTally>;
}

/**
 * The origin rule's answer for one URL, as `GeoLeaf.Storage.prefetchVerdict` gives it.
 * Structural: the core declares the shape on its facade, not in a contract module.
 */
interface OriginVerdict {
    /** Whether the preparation may download this URL ahead of use. */
    allowed: boolean;
    /** The origin judged. */
    origin: string;
    /** Why not, on a refusal — a string, so a motive the core adds later is still shown. */
    reason?: string;
}

/**
 * The core's Storage facade, seen through the plugin's types.
 *
 * ⚠️ Accesses are ACCESSORS, not captured values: `GeoLeaf.Storage` does not
 * exist yet when this module evaluates (the plugin loads before `boot()`), and
 * its `DB` / `CacheManager` / `Cache` members are themselves getters on the core
 * side, changing when the engine initialises. Freezing one at import would give
 * `undefined` forever.
 */
export const StorageContract = {
    get DB() {
        return _storage()?.["DB"];
    },
    get CacheManager() {
        return _storage()?.["CacheManager"];
    },
    get Cache() {
        return _storage()?.["Cache"];
    },
    isAvailable(): boolean {
        return (_storage()?.["isAvailable"] as (() => boolean) | undefined)?.() === true;
    },
    isPluginLoaded(): boolean {
        return (_storage()?.["isPluginLoaded"] as (() => boolean) | undefined)?.() === true;
    },
    async isStorageRefused(): Promise<boolean> {
        const opened = await StorageContract.DB?.init?.();
        return opened !== undefined && "_isStub" in opened;
    },
    getStats(): Promise<Record<string, unknown>> {
        const fn = _storage()?.["getStats"] as (() => Promise<Record<string, unknown>>) | undefined;
        // A panel that cannot count displays zero rather than refusing to open;
        // the facade itself never throws, we keep the same promise here.
        return fn ? fn.call(_storage()) : Promise.resolve({});
    },
    getSyncStatus(): Promise<SyncStatus> {
        const fn = _storage()?.["getSyncStatus"] as (() => Promise<SyncStatus>) | undefined;
        // An older core has no such member. Answering "nothing owed" is the same arbitration
        // as `getStats` above — a panel that cannot count shows zero rather than refusing to
        // open — and it matches what the facade itself answers with no engine wired.
        return fn
            ? fn.call(_storage())
            : Promise.resolve({
                  online: typeof navigator === "undefined" || navigator.onLine !== false,
                  owed: 0,
                  quarantined: 0,
                  lastSyncAt: null,
              });
    },
    /**
     * What the core's origin rule answers for one URL — may the preparation download it ahead
     * of use? `null` when the core cannot say: an older core (the member is 3.15.0) has no
     * verdict to give, and the caller then shows what it always showed.
     *
     * 🛑 **ASKED, NEVER RE-JUDGED.** The rule reads `modules.offline.dataOrigins` and the
     * page's origin; a copy of it bundled here would be a second rule, free to drift.
     *
     * @param url - A resource URL, a tile URL template, or a style URL.
     * @returns the verdict, or `null` without the member.
     * @example
     * const verdict = StorageContract.prefetchVerdict("https://{s}.tiles.example/{z}/{x}/{y}.png");
     * if (verdict && !verdict.allowed) console.warn(verdict.origin, verdict.reason);
     */
    prefetchVerdict(url: string): OriginVerdict | null {
        const fn = _storage()?.["prefetchVerdict"] as ((url: string) => OriginVerdict) | undefined;
        return fn ? fn.call(_storage(), url) : null;
    },
    preflight(): Promise<PreflightReport | null> {
        const fn = _storage()?.["preflight"] as (() => Promise<PreflightReport | null>) | undefined;
        // An older core has no check to give: `null`, and the block stays hidden rather than
        // inventing a verdict.
        return fn ? fn.call(_storage()) : Promise.resolve(null);
    },
    async sendNow(): Promise<PushTally | null> {
        // METHOD calls: the facade reads its own modules. A core older than the press that
        // tries everything answers nothing to the first: the ordinary pass is then asked for.
        const storage = _storage() as SendingStorage | undefined;
        const report = await storage?._requestOutboxDrain?.("button");
        return report ?? (await storage?.pushOutbox?.()) ?? null;
    },
    whenReady(): Promise<void> {
        const fn = _storage()?.["whenReady"] as (() => Promise<void>) | undefined;
        // Without the core, we never resolve — same semantics as the contract,
        // which does not resolve until the engine announced itself ready.
        // Resolving here would make the UI believe itself ready on an absent
        // engine.
        return fn ? fn() : new Promise<void>(() => {});
    },
} as unknown as StorageContractShape;
