/**
 * polling-freshness.test.ts — what a polling feed shows is what its server says now, and a server
 * that stays silent is reported as such. The real source on one side, the real service worker of
 * the core on the other: only the network and the Cache store are replaced.
 */

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PollingSource } from "../sources/polling-source.js";
import { validateRealtimeConfig } from "../config.js";

class FakeCache {
    readonly entries = new Map<string, Response>();
    async match(r: Request | string): Promise<Response | undefined> {
        return this.entries.get(typeof r === "string" ? r : r.url)?.clone();
    }
    async put(r: Request, v: Response): Promise<void> {
        this.entries.set(r.url, v);
    }
    async keys(): Promise<{ url: string }[]> {
        return [...this.entries.keys()].map((url) => ({ url }));
    }
    async delete(r: Request): Promise<boolean> {
        return this.entries.delete(r.url);
    }
}

type FetchEvent = { request: Request; respondWith: (answer: Promise<Response>) => void };

const origin = self.location.origin;
const stores = new Map<string, FakeCache>();
let onFetch: (event: FetchEvent) => void;
let network: () => Promise<Response>;

const storeOf = (name: string): FakeCache => {
    const store = stores.get(name) ?? new FakeCache();
    stores.set(name, store);
    return store;
};

/** The page's `fetch` under the worker, which itself calls the network with a `Request`. */
function fetchUnderWorker(cacheMode?: RequestCache): typeof fetch {
    return async (input, init) => {
        if (input instanceof Request) return network();
        const request = new Request(new URL(String(input), origin).href);
        // The test DOM's Request drops `cache`; a browser exposes it, and the worker reads it.
        Object.defineProperty(request, "cache", { value: cacheMode ?? init?.cache ?? "default" });
        let answer: Promise<Response> | undefined;
        onFetch({ request, respondWith: (given) => (answer = given) });
        return answer ?? network();
    };
}

const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 25));
const body = (v: number): Response =>
    new Response(JSON.stringify({ v }), {
        status: 200,
        headers: { "content-type": "application/json" },
    });

/** One round of a feed: what it delivers, and how many outages it says. */
async function round(url: string, fallback?: string): Promise<{ got: unknown[]; out: number }> {
    const got: unknown[] = [];
    let out = 0;
    const source = new PollingSource(url, 1e6, "json", fallback);
    source.onData((data) => got.push(data));
    source.onOutage(() => out++);
    source.start();
    await settle();
    source.stop();
    return { got, out };
}

beforeAll(async () => {
    const listen = globalThis.addEventListener;
    globalThis.addEventListener = ((type: string, handler: typeof onFetch) => {
        if (type === "fetch") onFetch = handler;
    }) as typeof listen;
    vi.stubGlobal("caches", {
        open: async (name: string) => storeOf(name),
        keys: async () => [...stores.keys()],
        delete: async (name: string) => stores.delete(name),
    });
    await import("../../../../core/src/kernel/storage/sw-core.js" as string);
    globalThis.addEventListener = listen;
});

