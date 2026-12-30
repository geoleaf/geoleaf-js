/**
 * Mock IndexedDB for plugin-storage tests
 * In-memory store for getPreference/setPreference, metadata (manifest), init, cacheLayer, clearProfile
 */
interface MockRequest {
    result?: unknown;
    error?: unknown;
    onsuccess?: (event?: { target: MockRequest }) => void;
    onerror?: () => void;
}

interface MetadataItem {
    key: string;
    value: unknown;
    timestamp: unknown;
}

const store = new Map<string, unknown>();
const metadataStore = new Map<string, MetadataItem>();

function makeRequest(callback: (req: MockRequest) => void): MockRequest {
    const req: MockRequest = {};
    setTimeout(() => {
        try {
            callback(req);
            if (req.onsuccess) req.onsuccess();
        } catch (e) {
            req.error = e;
            if (req.onerror) req.onerror();
        }
    }, 0);
    return req;
}

const IndexedDB = {
    _db: {
        transaction(_storeNames: unknown, _mode?: string) {
            return {
                objectStore(name: string) {
                    if (name === "metadata") {
                        return {
                            put(item: MetadataItem) {
                                return makeRequest(() => {
                                    metadataStore.set(item.key, {
                                        key: item.key,
                                        value: item.value,
                                        timestamp: item.timestamp,
                                    });
                                });
                            },
                            get(key: string) {
                                return makeRequest((req) => {
                                    req.result = metadataStore.get(key) || null;
                                });
                            },
                            delete(key: string) {
                                return makeRequest(() => {
                                    metadataStore.delete(key);
                                });
                            },
                            getAllKeys() {
                                return makeRequest((req) => {
                                    req.result = Array.from(metadataStore.keys());
                                });
                            },
                        };
                    }
                    return {};
                },
            };
        },
    },

    async init(): Promise<unknown> {
        return Promise.resolve(this._db);
    },

    async getPreference(key: string, defaultValue: unknown = null): Promise<unknown> {
        return store.has(key) ? store.get(key) : defaultValue;
    },

    async setPreference(key: string, value: unknown): Promise<void> {
        store.set(key, value);
    },

    async cacheLayer(..._args: unknown[]): Promise<void> {
        return Promise.resolve();
    },

    async clearProfile(profileId: string): Promise<number> {
        const prefix = `cache_layer_selection_${profileId}`;
        let deleted = 0;
        for (const k of store.keys()) {
            if (k.startsWith(prefix) || k === profileId) {
                store.delete(k);
                deleted++;
            }
        }
        const manifestKey = `cache_manifest_${profileId}`;
        if (metadataStore.has(manifestKey)) {
            metadataStore.delete(manifestKey);
            deleted++;
        }
        return deleted;
    },

    async getLayer(..._args: unknown[]): Promise<unknown> {
        return null;
    },

    async removeLayer(..._args: unknown[]): Promise<void> {
        return Promise.resolve();
    },
};

/** Empties every in-memory store the double holds. */
function clearMockStore(): void {
    store.clear();
    metadataStore.clear();
}

export { IndexedDB, clearMockStore };
