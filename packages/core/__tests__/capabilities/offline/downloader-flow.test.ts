/**
 * Unit tests — `capabilities/offline/cache/downloader.ts`, the download flow (offline).
 *
 * File at 48%: the orchestrator downloading a profile (already-cached
 * resolution, estimation, worker pool, tiles vs others, summary + event).
 * Mocked delegates (RetryHandler, ProgressTracker, FetchManager,
 * CacheStorage, CacheMetrics) — pure orchestrator; RetryHandler.retry runs
 * the real `_downloadResource`, which stores through the IndexedDB mock.
 */
import { vi, describe, test, expect, beforeEach, afterEach } from "vitest";

const fetchFn = vi.fn();
const retryFn = vi.fn();
const getCachedUrls = vi.fn();
const getManifest = vi.fn();
const readCachedBytes = vi.fn();
const metricsEstimate = vi.fn();
const trackerInit = vi.fn();
const getSummary = vi.fn();
const recordSuccess = vi.fn();
const recordFailure = vi.fn();

vi.mock("../../../src/capabilities/offline/cache/retry-handler.js", () => ({
    RetryHandler: { init: vi.fn(), retry: retryFn },
}));
vi.mock("../../../src/capabilities/offline/cache/progress-tracker.js", () => ({
    ProgressTracker: {
        init: trackerInit,
        getSummary,
        recordSuccess,
        recordFailure,
    },
}));
vi.mock("../../../src/capabilities/offline/cache/fetch-manager.js", () => ({
    FetchManager: { fetch: fetchFn },
}));
vi.mock("../../../src/capabilities/offline/cache/storage.js", () => ({
    CacheStorage: { getCachedUrls, getManifest },
    readCachedBytes,
}));
vi.mock("../../../src/capabilities/offline/cache/metrics.js", () => ({
    CacheMetrics: { estimateProfileSize: metricsEstimate },
}));

let Downloader: typeof import("../../../src/capabilities/offline/cache/downloader.js").Downloader;

// Local view of the global this suite installs.
const g = globalThis as { GeoLeaf?: Record<string, unknown> };

beforeEach(async () => {
    g.GeoLeaf = {
        ...(g.GeoLeaf ?? {}),
        Log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    };
    ({ Downloader } = await import("../../../src/capabilities/offline/cache/downloader.js"));
    Downloader._config.enableProfileCache = true;
    Downloader._cachingProfiles.clear();
    // resetAllMocks (not clearAllMocks): also resets the IMPLEMENTATIONS,
    // otherwise a mockImplementation set in one test (e.g. a throwing
    // trackerInit) leaks into the next ones.
    vi.resetAllMocks();

    // Sane defaults: RetryHandler.retry runs the work; fetch succeeds.
    retryFn.mockImplementation(async (fn) => await fn());
    fetchFn.mockResolvedValue({ skipped: false, size: 100, data: { x: 1 }, metadata: {} });
    getCachedUrls.mockResolvedValue(new Set());
    getManifest.mockResolvedValue(null);
    readCachedBytes.mockResolvedValue(0);
    metricsEstimate.mockResolvedValue({ totalSize: 200 });
    getSummary.mockReturnValue({ successful: 2, failed: 0, successfulDownloads: ["a", "t1"] });
});

afterEach(() => vi.restoreAllMocks());