beforeEach(() => {
    stores.clear();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(console, "info").mockImplementation(() => undefined);
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("a polling feed under the service worker", () => {
    const FEEDS = [
        "https://feed.example/positions",
        "https://feed.example/vehicles.pbf",
        `${origin}/profiles/p/positions.json`,
    ];

    it.each(FEEDS)("%s: each round brings the value of the moment", async (url) => {
        vi.stubGlobal("fetch", fetchUnderWorker());
        network = async () => body(1);
        expect(await round(url)).toEqual({ got: [{ v: 1 }], out: 0 });
        network = async () => body(2);
        expect(await round(url)).toEqual({ got: [{ v: 2 }], out: 0 });
    });

    it.each(FEEDS)("%s: a server that is down is said, no copy is delivered", async (url) => {
        vi.stubGlobal("fetch", fetchUnderWorker());
        network = async () => body(1);
        await round(url);
        network = async () => Promise.reject(new TypeError("server down"));
        expect(await round(url)).toEqual({ got: [], out: 1 });
    });

    it("witness: asked for like any other request, the worker does serve its copy", async () => {
        vi.stubGlobal("fetch", fetchUnderWorker("default"));
        network = async () => body(1);
        await round("https://feed.example/positions");
        network = async () => Promise.reject(new TypeError("server down"));
        expect(await round("https://feed.example/positions")).toEqual({ got: [{ v: 1 }], out: 0 });
    });

    it("leaves the fallback snapshot to the cache, where it is found without a network", async () => {
        const asked = vi.fn(async (url: string, init?: RequestInit) => {
            void init;
            return url === "/snapshot.json" ? body(0) : new Response("", { status: 503 });
        });
        vi.stubGlobal("fetch", asked);
        await round("https://feed.example/positions", "/snapshot.json");
        expect(asked.mock.calls.map(([, init]) => init?.cache)).toEqual(["no-store", undefined]);
    });
});

describe("a server that does not answer", () => {
    const silent = (): Promise<Response> => new Promise(() => undefined);

    function feed(intervalMs: number, answer: () => Promise<Response>) {
        vi.useFakeTimers();
        const asked = vi.fn((_url: string, _init?: RequestInit) => answer());
        vi.stubGlobal("fetch", asked);
        const got = vi.fn();
        const outage = vi.fn();
        const source = new PollingSource("https://feed.example", intervalMs, "json");
        source.onData(got);
        source.onOutage(outage);
        source.start();
        return { asked, got, outage, source };
    }

    it("is asked one question at a time, and said to be out after 15 seconds", async () => {
        const { asked, outage, source } = feed(5000, silent);
        await vi.advanceTimersByTimeAsync(14_999);
        expect(asked).toHaveBeenCalledTimes(1);
        expect(outage).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(outage).toHaveBeenCalledTimes(1);
        expect(asked.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
        await vi.advanceTimersByTimeAsync(45_000);
        expect(asked.mock.calls.length).toBeLessThanOrEqual(4);
        source.stop();
    });

    it("is given the length of its interval when that is longer, and a minute at most", async () => {
        const slow = feed(40_000, silent);
        await vi.advanceTimersByTimeAsync(39_999);
        expect(slow.outage).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(slow.outage).toHaveBeenCalledTimes(1);
        slow.source.stop();
        const rare = feed(3_600_000, silent);
        await vi.advanceTimersByTimeAsync(60_000);
        expect(rare.outage).toHaveBeenCalledTimes(1);
        rare.source.stop();
    });

    it("is out too when it starts an answer and never ends it", async () => {
        const { outage, source } = feed(5000, async () => {
            const endless = new ReadableStream<Uint8Array>({
                start: (stream) => stream.enqueue(new TextEncoder().encode("{")),
            });
            return new Response(endless, { status: 200 });
        });
        await vi.advanceTimersByTimeAsync(15_000);
        expect(outage).toHaveBeenCalledTimes(1);
        source.stop();
    });

    it("leaves no trace once stopped, and can be started again at once", async () => {
        const { asked, outage, source } = feed(5000, silent);
        source.stop();
        source.start();
        expect(asked).toHaveBeenCalledTimes(2);
        source.stop();
        await vi.advanceTimersByTimeAsync(120_000);
        expect(asked).toHaveBeenCalledTimes(2);
        expect(outage).not.toHaveBeenCalled();
    });

    it("witness: a slow answer inside the delay is delivered", async () => {
        const late = (): Promise<Response> =>
            new Promise((done) => setTimeout(() => done(body(1)), 12_000));
        const { got, outage, source } = feed(5000, late);
        await vi.advanceTimersByTimeAsync(12_000);
        expect(got).toHaveBeenCalledWith({ v: 1 }, false);
        expect(outage).not.toHaveBeenCalled();
        source.stop();
    });

    it("sets aside an answer that never stops growing", async () => {
        vi.useRealTimers();
        const block = new Uint8Array(1024 * 1024);
        let sent = 0;
        vi.stubGlobal("fetch", async () => {
            const flood = new ReadableStream<Uint8Array>({
                pull: (stream) => {
                    sent++;
                    if (sent > 200) stream.close();
                    else stream.enqueue(block);
                },
            });
            return new Response(flood, { status: 200 });
        });
        expect(await round("https://feed.example/flood")).toEqual({ got: [], out: 1 });
        expect(sent).toBeLessThan(60);
    });
});

describe("intervalMs", () => {
    const read = (intervalMs: unknown): number | undefined =>
        validateRealtimeConfig(
            {
                enabled: true,
                source: "polling",
                decoder: "json",
                url: "https://f.example",
                intervalMs,
            },
            "l"
        ).intervalMs;

    it.each([0, -5, Number.NaN, Infinity, "5000", null])("%s leaves the default", (value) => {
        expect(read(value)).toBe(30_000);
    });

    it("is one second at least, and a length a timer can hold at most", () => {
        expect([read(1), read(999), read(1000)]).toEqual([1000, 1000, 1000]);
        expect(read(1e12)).toBe(2 ** 31 - 1);
    });

    it("witness: a usual value is kept", () => {
        expect(read(5000)).toBe(5000);
    });
});
