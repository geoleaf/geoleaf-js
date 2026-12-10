/*!
 * @geoleaf-plugins/studio — the draft in IndexedDB
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The browser side of {@link DraftStore}: one database of the studio's own, apart from the core's
 * and the other plugins' — so that clearing the draft never touches the offline cache, and the
 * offline cache never sees the draft.
 *
 * Nothing the profile would not publish is written here: no token, no credential. An access key in
 * a source address is kept, as the profile publishes it. Any page of the same origin can read this
 * database, and the studio reads it back as untrusted input.
 */

import type { DraftSnapshot } from "../domain/snapshot.js";
import type { AssetStore, DraftStore } from "../services/persistence.js";

/** The studio's database. Its name is the studio's, never one the core or a plugin uses. */
const STUDIO_DB_NAME = "geoleaf-studio";
const STUDIO_DB_VERSION = 1;
/** The draft, under a single key. */
const DRAFT_STORE = "draft";
const DRAFT_KEY = "current";
/** The bytes of the data files a draft refers to, by key. Created with the database. */
const ASSETS_STORE = "assets";

/** Settles a request as a promise. */
function settle<T>(request: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
    });
}

/**
 * Settles a transaction as a promise.
 *
 * ⚠️ A request's success is NOT the write: the data is durable once its transaction COMPLETES,
 * and a transaction can still abort after every request in it succeeded. A write is reported
 * done here, never at its request's success.
 */
function committed(tx: IDBTransaction): Promise<void> {
    return new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
        tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
    });
}

/**
 * Runs one request in its own transaction on one store, and resolves once the transaction
 * completed — never at the request's success.
 */
async function runOn<T>(
    factory: IDBFactory,
    storeName: string,
    mode: IDBTransactionMode,
    op: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
    const db = await openStudioDb(factory);
    try {
        const tx = db.transaction(storeName, mode);
        const done = committed(tx);
        const result = await settle(op(tx.objectStore(storeName)));
        await done;
        return result;
    } finally {
        db.close();
    }
}

function openStudioDb(factory: IDBFactory): Promise<IDBDatabase> {
    const request = factory.open(STUDIO_DB_NAME, STUDIO_DB_VERSION);
    request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(DRAFT_STORE)) db.createObjectStore(DRAFT_STORE);
        if (!db.objectStoreNames.contains(ASSETS_STORE)) db.createObjectStore(ASSETS_STORE);
    };
    return settle(request);
}

/**
 * Creates the IndexedDB store of the draft.
 *
 * @param factory - The `IDBFactory` to use — the page's `indexedDB` in the browser.
 * @returns The store; each call opens the database and closes it when done.
 */
export function createIndexedDbStore(factory: IDBFactory): DraftStore {
    const run = <T>(
        mode: IDBTransactionMode,
        op: (store: IDBObjectStore) => IDBRequest<T>
    ): Promise<T> => runOn(factory, DRAFT_STORE, mode, op);
    return {
        read: () => run("readonly", (store) => store.get(DRAFT_KEY)),
        write: async (snapshot: DraftSnapshot) => {
            await run("readwrite", (store) => store.put(snapshot, DRAFT_KEY));
        },
        clear: async () => {
            await run("readwrite", (store) => store.delete(DRAFT_KEY));
        },
    };
}

/**
 * Creates the IndexedDB store of the data files' bytes, keyed by the SHA-256 of their content.
 *
 * @param factory - The `IDBFactory` to use — the page's `indexedDB` in the browser.
 * @returns The store; each call opens the database and closes it when done.
 */
export function createIndexedDbAssetStore(factory: IDBFactory): AssetStore {
    return {
        get: async (key) => {
            const value: unknown = await runOn(factory, ASSETS_STORE, "readonly", (store) =>
                store.get(key)
            );
            // Read back as untrusted: anything but bytes is as good as absent.
            return value instanceof Blob ? value : undefined;
        },
        put: async (key, bytes) => {
            await runOn(factory, ASSETS_STORE, "readwrite", (store) => store.put(bytes, key));
        },
        prune: async (keep) => {
            const keys = await runOn(factory, ASSETS_STORE, "readonly", (store) =>
                store.getAllKeys()
            );
            for (const key of keys) {
                if (typeof key === "string" && keep.has(key)) continue;
                await runOn(factory, ASSETS_STORE, "readwrite", (store) => store.delete(key));
            }
        },
    };
}

/** The key of the probe written then removed by {@link canKeepBytes}. */
const PROBE_KEY = "probe";

/**
 * Tells whether IndexedDB keeps bytes here. Some private windows expose a working-looking
 * `indexedDB` whose transactions then fail on the first `Blob` written: the studio must know it
 * before it trusts the draft and the data files to it.
 *
 * @param factory - The `IDBFactory` to try.
 * @returns `true` once a small `Blob` was written, read back and removed; `false` on any failure.
 */
export async function canKeepBytes(factory: IDBFactory): Promise<boolean> {
    try {
        await runOn(factory, ASSETS_STORE, "readwrite", (store) =>
            store.put(new Blob(["probe"]), PROBE_KEY)
        );
        const back: unknown = await runOn(factory, ASSETS_STORE, "readonly", (store) =>
            store.get(PROBE_KEY)
        );
        await runOn(factory, ASSETS_STORE, "readwrite", (store) => store.delete(PROBE_KEY));
        return back instanceof Blob;
    } catch {
        return false;
    }
}
