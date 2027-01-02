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
 *
 * 🛑 **A database that was there and is gone was erased, and is not made again by a write.** The
 * device may be forgotten while a studio is open, in this tab or in another: its next save would
 * create the database anew, draft included. Only {@link canKeepBytes}, which opens a session, makes
 * it again.
 */

import type { AssetStore, DraftSnapshot } from "@geoleaf/profile-kit";
import type { DraftStore } from "../services/persistence.js";
import { STUDIO_DB_NAME } from "./forget-draft.js";

const STUDIO_DB_VERSION = 1;
/** The draft, under a single key. */
const DRAFT_STORE = "draft";
const DRAFT_KEY = "current";
/** The bytes of the data files a draft refers to, by key. Created with the database. */
const ASSETS_STORE = "assets";

/** Thrown when the database this page knew is gone. */
class ErasedError extends Error {
    constructor() {
        super("the studio's draft was erased from this device");
        this.name = "ErasedError";
    }
}

/** The factories whose database this page has opened: theirs exists, or was erased. */
const opened = new WeakSet<IDBFactory>();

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

async function openStudioDb(factory: IDBFactory): Promise<IDBDatabase> {
    const request = factory.open(STUDIO_DB_NAME, STUDIO_DB_VERSION);
    let isErased = false;
    request.onupgradeneeded = ({ oldVersion }) => {
        const db = request.result;
        if (oldVersion === 0 && opened.has(factory)) {
            // Aborted, the creation leaves no database behind, not even an empty one.
            isErased = true;
            request.transaction?.abort();
            return;
        }
        if (!db.objectStoreNames.contains(DRAFT_STORE)) db.createObjectStore(DRAFT_STORE);
        if (!db.objectStoreNames.contains(ASSETS_STORE)) db.createObjectStore(ASSETS_STORE);
    };
    try {
        const db = await settle(request);
        opened.add(factory);
        return db;
    } catch (error) {
        throw isErased ? new ErasedError() : error;
    }
}

/** What a request on an erased database comes to when it only reads or removes: nothing. */
function unlessErased<T>(request: Promise<T>): Promise<T | undefined> {
    return request.catch((error: unknown) => {
        if (error instanceof ErasedError) return undefined;
        throw error;
    });
}

/**
 * Creates the IndexedDB store of the draft.
 *
 * @param factory - The `IDBFactory` to use — the page's `indexedDB` in the browser.
 * @returns The store; each call opens the database and closes it when done. Once the draft was
 *   erased from the device, `write` rejects and the others find nothing.
 */
export function createIndexedDbStore(factory: IDBFactory): DraftStore {
    const run = <T>(
        mode: IDBTransactionMode,
        op: (store: IDBObjectStore) => IDBRequest<T>
    ): Promise<T> => runOn(factory, DRAFT_STORE, mode, op);
    return {
        read: () => unlessErased(run("readonly", (store) => store.get(DRAFT_KEY))),
        write: async (snapshot: DraftSnapshot) => {
            await run("readwrite", (store) => store.put(snapshot, DRAFT_KEY));
        },
        clear: async () => {
            await unlessErased(run("readwrite", (store) => store.delete(DRAFT_KEY)));
        },
    };
}

/**
 * Creates the IndexedDB store of the data files' bytes, keyed by the SHA-256 of their content.
 *
 * @param factory - The `IDBFactory` to use — the page's `indexedDB` in the browser.
 * @returns The store; each call opens the database and closes it when done. Once the draft was
 *   erased from the device, `put` rejects and the others find nothing.
 */
export function createIndexedDbAssetStore(factory: IDBFactory): AssetStore {
    return {
        get: async (key) => {
            const value: unknown = await unlessErased(
                runOn(factory, ASSETS_STORE, "readonly", (store) => store.get(key))
            );
            // Read back as untrusted: anything but bytes is as good as absent.
            return value instanceof Blob ? value : undefined;
        },
        put: async (key, bytes) => {
            await runOn(factory, ASSETS_STORE, "readwrite", (store) => store.put(bytes, key));
        },
        prune: async (keep) => {
            const keys = await unlessErased(
                runOn(factory, ASSETS_STORE, "readonly", (store) => store.getAllKeys())
            );
            for (const key of keys ?? []) {
                if (typeof key === "string" && keep.has(key)) continue;
                await unlessErased(
                    runOn(factory, ASSETS_STORE, "readwrite", (store) => store.delete(key))
                );
            }
        },
    };
}

/** The key of the probe written then removed by {@link canKeepBytes}. */
const PROBE_KEY = "probe";

/**
 * Tells whether IndexedDB keeps bytes here. Some private windows expose a working-looking
 * `indexedDB` whose transactions then fail on the first `Blob` written: the studio must know it
 * before it trusts the draft and the data files to it. It opens a session: a database erased since
 * the last one is made again here, and here only.
 *
 * @param factory - The `IDBFactory` to try.
 * @returns `true` once a small `Blob` was written, read back and removed; `false` on any failure.
 */
export async function canKeepBytes(factory: IDBFactory): Promise<boolean> {
    opened.delete(factory);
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
