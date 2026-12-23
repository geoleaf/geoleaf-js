/**
 * The service worker and the `?t=<token>` the boot appends to every profile configuration file.
 *
 * The profile download keeps each file under its BARE address; the boot asks for the same file
 * with a `?t=` token. Network cut, the worker must answer the tokened request from the bare
 * copy — and only then: online, a token the cache does not hold still goes to the network.
 *
 * The worker is driven through its `fetch` listener against an in-memory Cache whose `match`
 * compares the whole URL, query included, as the real one does.
 */
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";

type SwHandler = (event: unknown) => unknown;
type Keyed = string | { url: string };

const keyOf = (request: Keyed): string => (typeof request === "string" ? request : request.url);

class FakeCache {
    readonly entries = new Map<string, unknown>();
    async match(request: Keyed): Promise<unknown> {
        return this.entries.get(keyOf(request)) ?? undefined;
    }
    async put(request: Keyed, response: unknown): Promise<void> {
        this.entries.set(keyOf(request), response);
    }
    async keys(): Promise<{ url: string }[]> {
        return [...this.entries.keys()].map((url) => ({ url }));
    }
    async delete(request: Keyed): Promise<boolean> {
        return this.entries.delete(keyOf(request));
    }
}

const stores = new Map<string, FakeCache>();
const fakeCaches = {
    async open(name: string): Promise<FakeCache> {
        let cache = stores.get(name);
        if (!cache) {
            cache = new FakeCache();
            stores.set(name, cache);
        }
        return cache;
    },
    async keys(): Promise<string[]> {
        return [...stores.keys()];
    },
    async delete(name: string): Promise<boolean> {
        return stores.delete(name);
    },
};

function response(label: string): { label: string } {
    const made = {
        label,
        status: 200,
        type: "basic",
        headers: { get: () => null },
        clone: () => made,
    };
    return made;
}

function request(url: string): unknown {
    return {
        method: "GET",
        url,
        mode: "cors",
        cache: "default",
        credentials: "same-origin",
        headers: { get: () => null },
    };
}

describe("service worker — profile file asked with a `?t=` token", () => {
    let fetchHandler: SwHandler;
    let originalAddEventListener: typeof global.addEventListener;
    let originalCaches: CacheStorage;
    let originalFetch: typeof global.fetch;
    const fetchMock = vi.fn();
    const origin = global.self.location.origin;
    const bare = `${origin}/profiles/reunion/profile.json`;

    /** Sends one GET through the worker; resolves with its answer or rejects as the worker did. */
    async function get(url: string): Promise<unknown> {
        let answered: Promise<unknown> = Promise.resolve();
        fetchHandler({
            request: request(url),
            respondWith: (p: Promise<unknown>) => {
                answered = p;
            },
        });
        return answered;
    }

    /** Puts the bare copy where the profile download leaves it. */
    async function downloadBareCopy(): Promise<void> {
        fetchMock.mockImplementation(async () => response("downloaded"));
        await get(bare);
        await new Promise((resolve) => setTimeout(resolve, 20));
    }

    const offline = (): void => {
        fetchMock.mockImplementation(async () => {
            throw new TypeError("Failed to fetch");
        });
    };

    beforeAll(async () => {
        originalAddEventListener = global.addEventListener;
        global.addEventListener = function (type: string, handler: SwHandler) {
            if (type === "fetch") fetchHandler = handler;
        } as never;
        originalCaches = global.caches;
        originalFetch = global.fetch;
        global.caches = fakeCaches as never;
        global.fetch = fetchMock as never;
        vi.resetModules();
        // @ts-expect-error — untyped worker source, imported for its side effect only
        await import("../../src/kernel/storage/sw-core.js");
    });

    afterAll(() => {
        global.addEventListener = originalAddEventListener;
        global.caches = originalCaches;
        global.fetch = originalFetch;
    });

    beforeEach(() => {
        stores.clear();
        fetchMock.mockReset();
    });

    it("network cut: answers the tokened request from the bare copy the download kept", async () => {
        await downloadBareCopy();
        offline();
        await expect(get(`${bare}?t=711c8b7785dbf53a`)).resolves.toMatchObject({
            label: "downloaded",
        });
    });

    it("online: a token the cache does not hold is asked of the network, not served stale", async () => {
        await downloadBareCopy();
        fetchMock.mockImplementation(async () => response("fresh"));
        await expect(get(`${bare}?t=new-build`)).resolves.toMatchObject({ label: "fresh" });
    });

    it("network cut: another parameter than the token is not confused with the bare file", async () => {
        await downloadBareCopy();
        offline();
        await expect(get(`${bare}?bbox=1,2,3,4`)).rejects.toThrow("Failed to fetch");
    });

    it("network cut, nothing kept: the request fails as before", async () => {
        offline();
        await expect(get(`${bare}?t=711c8b7785dbf53a`)).rejects.toThrow("Failed to fetch");
    });

    it("network cut: a file outside any profile directory gets no such fallback", async () => {
        const data = `${origin}/collections/works/items.json`;
        const store = await fakeCaches.open("geoleaf-vtest-runtime");
        await store.put(data, response("other"));
        offline();
        await expect(get(`${data}?t=1`)).rejects.toThrow("Failed to fetch");
    });
});
