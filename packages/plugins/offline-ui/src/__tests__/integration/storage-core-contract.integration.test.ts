/**
 * Integration test: StorageContract (core) ↔ GeoLeafStorage plugin
 *
 * Verifies that the plugin-storage module correctly implements all methods
 * expected by the core StorageContract singleton. The contract acts as the
 * bridge between @geoleaf/core and @geoleaf-plugins/offline-ui at runtime.
 */

import { beforeEach, describe, expect, test, vi } from "vitest";
// `@core/shared/*` is a test-only alias onto the core's SOURCES (see vitest.config.ts): the
// core publishes no subpath for `kernel/shared/`, so the compiler has nothing to resolve it
// through. The members this suite touches are named right below the import instead.
// @ts-expect-error — test-only alias with no published subpath, shape asserted below
import { StorageContract as UntypedStorageContract } from "@core/shared/storage-contract.js";
// Through the core's PUBLISHED subpath, as the plugin's own sources do: Vite routes it to the
// same core source file the `@core-offline/*` alias did, and the compiler can type it.
import { RetryHandler } from "@geoleaf/core/capabilities/offline/cache/retry-handler.js";
import { StorageHelperModule as StorageHelper } from "@geoleaf/core/capabilities/offline/db/storage-helper.js";
import { CacheStorage } from "@geoleaf/core/capabilities/offline/cache/storage.js";

/** The selection bag the `Cache` namespace carries — the two members this package declares. */
interface CacheSelectionStorage {
    loadLayerSelection: unknown;
    saveLayerSelection: unknown;
}

/** The contract as this suite drives it. */
const StorageContract = UntypedStorageContract as {
    init: (storageModule: { DB: unknown; CacheManager: unknown; Cache: unknown }) => void;
    isAvailable: () => boolean;
    isPluginLoaded: () => boolean;
    DB: unknown;
    // Optional: the "getter" test probes it with `in`, and only an optional member keeps both
    // branches of that probe typable.
    CacheManager?: unknown;
    Cache: { Storage: CacheSelectionStorage };
};

// This file imports the CORE's contract (`@core/shared/…`), not the plugin's
// adapter: its subject IS the singleton and its `init()` cycle. So it keeps
// `StorageContract.init()`. The other test files now drive `GeoLeaf.Storage` —
// the channel production takes.