describe("cacheProfile — flux nominal", () => {
    test("télécharge autres + tuiles et agrège le résumé — sans annoncer la fin du geste", async () => {
        // 🛑 `geoleaf:cache:completed` left this module: the resources are half of the gesture,
        // and `CacheManager.cacheProfile` announces it once the entities and the manifest are in.
        const evt = vi.fn();
        document.addEventListener("geoleaf:cache:completed", evt, { once: true });

        const result = await Downloader.cacheProfile(
            "t",
            {},
            [
                { url: "a", type: "layer" },
                { url: "t1", type: "tile" },
            ],
            {}
        );

        expect(trackerInit).toHaveBeenCalledWith(expect.objectContaining({ total: 2 }));
        // fetch called for each resource (via RetryHandler.retry → _downloadResource)
        expect(fetchFn).toHaveBeenCalledTimes(2);
        expect(recordSuccess).toHaveBeenCalledTimes(2);
        expect(result.cached).toEqual(expect.arrayContaining(["a", "t1"]));
        expect(evt).not.toHaveBeenCalled();
        document.removeEventListener("geoleaf:cache:completed", evt);
        expect(Downloader._cachingProfiles.has("t")).toBe(false);
    });

    test("ressources déjà en cache exclues du téléchargement", async () => {
        getCachedUrls.mockResolvedValue(new Set(["a"]));
        await Downloader.cacheProfile("t", {}, [{ url: "a", type: "layer" }], {});
        // "a" is already cached → no fetch
        expect(fetchFn).not.toHaveBeenCalled();
    });

    test("ce que l'appareil tient déjà compte dans la taille, et une zone sans rien à télécharger est « à jour »", async () => {
        // The manifest carries no size: the bytes held come from the store's records. Summing
        // the manifest announced « 0.00 MB » on a first preparation over cached resources.
        getCachedUrls.mockResolvedValue(new Set(["a"]));
        getManifest.mockResolvedValue({ resources: [{ url: "a", cached: true }] });
        readCachedBytes.mockResolvedValue(4096);
        getSummary.mockReturnValue({ successful: 0, failed: 0, totalSize: 4096 });

        const result = await Downloader.cacheProfile("t", {}, [{ url: "a", type: "layer" }], {});

        expect(trackerInit).toHaveBeenCalledWith(
            expect.objectContaining({ alreadyCachedSize: 4096 })
        );
        expect(result).toMatchObject({ upToDate: true, downloadedThisRun: 0 });
    });

    test("une zone qui télécharge n'est pas « à jour », et dit ce que ce passage a apporté", async () => {
        readCachedBytes.mockResolvedValue(1000);
        getSummary.mockReturnValue({ successful: 1, failed: 0, totalSize: 1300 });

        const result = await Downloader.cacheProfile("t", {}, [{ url: "a", type: "layer" }], {});

        expect(result).toMatchObject({ upToDate: false, downloadedThisRun: 300, totalSize: 1300 });
    });
});

describe("cacheProfile — gardes et erreurs", () => {
    test("cache profil désactivé → erreur", async () => {
        Downloader._config.enableProfileCache = false;
        expect(await Downloader.cacheProfile("t", {}, [], {})).toEqual({
            error: "Profile cache disabled",
        });
    });

    test("déjà en cours → 'Already caching'", async () => {
        Downloader._cachingProfiles.add("t");
        expect(await Downloader.cacheProfile("t", {}, [], {})).toMatchObject({
            error: "Already caching",
        });
    });

    test("annulation (AbortError sur l'init du tracker) → { cancelled: true }", async () => {
        const abort = new Error("aborted");
        abort.name = "AbortError";
        trackerInit.mockImplementation(() => {
            throw abort;
        });
        expect(await Downloader.cacheProfile("t", {}, [{ url: "a", type: "layer" }], {})).toEqual({
            cancelled: true,
            profileId: "t",
        });
    });

    test("échec d'une ressource → recordFailure (le worker capture)", async () => {
        retryFn.mockImplementation(() => Promise.reject(new Error("404")));
        await Downloader.cacheProfile("t", {}, [{ url: "a", type: "layer" }], {});
        expect(recordFailure).toHaveBeenCalled();
        expect(recordSuccess).not.toHaveBeenCalled();
    });
});

describe("_downloadResource", () => {
    test("ressource optionnelle absente (skipped) → pas de stockage", async () => {
        fetchFn.mockResolvedValue({ skipped: true });
        await Downloader._downloadResource({ url: "opt", type: "config" }, "t");
        // nothing else to assert: the skipped path returns before cacheLayer, without throwing
        expect(fetchFn).toHaveBeenCalled();
    });

    // A JSON body that parses to `null` (or to a bare primitive) used to be stored as the
    // resource, then handed back as a "cached" file. It is now a named failure.
    test.each([null, 42, true])("corps %s → rejet nommé, rien de stocké", async (data) => {
        fetchFn.mockResolvedValue({ skipped: false, size: 4, data, metadata: {} });
        await expect(
            Downloader._downloadResource({ url: "u.json", type: "config" }, "t")
        ).rejects.toThrow(/Nothing storable in the response/);
    });
});

describe("état du téléchargement", () => {
    test("isDownloading reflète le set de profils en cours", async () => {
        expect(Downloader.isDownloading()).toBe(false);
        Downloader._cachingProfiles.add("t");
        expect(Downloader.isDownloading()).toBe(true);
    });

    test("cancelDownload abandonne le contrôleur courant", () => {
        Downloader._abortController = new AbortController();
        Downloader.cancelDownload();
        expect(Downloader._abortController.signal.aborted).toBe(true);
    });
});
