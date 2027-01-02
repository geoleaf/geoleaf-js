/**
 * The service worker's RUNTIME cache — what may enter it, and how much of it stays.
 *
 * The worker is driven through its `fetch` listener with hand-built requests, against an
 * in-memory Cache: what is asserted is what the cache HOLDS afterwards, not what a source
 * pattern says.
 */
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";

type SwHandler = (event: unknown) => unknown;

/** An in-memory stand-in for one `Cache`, keyed by URL, in insertion order as the real one. */
class FakeCache {
    readonly entries = new Map<string, unknown>();
    async match(request: { url: string }): Promise<unknown> {
        return this.entries.get(request.url) ?? undefined;
    }
    async put(request: { url: string }, response: unknown): Promise<void> {
        this.entries.set(request.url, response);
    }
    async keys(): Promise<{ url: string }[]> {
        return [...this.entries.keys()].map((url) => ({ url }));
    }
    async delete(request: { url: string }): Promise<boolean> {
        return this.entries.delete(request.url);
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

/** A 200 response that says nothing about caching — the case the worker decides alone. */
function plainResponse(): unknown {
    const response = {
        status: 200,
        type: "basic",
        headers: { get: () => null },
        clone: () => response,
    };
    return response;
}

function request(url: string, credentials: string): unknown {
    return {
        method: "GET",
        url,
        mode: "cors",
        cache: "default",
        credentials,
        headers: { get: () => null },
    };
}

/** The runtime store, whatever version prefix the worker gave it. */
function runtimeStore(): FakeCache | undefined {
    for (const [name, cache] of stores) if (name.endsWith("-runtime")) return cache;
    return undefined;
}

describe("service worker — runtime cache", () => {
    let fetchHandler: SwHandler;
    let originalAddEventListener: typeof global.addEventListener;
    let originalCaches: CacheStorage;
    let originalFetch: typeof global.fetch;
    const origin = global.self.location.origin;

    /** Sends one GET through the worker and waits for what it does with the answer. */
    async function get(url: string, credentials: string): Promise<void> {
        let answered: Promise<unknown> = Promise.resolve();
        fetchHandler({
            request: request(url, credentials),
            respondWith: (p: Promise<unknown>) => {
                answered = p;
            },
        });
        await answered;
        // The cache write is not awaited by the strategy: let it and its trim settle.
        await new Promise((resolve) => setTimeout(resolve, 20));
    }

    beforeAll(async () => {
        originalAddEventListener = global.addEventListener;
        global.addEventListener = function (type: string, handler: SwHandler) {
            if (type === "fetch") fetchHandler = handler;
        } as never;
        originalCaches = global.caches;
        originalFetch = global.fetch;
        global.caches = fakeCaches as never;
        global.fetch = vi.fn(async () => plainResponse()) as never;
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
    });

    it("keeps a public response from another origin — the witness", async () => {
        const url = "https://feeds.example.org/summary/week.geojson";
        await get(url, "same-origin");
        expect(runtimeStore()?.entries.has(url)).toBe(true);
    });

    it("does not keep a same-origin answer the browser sent the cookies with", async () => {
        // Nothing on such a request says "authenticated": no header, no `include`. The cookies of
        // the origin ride along anyway, and the answer is one user's.
        const url = `${origin}/collections/works/items?limit=50`;
        await get(url, "same-origin");
        expect(runtimeStore()?.entries.has(url) ?? false).toBe(false);
    });

    it("keeps a same-origin answer asked for WITHOUT credentials", async () => {
        const url = `${origin}/collections/public/items`;
        await get(url, "omit");
        expect(runtimeStore()?.entries.has(url)).toBe(true);
    });

    it("is bounded: past its cap, the oldest entries leave", async () => {
        for (let i = 0; i < 230; i++) {
            await (
                await fakeCaches.open(runtimeName())
            ).put({ url: `https://old.example/${i}` }, 1);
        }
        await get("https://feeds.example.org/one-more.geojson", "same-origin");
        const cache = runtimeStore() as FakeCache;
        expect(cache.entries.size).toBeLessThanOrEqual(200);
        expect(cache.entries.has("https://old.example/0")).toBe(false);
        expect(cache.entries.has("https://feeds.example.org/one-more.geojson")).toBe(true);
    });

    /** Answers every request to come with `status`. */
    function answerWith(status: number): void {
        const refused = { ...(plainResponse() as object), status, clone: () => refused };
        vi.mocked(global.fetch).mockImplementation(async () => refused as never);
    }

    /** The bucket of ours an address sits in, by its suffix; `null` when nothing holds it. */
    function bucketOf(url: string): string | null {
        for (const [name, cache] of stores) {
            if (cache.entries.has(url)) return name.replace(/^geoleaf-v[^-]*-/, "");
        }
        return null;
    }

    describe("a copy the server withdraws", () => {
        const url = `${origin}/profiles/client-a/layers/parcels.geojson`;
        beforeEach(async () => {
            vi.mocked(global.fetch).mockImplementation(async () => plainResponse() as never);
            await get(url, "same-origin");
            expect(bucketOf(url)).toBe("profile-client-a");
        });
        afterAll(() => {
            vi.mocked(global.fetch).mockImplementation(async () => plainResponse() as never);
        });

        it.each([403, 404, 410])("a %i answered to the next user drops it", async (status) => {
            answerWith(status);
            await get(url, "same-origin");
            expect(bucketOf(url)).toBeNull();
        });

        it("🛑 a 401 keeps it: no session is open, which is how a device comes back from the field", async () => {
            answerWith(401);
            await get(url, "same-origin");
            expect(bucketOf(url)).not.toBeNull();
        });

        it.each([500, 503, 304])("a %i says nothing of it: it stays", async (status) => {
            answerWith(status);
            await get(url, "same-origin");
            expect(bucketOf(url)).toBe("profile-client-a");
        });

        it("the runtime cache follows the same rule", async () => {
            const feed = "https://feeds.example.org/withdrawn.geojson";
            await get(feed, "same-origin");
            expect(bucketOf(feed)).toBe("runtime");
            answerWith(410);
            await get(feed, "same-origin");
            expect(bucketOf(feed)).toBeNull();
        });
    });

    it("an image no build listed stays out of the bucket kept when the device is forgotten", async () => {
        vi.mocked(global.fetch).mockImplementation(async () => plainResponse() as never);
        const url = `${origin}/web/content/plan.png`;
        await get(url, "same-origin");
        expect(bucketOf(url)).toBe("assets");
    });

    /** The runtime store's real name, learnt from a first write. */
    function runtimeName(): string {
        for (const name of stores.keys()) if (name.endsWith("-runtime")) return name;
        return learntRuntimeName;
    }
    let learntRuntimeName = "";
    beforeEach(async () => {
        await get("https://feeds.example.org/probe.geojson", "same-origin");
        for (const name of stores.keys()) if (name.endsWith("-runtime")) learntRuntimeName = name;
        stores.clear();
    });
});
