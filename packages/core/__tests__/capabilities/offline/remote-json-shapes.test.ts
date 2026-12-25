/**
 * What the offline preparation does with a JSON answer that is not the shape it documents.
 *
 * Every body read here was written by a server — the profile's own, or a third party's for
 * a map style. Each case hands one a wrong shape and states what is done with it: a list
 * where an object goes, `null` where an entry goes, a member of another type.
 *
 * Loaded via `await import()` with `.js` specifiers, like the sibling suites: importing
 * `.ts` would register a second module instance and split the coverage report.
 */
import { describe, test, expect, vi, afterEach } from "vitest";

vi.mock("../../../src/capabilities/offline/db/indexeddb.js", () => ({
    IndexedDB: {
        init: vi.fn(async () => undefined),
        get: vi.fn(async () => null),
        put: vi.fn(async () => undefined),
        delete: vi.fn(async () => undefined),
        getAll: vi.fn(async () => []),
    },
}));

const { resolveProfileIcons } =
    await import("../../../src/capabilities/offline/cache/profile-icons.js");
const { StyleResolver } = await import("../../../src/capabilities/offline/cache/style-resolver.js");
const { CacheStorage } = await import("../../../src/capabilities/offline/cache/storage.js");
const { CacheCalculator } = await import("../../../src/capabilities/offline/cache/calculator.js");

const g = globalThis as { fetch?: unknown };

/** Answers every request with `body`, as JSON. */
function answerWith(body: unknown): void {
    g.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => body,
    });
}

/** Answers each URL with the body `bodies` names for it, `404` otherwise. */
function answerByUrl(bodies: Record<string, unknown>): void {
    g.fetch = vi.fn(async (url: string) => {
        const known = Object.prototype.hasOwnProperty.call(bodies, url);
        return {
            ok: known,
            status: known ? 200 : 404,
            headers: new Headers({ "content-type": "application/json" }),
            json: async () => bodies[url],
        };
    });
}

const PROFILE = { Files: { modules: { taxonomy: "config/plugins/taxonomy.json" } } };
const ZONE = { bounds: { north: 1, south: 0, east: 1, west: 0 }, cacheMinZoom: 0, cacheMaxZoom: 2 };

afterEach(() => {
    vi.restoreAllMocks();
    delete g.fetch;
});

describe("taxonomy file — the sprite block", () => {
    test("an `icons` that is a list declares no sprite", async () => {
        answerWith({ enabled: true, icons: ["sprite.svg"] });

        expect(await resolveProfileIcons(PROFILE, "p", "../profiles")).toBeNull();
    });

    test("a `spriteUrl` that is not a text is left out, the block is kept", async () => {
        answerWith({ icons: { spriteUrl: 42, symbolPrefix: "poi-" } });

        const icons = await resolveProfileIcons(PROFILE, "p", "../profiles");

        expect(icons).toEqual({ symbolPrefix: "poi-" });
    });

    test("a body that is not an object declares none", async () => {
        answerWith(null);

        expect(await resolveProfileIcons(PROFILE, "p", "../profiles")).toBeNull();
    });
});

describe("map style — a third-party document", () => {
    const STYLE = "https://tiles.example.org/style.json";

    test("a source that is `null` is skipped, the others are enumerated", async () => {
        answerByUrl({
            [STYLE]: {
                sources: {
                    hole: null,
                    roads: {
                        type: "vector",
                        tiles: ["https://tiles.example.org/{z}/{x}/{y}.pbf"],
                        maxzoom: 14,
                    },
                },
            },
        });

        const resources = await StyleResolver.enumerate(STYLE, ZONE);

        expect(resources.some((r) => r.url.endsWith(".pbf"))).toBe(true);
    });

    test("`tiles` given as a text is not read as a list of templates", async () => {
        answerByUrl({
            [STYLE]: {
                sources: { roads: { type: "vector", tiles: "https://tiles.example.org/t.pbf" } },
            },
        });

        const resources = await StyleResolver.enumerate(STYLE, ZONE);

        // Only the style document itself is listed: a text is not a list of templates.
        expect(resources.filter((r) => r.type !== "style")).toEqual([]);
    });

    test("a layer that is `null` does not stop the glyph enumeration", async () => {
        answerByUrl({
            [STYLE]: {
                glyphs: "https://tiles.example.org/{fontstack}/{range}.pbf",
                layers: [null, { layout: { "text-font": ["Noto Sans"] } }],
            },
        });

        const resources = await StyleResolver.enumerate(STYLE, null);

        expect(resources.some((r) => r.type === "glyph")).toBe(true);
    });
});

describe("profile config — the answer itself", () => {
    test("a body that is not an object is said to be one", async () => {
        answerWith(null);

        await expect(CacheStorage.loadProfileConfig("p")).rejects.toThrow(
            "the answer is not an object"
        );
    });

    test("a list is not a profile either", async () => {
        answerWith([{ id: "a" }]);

        await expect(CacheStorage.loadProfileConfig("p")).rejects.toThrow(
            "the answer is not an object"
        );
    });
});

describe("layer data — bounds of the zone", () => {
    test("a body that is a list, or entries of another type, extend nothing", async () => {
        answerWith({
            type: "FeatureCollection",
            features: ["text", 7, { geometry: "POINT(1 2)" }, { geometry: [] }],
        });

        const bounds = await CacheCalculator.calculateProfileBounds({}, [
            { url: "https://data.example.org/a.geojson", type: "layer" },
        ]);

        expect(bounds).toBeNull();
    });
});
