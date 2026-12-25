/**
 * @tests built-in/geojson/loader/ogc-api-loader
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type * as OgcApiLoader from "../../src/kernel/geojson/loader/ogc-api-loader.ts";

type OgcApiPage = OgcApiLoader.OgcApiPage;
type OgcApiConfig = Parameters<typeof OgcApiLoader.streamOgcApiFeatures>[0];
/** One scripted answer of `mockFetch`: a network failure, or a response. */
type MockPage = Error | { ok?: boolean; status?: number; body?: unknown };

/** Reads a value the case expects present; throws, as the untyped read did, when it is not. */
function must<T>(value: T | null | undefined): T {
    if (value === null || value === undefined) throw new TypeError("expected a value");
    return value;
}

// ─── Mocks ────────────────────────────────────────────────────────────────────

vi.mock("../../src/utils/log/index.js", () => ({
    Log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock("../../src/utils/geo/wkt-parser.js", () => ({
    wktToGeoJSON: (wkt: string) => {
        if (wkt === "POINT(1 2)") return { type: "Point", coordinates: [1, 2] };
        return null;
    },
}));

// validateUrl accepts http/https, rejects others
vi.mock("../../src/utils/general/utils-base.js", () => ({
    validateUrl: (url: unknown) => {
        if (typeof url === "string" && (url.startsWith("http://") || url.startsWith("https://")))
            return url;
        return null;
    },
    debounce: (fn: unknown, _ms: number) => fn,
}));

// `getLog` moved to di-accessors.js at KERNEL S10 — it must be stubbed at its
// own module or the subject resolves the real logger and this mock goes silent.
const __log = vi.hoisted(() => ({
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
}));
vi.mock("../../src/utils/general/di-accessors.js", () => ({
    // ⚠️ STABLE object, not a new one per call. A `() => ({...})` returns a
    // different double at each invocation: the module under test logs into
    // one, the test queries the other, and any message assertion is
    // true-but-empty. Extended on 20/08/2026 to make messages assertable; no
    // existing assertion changes.
    getLog: () => __log,
}));

// ─── Module under test ────────────────────────────────────────────────────────

let fetchOgcApiFeatures: typeof OgcApiLoader.fetchOgcApiFeatures;
let setupAutoRefresh: typeof OgcApiLoader.setupAutoRefresh;
let streamOgcApiFeatures: typeof OgcApiLoader.streamOgcApiFeatures;

beforeAll(async () => {
    const mod = await import("../../src/kernel/geojson/loader/ogc-api-loader.ts");
    fetchOgcApiFeatures = mod.fetchOgcApiFeatures;
    setupAutoRefresh = mod.setupAutoRefresh;
    streamOgcApiFeatures = mod.streamOgcApiFeatures;
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeFeatureCollection(features: unknown[] = [], extra: Record<string, unknown> = {}) {
    return { type: "FeatureCollection", features, ...extra };
}

function mockFetch(pages: MockPage[]) {
    let call = 0;
    global.fetch = vi.fn().mockImplementation(async (_url) => {
        const page = must(pages[call++] ?? pages[pages.length - 1]);
        if (page instanceof Error) throw page;
        return {
            ok: page.ok ?? true,
            status: page.status ?? 200,
            json: async () => page.body,
        };
    });
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("ogc-api-loader — fetchOgcApiFeatures", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("fetches a single page with no next link", async () => {
        const features = [{ type: "Feature", geometry: null, properties: {} }];
        mockFetch([{ body: makeFeatureCollection(features) }]);

        const result = await fetchOgcApiFeatures({ url: "https://api.example.com/items" });

        expect(result.type).toBe("FeatureCollection");
        expect(result.features).toHaveLength(1);
    });

    it("a page holding entries that are not features loads the others", async () => {
        const feature = { type: "Feature", geometry: null, properties: {} };
        mockFetch([{ body: makeFeatureCollection([null, feature, "a text", 3]) }]);

        const result = await fetchOgcApiFeatures({ url: "https://api.example.com/items" });

        expect(result.features).toEqual([feature]);
    });

    it("follows next link to fetch multiple pages", async () => {
        const page1 = makeFeatureCollection(
            [{ type: "Feature", geometry: null, properties: { id: 1 } }],
            { links: [{ rel: "next", href: "https://api.example.com/items?offset=1" }] }
        );
        const page2 = makeFeatureCollection([
            { type: "Feature", geometry: null, properties: { id: 2 } },
        ]);

        mockFetch([{ body: page1 }, { body: page2 }]);

        const result = await fetchOgcApiFeatures({ url: "https://api.example.com/items" });
        expect(result.features).toHaveLength(2);
    });

    it("stops at maxFeatures limit without fetching more pages", async () => {
        const features = Array.from({ length: 5 }, (_, i) => ({
            type: "Feature",
            geometry: null,
            properties: { i },
        }));
        const page1 = makeFeatureCollection(features, {
            links: [{ rel: "next", href: "https://api.example.com/items?offset=5" }],
        });

        mockFetch([{ body: page1 }]);

        const result = await fetchOgcApiFeatures({
            url: "https://api.example.com/items",
            maxFeatures: 3,
        });
        // 🛑 THIS ASSERTION WAS `toBeGreaterThanOrEqual(3)` AND COULD NOT TELL
        // THE DEFECT FROM THE FIX: it passed at 5 (the overshoot) as at 3
        // (the bound). Its comment even documented the overshoot as expected
        // — "all 5 are in". An assertion accepting both answers guards neither.
        expect(result.features.length).toBe(3);
        // Crucially, fetch was called only once (no second page)
        expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    it("SIGNALE la coupe — une collection tronquée n'est pas discernable d'une complète sans ça", async () => {
        const features = Array.from({ length: 5 }, (_, i) => ({
            type: "Feature",
            geometry: null,
            properties: { i },
        }));
        mockFetch([
            {
                body: makeFeatureCollection(features, {
                    links: [{ rel: "next", href: "https://api.example.com/items?offset=5" }],
                }),
            },
        ]);

        const result = await fetchOgcApiFeatures({
            url: "https://api.example.com/items",
            maxFeatures: 3,
        });

        // The member carries BOTH numbers: "it was cut" alone does not say by
        // how much the source was missed, and that second half is what makes
        // the signal actionable.
        expect(result.truncated).toEqual({ limit: 3, fetched: 5 });
    });

    it("ne signale RIEN quand le plafond n'a pas mordu — le membre est absent, pas faux", async () => {
        mockFetch([
            { body: makeFeatureCollection([{ type: "Feature", geometry: null, properties: {} }]) },
        ]);

        const result = await fetchOgcApiFeatures({
            url: "https://api.example.com/items",
            maxFeatures: 10,
        });

        // Absent rather than `truncated: false`: a consumer serialising the
        // collection does not carry a field saying nothing, and
        // `if (fc.truncated)` stays the right read.
        expect("truncated" in result).toBe(false);
    });

    it("applies bbox query parameter", async () => {
        mockFetch([{ body: makeFeatureCollection() }]);

        await fetchOgcApiFeatures({
            url: "https://api.example.com/items",
            bbox: [2.0, 48.0, 3.0, 49.0],
        });

        const calledUrl = must(vi.mocked(global.fetch).mock.calls[0])[0];
        expect(calledUrl).toContain("bbox=2");
    });

    it("overrides config bbox with the explicit bbox argument", async () => {
        mockFetch([{ body: makeFeatureCollection() }]);

        await fetchOgcApiFeatures(
            { url: "https://api.example.com/items", bbox: [0, 0, 1, 1] },
            undefined,
            [5.0, 45.0, 6.0, 46.0]
        );

        const calledUrl = must(vi.mocked(global.fetch).mock.calls[0])[0];
        expect(calledUrl).toContain("bbox=5");
    });

    it("honours AbortSignal and stops pagination", async () => {
        const controller = new AbortController();
        const page1 = makeFeatureCollection([], {
            links: [{ rel: "next", href: "https://api.example.com/items?offset=1" }],
        });

        global.fetch = vi.fn().mockImplementation(async () => {
            controller.abort(); // abort after first call
            return { ok: true, status: 200, json: async () => page1 };
        });

        const result = await fetchOgcApiFeatures(
            { url: "https://api.example.com/items" },
            controller.signal
        );

        // Only one fetch call — loop stopped after abort
        expect(global.fetch).toHaveBeenCalledTimes(1);
        expect(result.type).toBe("FeatureCollection");
    });

    it("throws on invalid (disallowed) URL", async () => {
        await expect(fetchOgcApiFeatures({ url: "ftp://bad.example.com/items" })).rejects.toThrow(
            /Invalid or disallowed URL/
        );
    });

    it("throws on HTTP error status", async () => {
        mockFetch([{ ok: false, status: 403, body: {} }]);

        await expect(fetchOgcApiFeatures({ url: "https://api.example.com/items" })).rejects.toThrow(
            /HTTP 403/
        );
    });

    it("throws when response is not a FeatureCollection", async () => {
        mockFetch([{ body: { type: "Feature", geometry: null, properties: {} } }]);

        await expect(fetchOgcApiFeatures({ url: "https://api.example.com/items" })).rejects.toThrow(
            /not a valid FeatureCollection/
        );
    });

    it("converts string WKT geometry to GeoJSON using wktToGeoJSON", async () => {
        const features = [{ type: "Feature", geometry: "POINT(1 2)", properties: {} }];
        mockFetch([{ body: makeFeatureCollection(features) }]);

        const result = await fetchOgcApiFeatures({ url: "https://api.example.com/items" });

        expect(must(result.features[0]).geometry).toEqual({ type: "Point", coordinates: [1, 2] });
    });

    it("throws when network request fails", async () => {
        global.fetch = vi.fn().mockRejectedValue(new Error("Network failure"));

        await expect(fetchOgcApiFeatures({ url: "https://api.example.com/items" })).rejects.toThrow(
            /Network error/
        );
    });

    it("🛑 refuses a redirection on a source that declares headers, and says so", async () => {
        global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 0, type: "opaqueredirect" });

        await expect(
            fetchOgcApiFeatures({
                url: "https://api.example.com/items",
                headers: { "X-Api-Key": "k" },
            })
        ).rejects.toThrow(/Redirection refused/);
        expect(must(vi.mocked(global.fetch).mock.calls[0])[1]).toMatchObject({
            redirect: "manual",
        });
    });

    it("🛑 marks the collection partial when the next page names another origin", async () => {
        mockFetch([
            {
                body: {
                    ...makeFeatureCollection(),
                    links: [{ rel: "next", href: "https://elsewhere.example/items?page=2" }],
                },
            },
        ]);

        const result = await fetchOgcApiFeatures({ url: "https://api.example.com/items" });
        expect(result.partial).toBe(true);
        expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    it("carries no `partial` member on a walk that reached its end", async () => {
        mockFetch([{ body: makeFeatureCollection() }]);
        const result = await fetchOgcApiFeatures({ url: "https://api.example.com/items" });
        expect("partial" in result).toBe(false);
    });

    it("appends collectionId to base URL when provided", async () => {
        mockFetch([{ body: makeFeatureCollection() }]);

        await fetchOgcApiFeatures({
            url: "https://api.example.com",
            collectionId: "roads",
        });

        const calledUrl = must(vi.mocked(global.fetch).mock.calls[0])[0];
        expect(calledUrl).toContain("/collections/roads/items");
    });

    it("returns empty FeatureCollection on empty page with no next link", async () => {
        mockFetch([{ body: makeFeatureCollection([]) }]);

        const result = await fetchOgcApiFeatures({ url: "https://api.example.com/items" });
        expect(result.features).toHaveLength(0);
    });
});

// ─── setupAutoRefresh ─────────────────────────────────────────────────────────

describe("ogc-api-loader — setupAutoRefresh", () => {
    it("registers moveend listener and invokes reloadFn with viewport bbox", () => {
        const handlers: Record<string, () => void> = {};
        const map = {
            on: (event: string, fn: () => void) => {
                handlers[event] = fn;
            },
            off: (event: string, fn: () => void) => {
                if (handlers[event] === fn) delete handlers[event];
            },
            getBounds: () => ({
                getWest: () => 1,
                getSouth: () => 2,
                getEast: () => 3,
                getNorth: () => 4,
            }),
        };

        const reloadFn = vi.fn();
        setupAutoRefresh(
            map,
            { url: "https://api.example.com/items", autoRefresh: true },
            reloadFn
        );

        // Simulate moveend
        handlers["moveend"]?.();

        expect(reloadFn).toHaveBeenCalledWith([1, 2, 3, 4]);
    });

    it("cleanup function removes the moveend listener", () => {
        const handlers: Record<string, () => void> = {};
        const map = {
            on: (event: string, fn: () => void) => {
                handlers[event] = fn;
            },
            off: (event: string, fn: () => void) => {
                if (handlers[event] === fn) delete handlers[event];
            },
            getBounds: () => ({
                getWest: () => 0,
                getSouth: () => 0,
                getEast: () => 1,
                getNorth: () => 1,
            }),
        };

        const reloadFn = vi.fn();
        const cleanup = setupAutoRefresh(
            map,
            { url: "https://api.example.com/items", autoRefresh: true },
            reloadFn
        );
        cleanup();

        // After cleanup, listener should be removed
        expect(handlers["moveend"]).toBeUndefined();
    });
});

// ─── Pagination by declared cursor ────────────────────────────────────────────
//
// 🛑 THIS BLOCK DOES NOT USE `mockFetch`. That helper replays the LAST page
// indefinitely (`pages[call++] ?? pages[pages.length - 1]`): served with an
// envelope always carrying a cursor, it does not yield a red test — it
// yields a test THAT NEVER ENDS. Overnight, that is a stuck batch, not a red
// to bisect. The mock below is BOUNDED: it throws at the 4th call, so a loop
// that does not stop fails saying so.
describe("pagination par curseur déclaré", () => {
    /**
     * Serves exactly the pages provided, then THROWS.
     *
     * @param {Array<object>} pages The envelopes to serve, in order.
     */
    function boundedFetch(pages: unknown[]) {
        let call = 0;
        global.fetch = vi.fn().mockImplementation(async () => {
            if (call >= pages.length) {
                throw new Error(
                    `${call + 1}th page requested — the loop did not stop on a missing cursor`
                );
            }
            const page = pages[call++];
            return {
                ok: true,
                status: 200,
                headers: { get: () => "application/geo+json" },
                json: async () => page,
            };
        });
        return () => call;
    }

    const withCursor = (id: number, cursor: string | null) => ({
        type: "FeatureCollection",
        features: [{ type: "Feature", id, geometry: null, properties: {} }],
        ...(cursor ? { pagination: { next_cursor: cursor } } : {}),
    });

    it("suit le chemin pointé déclaré, et s'arrête quand il disparaît", async () => {
        const calls = boundedFetch([
            withCursor(1, "https://example.test/items?cursor=b"),
            withCursor(2, "https://example.test/items?cursor=c"),
            withCursor(3, null),
        ]);

        const result = await fetchOgcApiFeatures({
            url: "https://example.test",
            collectionId: "c",
            cursorPath: "pagination.next_cursor",
        });

        expect(result.features).toHaveLength(3);
        expect(calls()).toBe(3);
    });

    it("sans `cursorPath`, la relation de lien standard reste seule maîtresse", async () => {
        const calls = boundedFetch([
            {
                type: "FeatureCollection",
                features: [{ type: "Feature", id: 1, geometry: null, properties: {} }],
                // A cursor is there, but nothing declares it: it must be IGNORED.
                pagination: { next_cursor: "https://example.test/items?cursor=b" },
            },
        ]);

        const result = await fetchOgcApiFeatures({
            url: "https://example.test",
            collectionId: "c",
        });

        expect(result.features).toHaveLength(1);
        expect(calls()).toBe(1);
    });

    it("une valeur qui n'est pas une URL absolue arrête la pagination et le DIT", async () => {
        // The logging module is mocked at the top of the file: THAT double is
        // the one to query, not the real one — importing it here returns the
        // mock, by construction.
        const warn = __log.warn;
        warn.mockClear();
        const calls = boundedFetch([withCursor(1, "eyJvZmZzZXQiOjEwfQ==")]);

        const result = await fetchOgcApiFeatures({
            url: "https://example.test",
            collectionId: "c",
            cursorPath: "pagination.next_cursor",
        });

        expect(result.features).toHaveLength(1);
        expect(calls()).toBe(1);
        // The path AND the value's start must be named: without them, an
        // integrator who misdeclared their path cannot know which of the two
        // is at fault.
        const said = warn.mock.calls.map((c) => c.map(String).join(" ")).join("\n");
        expect(said).toContain("pagination.next_cursor");
    });
});

// ─── streamOgcApiFeatures ─────────────────────────────────────
//
// 🛑 THE POINT OF THESE CASES IS THE EQUIVALENCE, not the stream. `fetchOgcApiFeatures`
// is now a thin accumulator over `streamOgcApiFeatures`, so the twenty cases above are
// already the regression net for the walk itself. What they CANNOT see is the property
// the split exists for: the same features, in the same order, delivered without the
// accumulator ever existing.

describe("streamOgcApiFeatures — la marche, séparée de l'accumulation", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    /** Collects everything the stream hands over, in order. */
    async function drain(
        config: OgcApiConfig,
        signal?: AbortSignal,
        bbox?: [number, number, number, number]
    ) {
        const pages: OgcApiPage[] = [];
        const outcome = await streamOgcApiFeatures(
            config,
            (page) => {
                pages.push(page);
            },
            signal,
            bbox
        );
        return { pages, outcome };
    }

    it("rend les mêmes entités, dans le même ordre, que l'accumulateur", async () => {
        const build = () => [
            {
                body: makeFeatureCollection(
                    [
                        { type: "Feature", geometry: null, properties: { id: 1 } },
                        { type: "Feature", geometry: null, properties: { id: 2 } },
                    ],
                    { links: [{ rel: "next", href: "https://api.example.com/items?offset=2" }] }
                ),
            },
            {
                body: makeFeatureCollection([
                    { type: "Feature", geometry: null, properties: { id: 3 } },
                ]),
            },
        ];

        mockFetch(build());
        const accumulated = await fetchOgcApiFeatures({ url: "https://api.example.com/items" });

        mockFetch(build());
        const { pages, outcome } = await drain({ url: "https://api.example.com/items" });

        expect(pages.map((p) => p.features.map((f) => must(f.properties).id))).toEqual([
            [1, 2],
            [3],
        ]);
        expect(pages.flatMap((p) => [...p.features])).toEqual(accumulated.features);
        expect(outcome.delivered).toBe(3);
        expect(outcome.fetched).toBe(3);
        expect(outcome.aborted).toBe(false);
        expect(outcome.lastCursor).toBeNull();
    });

    it("COUPE PAR PAGE — jamais plus d'une page au-dessus de la borne n'est rendue", async () => {
        // 5 entities on the first page, a cap of 3: the accumulator used to build the
        // five and slice at the end. Streaming must hand over three and no more —
        // otherwise a consumer writing what it receives would store the overflow.
        const features = Array.from({ length: 5 }, (_, i) => ({
            type: "Feature",
            geometry: null,
            properties: { i },
        }));
        mockFetch([
            {
                body: makeFeatureCollection(features, {
                    links: [{ rel: "next", href: "https://api.example.com/items?offset=5" }],
                }),
            },
        ]);

        const { pages, outcome } = await drain({
            url: "https://api.example.com/items",
            maxFeatures: 3,
        });

        expect(pages).toHaveLength(1);
        expect(must(pages[0]).features).toHaveLength(3);
        expect(outcome.delivered).toBe(3);
        // `fetched` stays the RAW count — it is what says by how much the source was
        // missed, and the break is anchored on it, exactly where it was.
        expect(outcome.fetched).toBe(5);
        expect(outcome.truncated).toEqual({ limit: 3, fetched: 5 });
        // The cursor is NOT followed, and NOT reported: a page we decided not to fetch
        // is not a resume point, it is the end of a truncated run.
        expect(must(pages[0]).nextUrl).toBeNull();
        expect(outcome.lastCursor).toBeNull();
    });

    it("🛑 a profile cannot raise the entity ceiling: `maxFeatures` and `limit` are bounded by it", async () => {
        // One answer larger than the ceiling, as a server that ignores `limit` would send.
        const features = Array.from({ length: 12_000 }, (_, i) => ({
            type: "Feature",
            geometry: null,
            properties: { i },
        }));
        mockFetch([{ body: makeFeatureCollection(features) }]);

        const { pages, outcome } = await drain({
            url: "https://api.example.com/items",
            maxFeatures: 1_000_000,
            limit: 500_000,
        });
        // The ceiling is the loader's, 10 000: a declared value above it does not move it.
        expect(outcome.truncated?.limit).toBe(10_000);
        expect(pages.reduce((n, page) => n + page.features.length, 0)).toBe(10_000);
        // And a page is never asked larger than the ceiling.
        const asked = String(vi.mocked(globalThis.fetch).mock.calls[0]?.[0]);
        expect(new URL(asked).searchParams.get("limit")).toBe("10000");
    });

    it("porte le total de la SOURCE quand le serveur le sert — et rien quand il ne le sert pas", async () => {
        const features = Array.from({ length: 4 }, (_, i) => ({
            type: "Feature",
            geometry: null,
            properties: { i },
        }));

        mockFetch([
            {
                body: makeFeatureCollection(features, {
                    numberMatched: 31337,
                    links: [{ rel: "next", href: "https://api.example.com/items?offset=4" }],
                }),
            },
        ]);
        const served = await drain({ url: "https://api.example.com/items", maxFeatures: 2 });
        // 🛑 The honest "M" of an "N out of M". `fetched` is 4 here — one page past the
        // bound — and reading THAT as the collection's size would announce "2 out of 4"
        // for a layer holding 31 337.
        expect(served.outcome.truncated).toEqual({ limit: 2, fetched: 4, matched: 31337 });
        expect(must(served.pages[0]).matched).toBe(31337);

        mockFetch([
            {
                body: makeFeatureCollection(features, {
                    links: [{ rel: "next", href: "https://api.example.com/items?offset=4" }],
                }),
            },
        ]);
        const silent = await drain({ url: "https://api.example.com/items", maxFeatures: 2 });
        // Absent, never guessed: a total that cannot be measured is not invented.
        expect(silent.outcome.truncated).toEqual({ limit: 2, fetched: 4 });
        expect("matched" in must(silent.outcome.truncated)).toBe(false);
        expect(must(silent.pages[0]).matched).toBeUndefined();
    });

    it("donne le curseur de la page SUIVANTE — le point de reprise du consommateur", async () => {
        mockFetch([
            {
                body: makeFeatureCollection(
                    [{ type: "Feature", geometry: null, properties: { id: 1 } }],
                    { links: [{ rel: "next", href: "https://api.example.com/items?offset=1" }] }
                ),
            },
            {
                body: makeFeatureCollection([
                    { type: "Feature", geometry: null, properties: { id: 2 } },
                ]),
            },
        ]);

        const { pages } = await drain({ url: "https://api.example.com/items" });

        expect(must(pages[0]).nextUrl).toBe("https://api.example.com/items?offset=1");
        expect(must(pages[1]).nextUrl).toBeNull();
        expect(pages.map((p) => p.index)).toEqual([0, 1]);
    });

    it("ATTEND le consommateur avant de demander la page suivante", async () => {
        // ⚠️ This is the property that bounds memory, and it is invisible in a
        // synchronous consumer: without the await, the loop would fetch page 2 while
        // page 1 is still being written, and the peak this split exists to cut comes
        // straight back.
        const order: string[] = [];
        global.fetch = vi.fn().mockImplementation(async () => {
            order.push("fetch");
            const call = order.filter((o) => o === "fetch").length;
            return {
                ok: true,
                status: 200,
                json: async () =>
                    makeFeatureCollection(
                        [{ type: "Feature", geometry: null, properties: { call } }],
                        call === 1
                            ? { links: [{ rel: "next", href: "https://api.example.com/x?p=2" }] }
                            : {}
                    ),
            };
        });

        await streamOgcApiFeatures({ url: "https://api.example.com/items" }, async () => {
            await new Promise((r) => setTimeout(r, 5));
            order.push("consumed");
        });

        expect(order).toEqual(["fetch", "consumed", "fetch", "consumed"]);
    });

    it("un signal levé entre deux pages rend `aborted`, et ce qui est rendu reste rendu", async () => {
        const controller = new AbortController();
        mockFetch([
            {
                body: makeFeatureCollection(
                    [{ type: "Feature", geometry: null, properties: { id: 1 } }],
                    { links: [{ rel: "next", href: "https://api.example.com/items?offset=1" }] }
                ),
            },
            {
                body: makeFeatureCollection([
                    { type: "Feature", geometry: null, properties: { id: 2 } },
                ]),
            },
        ]);

        const pages: OgcApiPage[] = [];
        const outcome = await streamOgcApiFeatures(
            { url: "https://api.example.com/items" },
            (page) => {
                pages.push(page);
                controller.abort();
            },
            controller.signal
        );

        expect(pages).toHaveLength(1);
        expect(outcome.aborted).toBe(true);
        // The unfollowed cursor is what a resumable consumer persists.
        expect(outcome.lastCursor).toBe("https://api.example.com/items?offset=1");
    });
});

// ─── The caller judges the cursor ─────────────────────────────────────────────
//
// `config.url` is the caller's own statement; every page after the first is asked at a URL the
// SERVER rendered. The walk takes an optional judge and stops on its refusal — saying so, since
// a walk that merely stopped would read as an exhausted source.
describe("streamOgcApiFeatures — le curseur est soumis au juge de l'appelant", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    const twoPages = (): [MockPage, MockPage] => [
        {
            body: makeFeatureCollection(
                [{ type: "Feature", geometry: null, properties: { id: 1 } }],
                { links: [{ rel: "next", href: "https://ailleurs.example/items?offset=1" }] }
            ),
        },
        {
            body: makeFeatureCollection([
                { type: "Feature", geometry: null, properties: { id: 2 } },
            ]),
        },
    ];
    const walk = async (followCursor: (url: string) => boolean) => {
        const pages: OgcApiPage[] = [];
        const outcome = await streamOgcApiFeatures(
            { url: "https://api.example.com/items" },
            (page) => {
                pages.push(page);
            },
            undefined,
            undefined,
            undefined,
            followCursor
        );
        return { pages, outcome };
    };

    it("🛑 un refus arrête la marche AVANT la requête, et le rapport le dit", async () => {
        mockFetch(twoPages());
        const judge = vi.fn(() => false);

        const { pages, outcome } = await walk(judge);

        expect(judge).toHaveBeenCalledWith("https://ailleurs.example/items?offset=1");
        expect(global.fetch).toHaveBeenCalledTimes(1);
        // The page that carried the cursor was handed over: it came from the judged URL.
        expect(pages).toHaveLength(1);
        expect(outcome.cursorRefused).toBe(true);
        expect(outcome.lastCursor).toBe("https://ailleurs.example/items?offset=1");
        expect(outcome.aborted).toBe(false);
    });

    it("un juge qui accepte laisse la marche aller au bout, sans membre `cursorRefused`", async () => {
        // On the walk's own origin: a judge's consent no longer carries a cursor to another one
        // (see the last suite of this file, on the walk bounding itself).
        const [, second] = twoPages();
        mockFetch([
            {
                body: makeFeatureCollection(
                    [{ type: "Feature", geometry: null, properties: { id: 1 } }],
                    { links: [{ rel: "next", href: "https://api.example.com/items?offset=1" }] }
                ),
            },
            second,
        ]);

        const { pages, outcome } = await walk(() => true);

        expect(pages).toHaveLength(2);
        expect("cursorRefused" in outcome).toBe(false);
    });

    it("le juge n'est pas consulté quand la page ne rend aucun curseur", async () => {
        mockFetch([twoPages()[1]]);
        const judge = vi.fn(() => false);

        const { outcome } = await walk(judge);

        expect(judge).not.toHaveBeenCalled();
        expect("cursorRefused" in outcome).toBe(false);
    });
});

// ─── A cut that lands exactly on a page boundary ──────────────────────────────
//
// 🛑 THE LOOP STOPPED WITHOUT KNOWING. `capReached` is `fetched >= maxFeatures`, and it stops
// the walk before the next page is asked for; `truncated` was set on `fetched > maxFeatures`
// only. When the cap falls exactly on a page boundary, the two disagree: the walk stops on a
// page that links to more, and the run reports itself complete. Every consumer then took a
// subset for the whole collection — the truncation notice stayed silent, and a pull that
// removes what the source no longer serves would remove what it simply never asked for.

describe("streamOgcApiFeatures — une coupe qui tombe pile sur une fin de page", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    const page = (ids: number[], extra: Record<string, unknown> = {}) => ({
        body: makeFeatureCollection(
            ids.map((id) => ({ type: "Feature", geometry: null, properties: { id } })),
            extra
        ),
    });

    it("🛑 la page coupée annonce une suite : le lot est TRONQUÉ, et le dit", async () => {
        mockFetch([
            page([1, 2], {
                numberMatched: 4,
                links: [{ rel: "next", href: "https://api.example.com/items?offset=2" }],
            }),
            page([3, 4]),
        ]);

        const outcome = await streamOgcApiFeatures(
            { url: "https://api.example.com/items", maxFeatures: 2 },
            () => {}
        );

        expect(outcome.delivered).toBe(2);
        expect(outcome.truncated).toEqual({ limit: 2, fetched: 2, matched: 4 });
    });

    it("🛑 idem pour un curseur déclaré (`cursorPath`)", async () => {
        mockFetch([
            page([1, 2], { pagination: { next_cursor: "https://api.example.com/items?c=2" } }),
            page([3, 4]),
        ]);

        const outcome = await streamOgcApiFeatures(
            {
                url: "https://api.example.com/items",
                maxFeatures: 2,
                cursorPath: "pagination.next_cursor",
            },
            () => {}
        );

        expect(outcome.truncated).toMatchObject({ limit: 2, fetched: 2 });
    });

    it("une source qui tient EXACTEMENT dans le plafond n'est pas tronquée", async () => {
        mockFetch([page([1, 2], { numberMatched: 2 })]);

        const outcome = await streamOgcApiFeatures(
            { url: "https://api.example.com/items", maxFeatures: 2 },
            () => {}
        );

        expect(outcome.delivered).toBe(2);
        expect(outcome.truncated).toBeUndefined();
    });
});

// ─── The walk bounds itself, whoever calls it ─────────────────────────────────
//
// A cursor is the server's word. Without a caller's judge, the walk used to follow it anywhere
// and for ever: to another origin — with the headers the layer declares — round a cycle, or
// through an endless run of empty pages.
describe("streamOgcApiFeatures — la marche se borne elle-même", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    const START = "https://api.example.com/items";
    const feature = (id: number) => ({ type: "Feature", geometry: null, properties: { id } });
    const withNext = (features: unknown[], href: string) =>
        makeFeatureCollection(features, { links: [{ rel: "next", href }] });

    /**
     * Serves `page(n, url)` to the n-th request, and fails loudly past `runaway` requests: an
     * unbounded walk must end the case red, not hang it.
     */
    function scriptFetch(page: (n: number, url: string) => unknown, runaway: number) {
        const calls: Array<{ url: string; headers: unknown }> = [];
        global.fetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
            calls.push({ url, headers: init?.headers });
            if (calls.length > runaway) throw new Error("runaway walk");
            return { ok: true, status: 200, json: async () => page(calls.length - 1, url) };
        });
        return calls;
    }

    it("🛑 un `next` vers une autre origine n'est jamais demandé : ses en-têtes ne partent pas", async () => {
        const calls = scriptFetch(
            (n) =>
                n === 0
                    ? withNext([feature(1)], "https://evil.example/items?offset=1")
                    : makeFeatureCollection([feature(2)]),
            10
        );
        const pages: OgcApiPage[] = [];

        const outcome = await streamOgcApiFeatures(
            { url: START, headers: { "X-Api-Key": "k" } },
            (page) => {
                pages.push(page);
            }
        );

        expect(calls).toHaveLength(1);
        expect(calls.some((call) => call.url.startsWith("https://evil.example"))).toBe(false);
        // The page that carried the cursor is delivered; the run says it is partial.
        expect(pages).toHaveLength(1);
        expect(outcome.cursorRefused).toBe(true);
        expect(outcome.lastCursor).toBe("https://evil.example/items?offset=1");
    });

    it.each([
        ["un autre schéma", "http://api.example.com/items?offset=1"],
        ["un autre port", "https://api.example.com:8443/items?offset=1"],
        ["un sous-domaine", "https://data.api.example.com/items?offset=1"],
    ])("l'origine se juge entière : %s est refusé", async (_label, href) => {
        const calls = scriptFetch((n) => (n === 0 ? withNext([feature(1)], href) : {}), 10);

        const outcome = await streamOgcApiFeatures({ url: START }, () => {});

        expect(calls).toHaveLength(1);
        expect(outcome.cursorRefused).toBe(true);
    });

    it("un juge qui accepte ne lève pas la règle d'origine", async () => {
        const calls = scriptFetch(
            (n) => (n === 0 ? withNext([feature(1)], "https://evil.example/items?offset=1") : {}),
            10
        );
        const judge = vi.fn(() => true);

        const outcome = await streamOgcApiFeatures(
            { url: START },
            () => {},
            undefined,
            undefined,
            undefined,
            judge
        );

        expect(judge).toHaveBeenCalledWith("https://evil.example/items?offset=1");
        expect(calls).toHaveLength(1);
        expect(outcome.cursorRefused).toBe(true);
    });

    it("le chemin d'affichage est borné de même : `fetchOgcApiFeatures` ne suit pas l'autre origine", async () => {
        const calls = scriptFetch(
            (n) =>
                n === 0
                    ? withNext([feature(1)], "https://evil.example/items?offset=1")
                    : makeFeatureCollection([feature(2)]),
            10
        );

        const result = await fetchOgcApiFeatures({ url: START, headers: { "X-Api-Key": "k" } });

        expect(calls).toHaveLength(1);
        expect(result.features).toHaveLength(1);
    });

    it("🛑 des pages vides qui se suivent sans fin arrêtent la marche", async () => {
        const calls = scriptFetch((n) => withNext([], `${START}?offset=${n + 1}`), 200);

        const outcome = await streamOgcApiFeatures({ url: START }, () => {});

        expect(calls.length).toBeLessThanOrEqual(5);
        expect(outcome.cursorRefused).toBe(true);
        expect(outcome.delivered).toBe(0);
    });

    it("une page vide isolée ne coupe pas une source qui reprend", async () => {
        const calls = scriptFetch((n) => {
            if (n === 0) return withNext([feature(1)], `${START}?offset=1`);
            if (n === 1) return withNext([], `${START}?offset=2`);
            return makeFeatureCollection([feature(2)]);
        }, 10);

        const outcome = await streamOgcApiFeatures({ url: START }, () => {});

        expect(calls).toHaveLength(3);
        expect(outcome.delivered).toBe(2);
        expect("cursorRefused" in outcome).toBe(false);
    });

    it("🛑 un cycle A → B → A s'arrête à la première adresse déjà demandée", async () => {
        const first = `${START}?f=json&limit=1000`;
        const calls = scriptFetch(
            (n) => withNext([feature(n)], n % 2 === 0 ? `${START}?page=b` : first),
            50
        );

        const outcome = await streamOgcApiFeatures({ url: START }, () => {});

        expect(calls.map((call) => call.url)).toEqual([first, `${START}?page=b`]);
        expect(outcome.cursorRefused).toBe(true);
        expect(outcome.lastCursor).toBe(first);
    });

    it("🛑 le nombre de pages suivies est plafonné, même quand chaque page apporte une entité", async () => {
        const calls = scriptFetch((n) => withNext([feature(n)], `${START}?offset=${n + 1}`), 5000);

        const outcome = await streamOgcApiFeatures(
            { url: START, maxFeatures: 1_000_000 },
            () => {}
        );

        expect(calls).toHaveLength(1000);
        expect(outcome.cursorRefused).toBe(true);
        expect(outcome.delivered).toBe(1000);
        expect("truncated" in outcome).toBe(false);
    });
});

// ─── A page is read under a byte ceiling ──────────────────────────────────────
describe("streamOgcApiFeatures — une page se lit sous plafond d'octets", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("🛑 une page qui ne s'arrête pas est coupée, et l'erreur dit pourquoi", async () => {
        // 1 MiB per pull, and a loud failure well past the ceiling: an unbounded read ends red.
        const chunk = new Uint8Array(1024 * 1024).fill(0x20);
        let pulls = 0;
        const body = new ReadableStream<Uint8Array>({
            pull(controller) {
                pulls += 1;
                if (pulls > 70) controller.error(new Error("runaway read"));
                else controller.enqueue(chunk);
            },
        });
        global.fetch = vi.fn().mockResolvedValue(new Response(body));

        const failure = await streamOgcApiFeatures(
            { url: "https://api.example.com/items" },
            () => {}
        ).catch((error: unknown) => error);

        expect(failure).toMatchObject({ name: "ResponseTooLargeError" });
        expect(pulls).toBeLessThanOrEqual(52);
    });
});
