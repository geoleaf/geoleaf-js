/*!
 * GeoLeaf Connector — Token database
 * The IndexedDB side of the token store: what a session is stored as, and every access to it.
 * Standalone wrapper — no external dependencies, no @core imports.
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Everything that touches the database `geoleaf-connector`, and nothing that touches memory.
 *
 * `token-store.ts` keeps the two in step; `pair-session.ts` reads here what memory must not be
 * trusted for. Every access opens, acts and closes: a connection kept open would hold back an
 * upgrade of the schema in another tab.
 */

/**
 * A session as IndexedDB holds it — one shape per token contract.
 *
 * - `"token"`: `token` + `expiresAt`.
 * - `"pair"`: `refreshToken` (+ `refreshExpiresAt` when known). 🛑 **Never the access token**: it
 *   lives in the RAM cache only, and a reload renews before anything is sent. `presentedAt` is
 *   there while the token is out: written before it is sent, gone with the pair that replaces it.
 *   `sessionId` names the session across its rotations.
 *
 * Under both, `subject` is the digest of who signed in (`session-subject.ts`) — kept across the
 * renewals, absent from a session stored before connector 1.8.0 or opened without an identifier.
 *
 * Same store, same key (`baseUrl`), same database version: a record of the other shape is read
 * as no session of this one.
 */
interface TokenRecord {
    baseUrl: string;
    token?: string;
    expiresAt?: number; // timestamp ms
    refreshToken?: string;
    refreshExpiresAt?: number; // timestamp ms
    sessionId?: string;
    presentedAt?: number; // timestamp ms
    subject?: string;
}

/** A `"pair"` session as stored. */
export interface PairRecord {
    readonly refreshToken: string;
    /** Its expiry (ms), when known. */
    readonly refreshExpiresAt?: number;
    /** Drawn at sign-in and kept from one rotation to the next; absent before connector 1.6.0. */
    readonly sessionId?: string;
    /** When this token was first presented — there only while its outcome is not known. */
    readonly presentedAt?: number;
    /** Who signed in, as a digest — see `session-subject.ts`. Absent when it is not known. */
    readonly subject?: string;
}

/**
 * What marking a refresh token as presented concluded: `marked` — this caller may send it;
 * `already` — another one did; `gone` — it is no longer the one stored; `failed` — the database
 * could not say, so nothing may be sent.
 */
type MarkOutcome = "marked" | "already" | "gone" | "failed";

// ─── IDB constants ────────────────────────────────────────────────────────────

const DB_NAME = "geoleaf-connector";
const DB_VERSION = 1;
const STORE_NAME = "auth-tokens";

// ─── IDB helpers (promise-based, no lib) ─────────────────────────────────────

function _openDB(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (e) => {
            const db = (e.target as IDBOpenDBRequest).result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME, { keyPath: "baseUrl" });
            }
        };
        req.onsuccess = (e) => resolve((e.target as IDBOpenDBRequest).result);
        req.onerror = (e) =>
            reject((e.target as IDBOpenDBRequest).error ?? new Error("IDB open failed"));
    });
}

/**
 * Runs one request against the store and settles with its result.
 *
 * The promise is AWAITED here, so a caller's `catch` sees a failed request and a
 * `db.transaction()` that throws — a store missing from a database of the same version. The
 * database is closed whatever happens: `close()` waits for the running transaction, so a write
 * still commits, and a failure no longer leaves the connection open.
 */
async function _idbRequest<T>(
    mode: IDBTransactionMode,
    run: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
    const db = await _openDB();
    try {
        return await new Promise<T>((resolve, reject) => {
            const req = run(db.transaction(STORE_NAME, mode).objectStore(STORE_NAME));
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error ?? new Error("IDB request failed"));
        });
    } finally {
        db.close();
    }
}

/**
 * Reads the record of `baseUrl`, decides, and writes — in ONE transaction, settled when it is
 * COMMITTED.
 *
 * 🛑 The two halves are what the `"pair"` contract rests on. One transaction: two tabs that read,
 * then write, would both believe they were first — with no lock, that is two presentations of one
 * refresh token. Committed, and on disk (`strict`): a request that leaves before its trace is
 * durable leaves no trace if the page dies.
 */
export async function idbTransact<T>(
    baseUrl: string,
    decide: (record: TokenRecord | undefined, store: IDBObjectStore) => T
): Promise<T> {
    const db = await _openDB();
    try {
        return await new Promise<T>((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, "readwrite", { durability: "strict" });
            const store = tx.objectStore(STORE_NAME);
            let decided: T;
            const read = store.get(baseUrl) as IDBRequest<TokenRecord | undefined>;
            read.onsuccess = () => {
                decided = decide(read.result, store);
            };
            tx.oncomplete = () => resolve(decided);
            const fail = (): void => reject(tx.error ?? new Error("IDB transaction failed"));
            tx.onabort = fail;
            tx.onerror = fail;
        });
    } finally {
        db.close();
    }
}

/**
 * Erases every stored session, whatever its API — in one transaction, settled when COMMITTED.
 * Rejects when the database refuses: the records are still there.
 *
 * @returns The addresses whose session was erased; none where the browser has no database.
 */
