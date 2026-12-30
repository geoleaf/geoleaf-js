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

/** A record of the `layers` store: the metadata given at caching time sits beside it. */
interface LayerRecord extends Record<string, unknown> {
    id: string;
    profileId: string;
    data: unknown;
}

interface MetadataItem {
    key: string;
    value: unknown;
    timestamp: unknown;
}

const store = new Map<string, unknown>();
const metadataStore = new Map<string, MetadataItem>();
// Store « layers » + curseur, pour couvrir `CacheStorage.getCachedUrls`
// (parcours par curseur). Additif : aucun autre test ne lit ce store par curseur.
const layersStore = new Map<string, LayerRecord>();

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
                    if (name === "layers") {
                        // One cursor over a list of records, as `openCursor` delivers them.
                        const cursorOver = (entries: LayerRecord[]) => {
                            const req: MockRequest = {};
                            let idx = 0;
                            const fire = () => {
                                setTimeout(() => {
                                    req.result =
                                        idx < entries.length
                                            ? {
                                                  value: entries[idx],
                                                  continue: () => {
                                                      idx++;
                                                      fire();
                                                  },
                                              }
                                            : null;
                                    if (req.onsuccess) req.onsuccess({ target: req });
                                }, 0);
                            };
                            fire();
                            return req;
                        };
                        return {
                            openCursor() {
                                return cursorOver(Array.from(layersStore.values()));
                            },
                            // The `profileId` index, walked by an `IDBKeyRange.only(...)` range
                            // (the test stubs it to `{ only: v => ({ only: v }) }`).
                            index(indexName: string) {
                                return {
                                    openCursor(range?: { only?: unknown }) {
                                        return cursorOver(
                                            Array.from(layersStore.values()).filter(
                                                (r) => r[indexName] === range?.only
                                            )
                                        );
                                    },
                                };
                            },
                        };
                    }
                    return {};
                },
            };
        },
    } as unknown,

    async init(): Promise<unknown> {
        return Promise.resolve(this._db);
    },

    async getPreference(key: string, defaultValue: unknown = null): Promise<unknown> {
        return store.has(key) ? store.get(key) : defaultValue;
    },

    async setPreference(key: string, value: unknown): Promise<void> {
        store.set(key, value);
    },

    async cacheLayer(
        id: string,
        data: unknown,
        profileId: string,
        metadata: Record<string, unknown> = {}
    ): Promise<void> {
        layersStore.set(id, { id, profileId, data, ...metadata });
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
        for (const [id, val] of layersStore) {
            if (val.profileId === profileId) {
                layersStore.delete(id);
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
    layersStore.clear();
}

export { IndexedDB, clearMockStore };