describe("Integration core ↔ storage — StorageContract", () => {
    beforeEach(() => {
        // Reset the singleton between tests. `init()` is the contract's ONLY write path: its
        // state is a module-private reference, so assigning fields on the object (what this
        // hook used to do) reset nothing, and the "before init" tests passed only because
        // they ran before the first `init()`. Shuffled, they failed. Same reset as the core's
        // own suite (`__tests__/shared/storage-contract.test.ts`).
        StorageContract.init(null as never);
    });

    describe("StorageContract interface completeness", () => {
        test("should expose init, isAvailable, isPluginLoaded methods", () => {
            expect(typeof StorageContract.init).toBe("function");
            expect(typeof StorageContract.isAvailable).toBe("function");
            expect(typeof StorageContract.isPluginLoaded).toBe("function");
        });

        test("should expose DB getter", () => {
            const descriptor = Object.getOwnPropertyDescriptor(
                Object.getPrototypeOf(StorageContract) === null
                    ? StorageContract
                    : Object.getPrototypeOf(StorageContract),
                "DB"
            );
            // DB may be a getter or a direct property — either is acceptable
            expect(descriptor?.get !== undefined || "DB" in StorageContract).toBe(true);
        });

        test("should expose CacheManager getter", () => {
            expect("CacheManager" in StorageContract || StorageContract.CacheManager === null).toBe(
                true
            );
        });

        // ⚠️ THE `downloadProfileForOffline` ASSERTION IS REMOVED. The member no
        // longer exists: it was dead across the repo, and its ONLY useful
        // content — the quota pre-check — was moved into
        // `CacheManager.cacheProfile()` BEFORE the deletion. This contract thus
        // declared a method this plugin did not call.
    });

    describe("contract init lifecycle", () => {
        test("isAvailable returns false before init", () => {
            expect(StorageContract.isAvailable()).toBe(false);
        });

        test("isPluginLoaded returns false before init", () => {
            expect(StorageContract.isPluginLoaded()).toBe(false);
        });

        test("DB returns null before init", () => {
            expect(StorageContract.DB).toBeNull();
        });

        test("CacheManager returns null before init", () => {
            expect(StorageContract.CacheManager).toBeNull();
        });

        test("Cache returns null before init", () => {
            expect(StorageContract.Cache).toBeNull();
        });

        test("init with a valid storage module marks contract as available", () => {
            const fakeStorageModule = {
                DB: { layers: {}, sync: {}, backups: {} },
                CacheManager: { get: vi.fn(), set: vi.fn() },
                Cache: {},
            };

            StorageContract.init(fakeStorageModule);

            expect(StorageContract.isAvailable()).toBe(true);
            expect(StorageContract.isPluginLoaded()).toBe(true);
        });

        test("DB getter returns the storage module DB after init", () => {
            const fakeDB = { layers: {}, sync: {}, backups: {} };
            StorageContract.init({ DB: fakeDB, CacheManager: null, Cache: null });

            expect(StorageContract.DB).toBe(fakeDB);
        });

        test("CacheManager getter returns the storage module CacheManager after init", () => {
            const fakeCacheManager = { get: vi.fn(), set: vi.fn() };
            StorageContract.init({ DB: null, CacheManager: fakeCacheManager, Cache: null });

            expect(StorageContract.CacheManager).toBe(fakeCacheManager);
        });

        test("🛑 the core's engine wires the cache namespace exactly as this package declares it", async () => {
            // The REAL wiring, not a double: `offline-engine-entry.ts` hands the façade its
            // bags at load. This package's `StorageContractCache` declares `{ Storage }`; a key
            // the core adds, or one this package expects and the core never fills, is a member
            // called into the void — the « Cache » column stayed frozen that way.
            const wireModules =
                vi.fn<(bags: { cache: { Storage: CacheSelectionStorage } }) => void>();
            const G = globalThis as { GeoLeaf?: object | undefined };
            const previous = G.GeoLeaf;
            G.GeoLeaf = { ...(previous ?? {}), Storage: { wireModules } };
            try {
                vi.resetModules();
                await import("@geoleaf/core/capabilities/offline/offline-engine-entry.js");
            } finally {
                G.GeoLeaf = previous;
            }
            expect(wireModules).toHaveBeenCalledTimes(1);
            const { cache } = (
                wireModules.mock.calls[0] as [{ cache: { Storage: CacheSelectionStorage } }]
            )[0];
            expect(Object.keys(cache)).toEqual(["Storage"]);
            // The two members `StorageContractCacheStorage` declares, on the wired instance.
            expect(typeof cache.Storage.loadLayerSelection).toBe("function");
            expect(typeof cache.Storage.saveLayerSelection).toBe("function");
        });

        test("Cache getter exposes the selection Storage after init (download wiring)", () => {
            // The core's shape (`offline-engine-entry.ts`): `{ Storage }` and nothing else.
            const fakeCache = {
                Storage: { loadLayerSelection: vi.fn(), saveLayerSelection: vi.fn() },
            };
            StorageContract.init({ DB: null, CacheManager: null, Cache: fakeCache });

            expect(StorageContract.Cache).toBe(fakeCache);
            expect(typeof StorageContract.Cache.Storage.loadLayerSelection).toBe("function");
            expect(typeof StorageContract.Cache.Storage.saveLayerSelection).toBe("function");
            expect(Object.keys(StorageContract.Cache)).toEqual(["Storage"]);
        });
    });

    describe("contract ↔ plugin-storage shape compatibility", () => {
        test("plugin-storage RetryHandler can be loaded alongside contract", () => {
            expect(typeof RetryHandler.retry).toBe("function");
            expect(typeof RetryHandler.getConfig).toBe("function");
        });

        test("StorageHelper exposes setItem / getItem used by core consumers", () => {
            expect(typeof StorageHelper.setItem).toBe("function");
            expect(typeof StorageHelper.getItem).toBe("function");
            expect(typeof StorageHelper.removeItem).toBe("function");
        });

        test("real CacheStorage exposes the selection methods the Cache namespace needs", () => {
            expect(typeof CacheStorage.loadLayerSelection).toBe("function");
            expect(typeof CacheStorage.saveLayerSelection).toBe("function");
        });

        test("assembled LayerSelector (LS) exposes refreshCacheIcons used after download", async () => {
            // ⚠️ DEFERRED loading, and it is the test's very subject: the three
            // modules below mount their methods on `LS` via `Object.assign` AT
            // LOAD. Hoisted to top-level `import`s, the assertion would still
            // pass — but it would no longer demonstrate that THEY bring
            // `refreshCacheIcons`, since any other file of the suite could have
            // loaded them first. `await import()` preserves the sequence to the
            // letter.
            await import("../../cache/layer-selector/data-fetching.js");
            await import("../../cache/layer-selector/row-rendering.js");
            await import("../../cache/layer-selector/selection-cache.js");
            const { LS } = await import("../../cache/layer-selector/core.js");
            expect(typeof LS.refreshCacheIcons).toBe("function");
        });

        test("contract shape matches what core modules expect (DB sub-object)", () => {
            const fakeDB = {
                layers: { get: vi.fn(), set: vi.fn() },
                sync: { getQueue: vi.fn() },
                backups: { list: vi.fn() },
            };
            StorageContract.init({ DB: fakeDB, CacheManager: null, Cache: null });

            const db = StorageContract.DB;
            expect(db).toHaveProperty("layers");
            expect(db).toHaveProperty("sync");
            expect(db).toHaveProperty("backups");
        });
    });
});
