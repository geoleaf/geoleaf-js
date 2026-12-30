/**
 * Unit tests — `capabilities/offline/cache/storage.ts` (CacheStorage), gisement moteur offline.
 *
 * File at 58%: the cache's IndexedDB layer (manifest, layer selection, purge,
 * quota, profile loading). Under `capabilities/offline`, `../core/indexeddb.js`
 * is redirected by `__tests__/setup.ts` to the in-memory mock
 * `__mocks__/indexeddb-double.ts` ("metadata" store + preferences). We import the
 * SAME mock singleton to reset it between tests (`clearMockStore`) and drive
 * CacheStorage, which writes/reads through it.
 *
 * ⚠️ `getCachedUrls` is NOT covered here: it reads the "layers" store by
 * CURSOR, which this minimal mock (metadata only, no `openCursor`) cannot
 * produce — it would take `fake-indexeddb`, which the setup redirect prevents
 * for offline importers.
 */
import { vi, describe, test, expect, beforeEach, afterEach } from "vitest";

import { CacheStorage, readCachedBytes } from "../../../src/capabilities/offline/cache/storage.js";
// Same instance storage.ts receives through the setup.ts redirect.
import { IndexedDB, clearMockStore } from "../../__mocks__/indexeddb-double.js";

function present<T>(v: T | null | undefined): T {
    if (v === null || v === undefined) throw new Error("expected a value");
    return v;
}

// Local view of the globals this suite installs and removes.
const g = globalThis as { GeoLeaf?: Record<string, unknown>; fetch?: unknown };

let seq = 0;
const pid = () => `prof-${seq}`;

beforeEach(() => {
    seq += 1;
    clearMockStore();
    g.GeoLeaf = {
        ...(g.GeoLeaf ?? {}),
        Log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
        Config: { get: (_k: string, fb: unknown) => fb },
    };
});

afterEach(() => {
    vi.restoreAllMocks();
});

// ── Layer selection ───────────────────────────────────────────────────────────────

describe("layer selection", () => {
    test("round-trip save → load, timestamp estampillé si absent", async () => {
        await CacheStorage.saveLayerSelection(pid(), { layers: ["a"], basemaps: ["osm"] });
        const loaded = await CacheStorage.loadLayerSelection(pid());
        expect(present(loaded).layers).toEqual(["a"]);
        expect(present(loaded).basemaps).toEqual(["osm"]);
        expect(typeof present(loaded).timestamp).toBe("number");
    });

    test("timestamp fourni par l'appelant est préservé", async () => {
        await CacheStorage.saveLayerSelection(pid(), { layers: [], basemaps: [], timestamp: 42 });
        expect(present(await CacheStorage.loadLayerSelection(pid())).timestamp).toBe(42);
    });

    test("sélection absente → null", async () => {
        expect(await CacheStorage.loadLayerSelection("jamais")).toBeNull();
    });
});

// ── Manifest ──────────────────────────────────────────────────────────────────────

describe("manifest", () => {
    const results = {
        cached: ["u1", "u2"],
        failed: [],
        totalSize: 4096,
        resourcesCount: 2,
        duration: 100,
    };

    test("save → get round-trip (résout resources depuis cached)", async () => {
        await CacheStorage.saveManifest(pid(), results);
        const m = await CacheStorage.getManifest(pid());
        expect(present(m).resourcesCount).toBe(2);
        expect(present(m).totalSize).toBe(4096);
        expect((present(m).resources as Array<{ url: string }>).map((r) => r.url)).toEqual([
            "u1",
            "u2",
        ]);
    });

    test("getManifest absent → null ; getCacheStatus délègue à getManifest", async () => {
        expect(await CacheStorage.getManifest("absent")).toBeNull();
        await CacheStorage.saveManifest(pid(), results);
        expect(await CacheStorage.getCacheStatus(pid())).toMatchObject({ resourcesCount: 2 });
    });

    test("deleteManifest retire l'entrée", async () => {
        await CacheStorage.saveManifest(pid(), results);
        await CacheStorage.deleteManifest(pid());
        expect(await CacheStorage.getManifest(pid())).toBeNull();
    });

    test("getCachedProfiles liste les profils manifestés (isolé par clearMockStore)", async () => {
        await CacheStorage.saveManifest("alpha", results);
        await CacheStorage.saveManifest("beta", results);
        const list = await CacheStorage.getCachedProfiles();
        expect(list.sort()).toEqual(["alpha", "beta"]);
    });
});

// ── clearCache ──────────────────────────────────────────────────────────────────────

