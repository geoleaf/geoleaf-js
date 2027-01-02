/**
 * An in-memory IndexedDB double — just what `token-store.ts` asks of it.
 *
 * Shared by the store's own suite and by the session suites that run the real store: those
 * need a token that SURVIVES the memory cache, since `getTokenSync` evicts an expired entry
 * from memory and only the database still holds it — exactly the state an expired session
 * reaches on a device.
 *
 * ⚠️ It implements `get`, `put`, `delete`, `clear` and `getAllKeys` on one store, and the success path of `open`.
 * Nothing else: a caller reaching for more gets `undefined` and should extend the double
 * rather than trust a partial one.
 *
 * 🛑 **Transactions are SERIALISED, as the real ones are**: one waits for every `readwrite` created
 * before it, and completes once no request of it is left — requests made from a callback included.
 * A double that interleaved them would let a compare-and-set race, and prove nothing of it.
 *
 * Two failures a device reaches are armed through `_faults`, both off by default:
 * `transactionThrows` — `db.transaction()` throws, as it does for a store missing from a
 * database of the same version — and `requestFails` — the request settles through `onerror`.
 * Like the real thing, a failed request never reaches `oncomplete`. `_closes` counts the
 * `close()` calls, so a suite can tell a database left open on a failure path.
 */

/** A record as `token-store.ts` persists it — a `"token"` session or a `"pair"` one. */
export interface IDBDoubleRecord {
    baseUrl: string;
    token?: string;
    expiresAt?: number;
    refreshToken?: string;
    refreshExpiresAt?: number;
    sessionId?: string;
    presentedAt?: number;
    subject?: string;
}

/** The request shape the store reads: `result`, `error`, and the two callbacks. */
interface RequestDouble<T> {
    result: T | undefined;
    error: unknown;
    onsuccess: ((e: { target: RequestDouble<T> }) => void) | null;
    onerror: ((e: { target: RequestDouble<T> }) => void) | null;
}

/** A transaction as the store drives it. */
interface TransactionDouble {
    oncomplete: (() => void) | null;
    onabort: (() => void) | null;
    onerror: (() => void) | null;
    error: unknown;
    objectStore: () => unknown;
}

/**
 * Builds a fresh double. Install it with `vi.stubGlobal("indexedDB", double)`; read or seed its
 * content through `_db`, keyed by `baseUrl`.
 */
export function makeIDBDouble() {
    const records = new Map<string, IDBDoubleRecord>();
    const faults = { transactionThrows: false, requestFails: false };
    let closes = 0;

    /** The end of every `readwrite` transaction created so far. */
    let tail: Promise<void> = Promise.resolve();

    /** Opens a transaction: its requests run once the earlier writers have completed. */
    function begin(mode: IDBTransactionMode): TransactionDouble {
        const turn = tail;
        let finish: () => void = () => undefined;
        const done = new Promise<void>((resolve) => (finish = resolve));
        if (mode === "readwrite") tail = turn.then(() => done);
        let pending = 0;
        let ended = false;

        const tx: TransactionDouble = {
            oncomplete: null,
            onabort: null,
            onerror: null,
            error: null,
            objectStore: () => ({
                get: (key: string) => request(() => structuredClone(records.get(key))),
                put: (value: IDBDoubleRecord) =>
                    request(() => void records.set(value.baseUrl, structuredClone(value))),
                delete: (key: string) => request(() => void records.delete(key)),
                clear: () => request(() => records.clear()),
                getAllKeys: () => request(() => [...records.keys()]),
            }),
        };

        const conclude = (): void => {
            if (pending > 0 || ended) return;
            ended = true;
            finish();
            if (tx.error) tx.onabort?.();
            else tx.oncomplete?.();
        };

        function request<T>(work: () => T): RequestDouble<T> {
            const req: RequestDouble<T> = {
                result: undefined,
                error: null,
                onsuccess: null,
                onerror: null,
            };
            pending += 1;
            void turn.then(() => {
                try {
                    if (faults.requestFails) throw new Error("IDB request failed");
                    req.result = work();
                    req.onsuccess?.({ target: req });
                } catch (error) {
                    tx.error = error;
                    req.error = error;
                    req.onerror?.({ target: req });
                }
                pending -= 1;
                // A later microtask: the callback may have made another request.
                void Promise.resolve().then(conclude);
            });
            return req;
        }
        return tx;
    }

    const database = {
        close: (): void => {
            closes += 1;
        },
        objectStoreNames: { contains: (): boolean => false },
        createObjectStore: (): void => undefined,
        transaction(_name?: string, mode: IDBTransactionMode = "readonly") {
            if (faults.transactionThrows) throw new Error("NotFoundError: no such object store");
            return begin(mode);
        },
    };

    return {
        open() {
            const request: RequestDouble<typeof database> & {
                onupgradeneeded: ((e: { target: RequestDouble<typeof database> }) => void) | null;
            } = {
                result: undefined,
                error: null,
                onsuccess: null,
                onerror: null,
                onupgradeneeded: null,
            };
            void Promise.resolve().then(() => {
                request.result = database;
                request.onupgradeneeded?.({ target: request });
                request.onsuccess?.({ target: request });
            });
            return request;
        },
        _db: records,
        _faults: faults,
        /** How many times the store closed the database. */
        get _closes(): number {
            return closes;
        },
    };
}