export async function clearTokens(): Promise<string[]> {
    if (typeof indexedDB === "undefined") return [];
    const db = await _openDB();
    try {
        return await new Promise<string[]>((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, "readwrite", { durability: "strict" });
            const store = tx.objectStore(STORE_NAME);
            const keys = store.getAllKeys();
            store.clear();
            // Every record is keyed by the address it was written under.
            tx.oncomplete = () => resolve(keys.result.filter((key) => typeof key === "string"));
            const fail = (): void => reject(tx.error ?? new Error("IDB transaction failed"));
            tx.onabort = fail;
            tx.onerror = fail;
        });
    } finally {
        db.close();
    }
}

/**
 * Reads the record of `baseUrl`.
 *
 * @param baseUrl - The API the session authenticates against.
 * @returns The record; `null` when there is none, or when the database cannot be read.
 */
export async function idbGet(baseUrl: string): Promise<TokenRecord | null> {
    try {
        const record = await _idbRequest(
            "readonly",
            (store) => store.get(baseUrl) as IDBRequest<TokenRecord | undefined>
        );
        return record ?? null;
    } catch {
        return null; // IDB unavailable or unreadable — graceful degradation
    }
}

/**
 * Writes a record, whole. A database that refuses is not a failure: memory holds the session.
 *
 * @param record - The session to store.
 */
export async function idbPut(record: TokenRecord): Promise<void> {
    try {
        await _idbRequest("readwrite", (store) => store.put(record));
    } catch {
        // IDB unavailable — only RAM cache will be used
    }
}

/**
 * Erases the record of `baseUrl`. Never throws: a database that refuses is reported by the
 * result, for the caller to say so — a record left in place is a session a reload resumes.
 *
 * @param baseUrl - The API the session authenticates against.
 * @returns `true` once erased, `false` when the database refused or could not be opened.
 */
export async function idbDelete(baseUrl: string): Promise<boolean> {
    try {
        await _idbRequest("readwrite", (store) => store.delete(baseUrl));
        return true;
    } catch {
        return false;
    }
}

// ─── The "pair" session, in the database ──────────────────────────────────────

/**
 * Reads the `"pair"` session from the DATABASE, bypassing memory — the read `pair-session.ts`
 * makes under its device-wide lock, where another tab may have rotated the pair meanwhile.
 *
 * @returns The record, or `null` when no `"pair"` session is stored.
 */
export async function readPairRecord(baseUrl: string): Promise<PairRecord | null> {
    const read = await readPairRecordOrUnreadable(baseUrl);
    return read === "unreadable" ? null : read;
}

/**
 * {@link readPairRecord}, telling a database that cannot be read from one that holds no session.
 *
 * 🛑 **« Unreadable » is not « signed out ».** A renewal that read a failing database as an empty
 * one concluded that another tab had ended the session: it emitted `signed-out` — which means
 * closed on purpose — and dropped the session this tab held in memory.
 *
 * @param baseUrl - The API the session authenticates against.
 * @returns The record, `null` when no `"pair"` session is stored, or `"unreadable"`.
 */
export async function readPairRecordOrUnreadable(
    baseUrl: string
): Promise<PairRecord | null | "unreadable"> {
    let record: TokenRecord | undefined;
    try {
        record = await _idbRequest(
            "readonly",
            (store) => store.get(baseUrl) as IDBRequest<TokenRecord | undefined>
        );
    } catch {
        return "unreadable";
    }
    if (!record?.refreshToken) return null;
    return {
        refreshToken: record.refreshToken,
        ...(record.refreshExpiresAt !== undefined && { refreshExpiresAt: record.refreshExpiresAt }),
        ...(record.sessionId !== undefined && { sessionId: record.sessionId }),
        ...(record.presentedAt !== undefined && { presentedAt: record.presentedAt }),
        ...(record.subject !== undefined && { subject: record.subject }),
    };
}

/**
 * Marks the refresh token stored as presented, if it is `refreshToken` and nobody has — the trace
 * a presentation leaves BEFORE it is sent, so that whatever becomes of the page, the answer or
 * the other tabs, the token is known to be out.
 *
 * @param baseUrl - The API the session authenticates against.
 * @param refreshToken - The token about to be presented.
 * @param at - When, timestamp ms.
 * @returns Whether the caller may send it.
 */
export async function markPresented(
    baseUrl: string,
    refreshToken: string,
    at: number
): Promise<MarkOutcome> {
    try {
        return await idbTransact<MarkOutcome>(baseUrl, (record, store) => {
            if (record?.refreshToken !== refreshToken) return "gone";
            if (record.presentedAt !== undefined) return "already";
            store.put({ ...record, presentedAt: at });
            return "marked";
        });
    } catch {
        return "failed";
    }
}

/**
 * Takes the mark of {@link markPresented} back: the server said it did not take the token. A
 * failure leaves the mark — the safe side.
 *
 * @param baseUrl - The API the session authenticates against.
 * @param refreshToken - The token that was marked.
 */
export async function unmarkPresented(baseUrl: string, refreshToken: string): Promise<void> {
    try {
        await idbTransact(baseUrl, (record, store) => {
            if (record?.refreshToken !== refreshToken) return;
            const kept = { ...record };
            delete kept.presentedAt;
            store.put(kept);
        });
    } catch {
        // The database refused: the token stays marked, and is not presented again.
    }
}