describe("clearCache", () => {
    test("purge sélection + manifeste, rend le compte, émet l'événement", async () => {
        await CacheStorage.saveLayerSelection(pid(), { layers: ["a"], basemaps: [] });
        await CacheStorage.saveManifest(pid(), {
            cached: ["u1"],
            failed: [],
            totalSize: 1,
            resourcesCount: 1,
            duration: 1,
        });
        const evt = vi.fn();
        document.addEventListener("geoleaf:cache:cleared", evt, { once: true });

        const deleted = await CacheStorage.clearCache(pid());

        expect(deleted).toBeGreaterThanOrEqual(1);
        expect(await CacheStorage.getManifest(pid())).toBeNull();
        expect(evt).toHaveBeenCalled();
        expect(present(evt.mock.calls[0])[0].detail).toMatchObject({ profileId: pid() });
    });
});

// ── getCachedUrls (cursor over the "layers" store) ───────────────────────────────────

describe("getCachedUrls", () => {
    test("liste les URLs des couches du profil, ignore les autres", async () => {
        await IndexedDB.cacheLayer("url-1", { a: 1 }, pid(), {});
        await IndexedDB.cacheLayer("url-2", { b: 2 }, pid(), {});
        await IndexedDB.cacheLayer("autre", { c: 3 }, "autre-profil", {});

        const urls = await CacheStorage.getCachedUrls(pid());
        expect(urls.has("url-1")).toBe(true);
        expect(urls.has("url-2")).toBe(true);
        expect(urls.has("autre")).toBe(false);
    });

    test("aucune couche → set vide", async () => {
        expect((await CacheStorage.getCachedUrls("vide")).size).toBe(0);
    });
});

// ── readCachedBytes (the profileId index of the "layers" store) ─────────────────────────

describe("readCachedBytes", () => {
    beforeEach(() => vi.stubGlobal("IDBKeyRange", { only: (v: unknown) => ({ only: v }) }));
    afterEach(() => vi.unstubAllGlobals());

    test("additionne la taille des enregistrements du profil, et seulement les siens", async () => {
        // The size lives on each record (written by `cacheLayer`); the manifest has none, and
        // summing it made a first preparation over cached resources announce « 0.00 MB ».
        await IndexedDB.cacheLayer("url-1", { a: 1 }, pid(), { size: 1000 });
        await IndexedDB.cacheLayer("url-2", { b: 2 }, pid(), { size: 2500 });
        await IndexedDB.cacheLayer("autre", { c: 3 }, "autre-profil", { size: 9999 });

        expect(await readCachedBytes(pid())).toBe(3500);
    });

    test("aucun enregistrement → 0", async () => {
        expect(await readCachedBytes("vide")).toBe(0);
    });
});

// ── Storage quota ───────────────────────────────────────────────────────────────────

// ⚠️ THE `getStorageQuota` BLOCK IS REMOVED — third copy of the same quota
// reader, with no production caller. See `CacheManager.getStorageQuota()`.

// ── loadProfileConfig ────────────────────────────────────────────────────────────────

describe("loadProfileConfig", () => {
    afterEach(() => {
        delete g.fetch;
    });

    test("charge profile.json (couches inline → pas de fetch supplémentaire)", async () => {
        g.fetch = vi.fn(async () => ({
            ok: true,
            json: async () => ({ id: "t", layers: [{ id: "l1" }] }),
        }));
        const profile = await CacheStorage.loadProfileConfig("tourism");
        expect(profile.id).toBe("t");
        expect(profile.layers).toEqual([{ id: "l1" }]);
    });

    test("réponse non ok → jette", async () => {
        g.fetch = vi.fn(async () => ({ ok: false, status: 404 }));
        await expect(CacheStorage.loadProfileConfig("nope")).rejects.toThrow(/404/);
    });

    // `offline-ui` shows this message as it is, under the window's own error line: hard-coded, it
    // reached a reader of another language — in French whatever the page, then in English.
    test.each([
        ["fr", /Le serveur n'a pas répondu.*«\s+tourism\s+»/],
        ["en", /The server did not answer.*“tourism”/],
    ])(
        "🛑 un profil qui ne répond pas se dit dans la langue de la page (%s)",
        async (lang, said) => {
            vi.useFakeTimers();
            localStorage.setItem("gl-lang", lang);
            g.fetch = vi.fn(
                (_url: unknown, init: { signal: AbortSignal }) =>
                    new Promise((_resolve, reject) => {
                        init.signal.addEventListener("abort", () =>
                            reject(new DOMException("aborted", "AbortError"))
                        );
                    })
            );
            const loading = CacheStorage.loadProfileConfig("tourism").catch((e) => e);
            await vi.advanceTimersByTimeAsync(60_000);
            expect((await loading).message).toMatch(said);
            localStorage.removeItem("gl-lang");
            vi.useRealTimers();
        }
    );
});
