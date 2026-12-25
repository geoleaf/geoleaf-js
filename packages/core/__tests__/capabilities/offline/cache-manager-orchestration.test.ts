/**
 * Unit tests — `capabilities/offline/cache/cache-manager.ts`, the orchestration flow (offline).
 *
 * The existing tests cover the SURFACE (init, gate, getCacheStatus, quota).
 * The hole: the `cacheProfile` flow (enumeration → download → manifest →
 * eviction), `estimateProfileSize` and `_fallbackEstimation`. The delegates
 * are mocked (CacheStorage, ResourceEnumerator, Downloader, CacheMetrics,
 * evictToQuota) — pure orchestrator, no real IndexedDB required.
 */
import { vi, describe, test, expect, beforeEach, afterEach } from "vitest";

const enumerateAll = vi.fn();
const downloaderCacheProfile = vi.fn();
const loadProfileConfig = vi.fn();
const saveManifest = vi.fn();
const evictToQuota = vi.fn();
const metricsEstimate = vi.fn();

vi.mock("../../../src/capabilities/offline/cache/resource-enumerator.js", () => ({
    ResourceEnumerator: { enumerateAll },
}));
vi.mock("../../../src/capabilities/offline/cache/downloader.js", () => ({
    Downloader: {
        init: vi.fn(),
        cacheProfile: downloaderCacheProfile,
        cancelDownload: vi.fn(),
        isDownloading: vi.fn(() => false),
    },
}));
vi.mock("../../../src/capabilities/offline/cache/storage.js", () => ({
    CacheStorage: { loadProfileConfig, saveManifest, getManifest: vi.fn() },
}));
vi.mock("../../../src/capabilities/offline/cache/metrics.js", () => ({
    CacheMetrics: { estimateProfileSize: metricsEstimate },
}));
vi.mock("../../../src/capabilities/offline/db/eviction.js", () => ({ evictToQuota }));

// ⚠️ `pull/layer-pull.js` and NOT `cache/pull-declared-layers.js`: the module under test
// here is the WIRING, and mocking the wrapper would leave its selection predicate — the
// half that decides which layers are pulled — exercised by nothing.
const pullLayer = vi.fn();
vi.mock("../../../src/capabilities/offline/pull/layer-pull.js", () => ({ pullLayer }));

let CacheManager: typeof import("../../../src/capabilities/offline/cache/cache-manager.js").CacheManager;

// Local view of the global this suite installs.
const g = globalThis as { GeoLeaf?: Record<string, unknown> };

function present<T>(v: T | null | undefined): T {
    if (v === null || v === undefined) throw new Error("expected a value");
    return v;
}

beforeEach(async () => {
    g.GeoLeaf = {
        ...(g.GeoLeaf ?? {}),
        Log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    };
    ({ CacheManager } = await import("../../../src/capabilities/offline/cache/cache-manager.js"));
    // The IndexedDB mock (setup.js redirect) provides a non-stub `_db` by
    // default, so `_enforceCacheQuota` enters its eviction branch with no extra setup.
    CacheManager._config = {
        enableProfileCache: true,
        maxCacheBytes: 250 * 1024 * 1024,
    };
    CacheManager._cachingProfiles.clear();
    vi.clearAllMocks();
});

afterEach(() => vi.restoreAllMocks());

// ── the quota pre-check MOVED HERE ──────────────────────────────────────────────────────
//
// 🛑 THESE TESTS COME FROM `__tests__/storage/storage-facade.test.ts`, AND
// THEY ARE NO LONGER THERE. There they exercised
// `Storage.downloadProfileForOffline()` — a DEAD function (zero callers in
// the whole repo) which yet carried the download's ONLY quota pre-check,
// while `cacheProfile()`, the live path, had none. Deleting the shell without
// moving the guard first would have removed a protection believing it removed
// dead code.
//
// The behaviour MOVES, so its tests move with it. Discarding them would have
// left the new guard untested, and leaving them there would have made an
// orphan test.
describe("cacheProfile — le pré-contrôle de quota (déplacé de la façade, 3.13)", () => {
    beforeEach(() => {
        loadProfileConfig.mockResolvedValue({ id: "t" });
        enumerateAll.mockResolvedValue([{ url: "a", type: "config" }]);
        downloaderCacheProfile.mockResolvedValue({ ok: true });
        saveManifest.mockResolvedValue(undefined);
        evictToQuota.mockResolvedValue({ evicted: 0 });
    });

    test("refuse quand l'estimation dépasse le disponible, en CHIFFRANT le manque", async () => {
        vi.spyOn(CacheManager, "estimateProfileSize").mockResolvedValue({
            totalSize: 5 * 1024 * 1024,
            totalSizeFormatted: "5 MB",
        });
        vi.spyOn(CacheManager, "getStorageQuota").mockResolvedValue({
            usage: 0,
            quota: 2 * 1024 * 1024,
            percentage: 0,
            available: 1 * 1024 * 1024,
        });

        await expect(CacheManager.cacheProfile("t")).rejects.toThrow(/Not enough storage/);
        // The guard must bite BEFORE the download: refusing after the fact protects nothing.
        expect(downloaderCacheProfile).not.toHaveBeenCalled();
    });

    test("laisse passer quand le quota suffit", async () => {
        vi.spyOn(CacheManager, "estimateProfileSize").mockResolvedValue({
            totalSize: 1 * 1024 * 1024,
            totalSizeFormatted: "1 MB",
        });
        vi.spyOn(CacheManager, "getStorageQuota").mockResolvedValue({
            usage: 0,
            quota: 10 * 1024 * 1024,
            percentage: 0,
            available: 9 * 1024 * 1024,
        });

        // `preparation` rides along since 25/09/2026: what the enumeration left out, kept in the
        // manifest for the pre-departure check.
        await expect(CacheManager.cacheProfile("t")).resolves.toEqual({
            ok: true,
            preparation: { zone: null, skippedZooms: [], capped: false, refusedOrigins: [] },
        });
        expect(downloaderCacheProfile).toHaveBeenCalledTimes(1);
    });

    test("un navigateur MUET sur le quota ne fait pas refuser", async () => {
        // `navigator.storage.estimate` absent → `getStorageQuota` returns
        // `available: undefined`. Refusing on that would treat "I don't know"
        // as "it's full", and break the download on any browser not exposing the API.
        vi.spyOn(CacheManager, "estimateProfileSize").mockResolvedValue({
            totalSize: 500 * 1024 * 1024,
            totalSizeFormatted: "500 MB",
        });
        vi.spyOn(CacheManager, "getStorageQuota").mockResolvedValue({
            usage: 0,
            quota: 0,
            percentage: 0,
        });

        // `preparation` rides along since 25/09/2026: what the enumeration left out, kept in the
        // manifest for the pre-departure check.
        await expect(CacheManager.cacheProfile("t")).resolves.toEqual({
            ok: true,
            preparation: { zone: null, skippedZooms: [], capped: false, refusedOrigins: [] },
        });
    });

    test("le refus libère le verrou de profil — un second essai n'est pas « Already caching »", async () => {
        vi.spyOn(CacheManager, "estimateProfileSize").mockResolvedValue({
            totalSize: 5 * 1024 * 1024,
            totalSizeFormatted: "5 MB",
        });
        vi.spyOn(CacheManager, "getStorageQuota").mockResolvedValue({
            usage: 0,
            quota: 2 * 1024 * 1024,
            percentage: 0,
            available: 1 * 1024 * 1024,
        });

        await expect(CacheManager.cacheProfile("t")).rejects.toThrow(/Not enough storage/);
        const second = await CacheManager.cacheProfile("t").catch((e) => e);

        expect(String(second.message)).toMatch(/Not enough storage/);
    });
});

describe("cancelDownload — l'annulation se DIT (C2, clôture S3c)", () => {
    // 🛑 IT WAS NOT A DEAD LISTENER, IT WAS A MISSING EMITTER. Measured at a
    // sprint closure: `geoleaf:cache:cancelled` had 2 listeners and 0
    // emitters. An earlier preflight had noted the same figure and concluded
    // "the interface listens for nothing" — true on the measure, wrong on the
    // move: `offline-ui`'s listener resets the bar and re-enables the button.
    // Without an emitter, cancelling left the panel stuck on "Stopping…".
    test("émet `geoleaf:cache:cancelled` en plus d'abandonner le téléchargement", () => {
        const seen: string[] = [];
        const onCancel = (e: Event) => seen.push(e.type);
        document.addEventListener("geoleaf:cache:cancelled", onCancel);

        CacheManager.cancelDownload();

        document.removeEventListener("geoleaf:cache:cancelled", onCancel);
        expect(seen).toEqual(["geoleaf:cache:cancelled"]);
    });
});

describe("cacheProfile — flux nominal", () => {
    test("énumère, télécharge, sauve le manifeste, applique le quota", async () => {
        loadProfileConfig.mockResolvedValue({ id: "t" });
        enumerateAll.mockResolvedValue([{ url: "a" }, { url: "b" }]);
        downloaderCacheProfile.mockResolvedValue({
            cached: ["a", "b"],
            totalSize: 100,
            duration: 5,
        });
        evictToQuota.mockResolvedValue({ evicted: 0, freedBytes: 0 });

        const result = await CacheManager.cacheProfile("t", { selection: null });

        expect(enumerateAll).toHaveBeenCalled();
        expect(downloaderCacheProfile).toHaveBeenCalled();
        expect(saveManifest).toHaveBeenCalledWith("t", expect.objectContaining({ totalSize: 100 }));
        expect(result.cached).toEqual(["a", "b"]);
        // the profile is removed from the in-progress set (finally)
        expect(CacheManager._cachingProfiles.has("t")).toBe(false);
    });

    test("éviction avec records → émet geoleaf:cache:evicted", async () => {
        loadProfileConfig.mockResolvedValue({ id: "t" });
        enumerateAll.mockResolvedValue([]);
        downloaderCacheProfile.mockResolvedValue({ cached: [], totalSize: 0 });
        evictToQuota.mockResolvedValue({ evicted: 3, freedBytes: 999 });
        const evt = vi.fn();
        document.addEventListener("geoleaf:cache:evicted", evt, { once: true });

        await CacheManager.cacheProfile("t");
        expect(evt).toHaveBeenCalled();
    });
});

describe("cacheProfile — erreurs et gardes", () => {
    test("cache profil désactivé → sort avec une erreur", async () => {
        CacheManager._config.enableProfileCache = false;
        expect(await CacheManager.cacheProfile("t")).toEqual({ error: "Profile cache disabled" });
    });

    test("déjà en cours → erreur 'Already caching'", async () => {
        CacheManager._cachingProfiles.add("t");
        expect(await CacheManager.cacheProfile("t")).toMatchObject({ error: "Already caching" });
    });

    test("config de profil introuvable → jette", async () => {
        loadProfileConfig.mockResolvedValue(null);
        await expect(CacheManager.cacheProfile("t")).rejects.toThrow(/not found/);
    });

    test("erreur de quota du downloader → erreur enrichie isQuotaError", async () => {
        loadProfileConfig.mockResolvedValue({ id: "t" });
        enumerateAll.mockResolvedValue([]);
        const qErr = new Error("QuotaExceededError: disk full");
        downloaderCacheProfile.mockRejectedValue(qErr);

        await expect(CacheManager.cacheProfile("t")).rejects.toMatchObject({
            isQuotaError: true,
            message: "Storage quota exceeded",
        });
    });

    test("un rejet qui n'est pas une Error reste une erreur enrichie, pas un TypeError", async () => {
        loadProfileConfig.mockResolvedValue({ id: "t" });
        enumerateAll.mockResolvedValue([]);
        // What an IndexedDB request or a third-party promise may reject with: no `message`.
        downloaderCacheProfile.mockRejectedValue(undefined);

        const failure: unknown = await CacheManager.cacheProfile("t").catch((e: unknown) => e);

        expect(failure).not.toBeInstanceOf(TypeError);
        expect(failure).toMatchObject({ isQuotaError: false, message: "undefined" });
    });

    test("un texte rejeté qui nomme le quota est reconnu comme une erreur de quota", async () => {
        loadProfileConfig.mockResolvedValue({ id: "t" });
        enumerateAll.mockResolvedValue([]);
        downloaderCacheProfile.mockRejectedValue("quota reached");

        await expect(CacheManager.cacheProfile("t")).rejects.toMatchObject({
            isQuotaError: true,
            message: "Storage quota exceeded",
        });
    });
});

describe("estimateProfileSize", () => {
    test("délègue à CacheMetrics quand disponible", async () => {
        loadProfileConfig.mockResolvedValue({ id: "t" });
        enumerateAll.mockResolvedValue([{ url: "a" }]);
        metricsEstimate.mockResolvedValue({ totalSize: 512, totalSizeFormatted: "512 Bytes" });

        const est = await CacheManager.estimateProfileSize("t");
        expect(est.totalSize).toBe(512);
    });

    test("profil introuvable → taille 0", async () => {
        loadProfileConfig.mockResolvedValue(null);
        expect(await CacheManager.estimateProfileSize("t")).toMatchObject({ totalSize: 0 });
    });
});

describe("_fallbackEstimation", () => {
    test("somme les tailles par type de ressource", () => {
        const est = CacheManager._fallbackEstimation([
            { type: "config" },
            { type: "icon" },
            { type: "layer" },
            { type: "tile" },
            { type: "autre" },
        ]);
        // 100K + 500K + 500K + 15K + 10K
        expect(est.totalSize).toBe((100 + 500 + 500 + 15 + 10) * 1024);
        expect(est.resourceCounts.total).toBe(5);
    });
});

// ── The button finally pulls the ENTITIES ────────────────────────────────
//
// 🛑 WHAT THIS DESCRIBE HOLDS IS A CONNECTION, not a behaviour. `pullLayer` was complete,
// tested against a real IndexedDB, and called by NOTHING in the application: the download
// filled the `layers` store and left `features` empty, so a profile declaring
// `offline.source` shipped a progress bar to 100 % and no entities. Every assertion above
// stayed green throughout. Only a test of the wiring can see it.
describe("cacheProfile — le rapatriement des entités déclarées (R9)", () => {
    const layers = [
        { id: "sites_rosario", offline: { enabled: true, source: { url: "https://b.test/ogc" } } },
        { id: "villes_principales", offline: { enabled: true } },
        { id: "fond_statique" },
    ];

    beforeEach(() => {
        loadProfileConfig.mockResolvedValue({ id: "tourism" });
        enumerateAll.mockResolvedValue([{ url: "a", type: "config" }]);
        downloaderCacheProfile.mockResolvedValue({ ok: true });
        saveManifest.mockResolvedValue(undefined);
        evictToQuota.mockResolvedValue({ evicted: 0 });
        vi.spyOn(CacheManager, "estimateProfileSize").mockResolvedValue({
            totalSize: 1,
            totalSizeFormatted: "1 B",
        });
        vi.spyOn(CacheManager, "getStorageQuota").mockResolvedValue({
            usage: 0,
            quota: 10,
            percentage: 0,
            available: 9,
        });
        g.GeoLeaf = {
            ...(g.GeoLeaf ?? {}),
            Config: {
                getActiveProfile: () => ({ layers }),
                get: (key: string, dflt: unknown) =>
                    key === "data.activeProfile" ? "tourism" : dflt,
            },
        };
        pullLayer.mockResolvedValue({
            layerId: "sites_rosario",
            fetched: 12,
            written: 12,
            preserved: 0,
            skipped: 0,
            capped: false,
            aborted: false,
            refused: null,
        });
    });

    test("rapatrie la couche qui déclare une SOURCE, et elle seule", async () => {
        const result = await CacheManager.cacheProfile("tourism");

        // ⚠️ `offline.source` and not `offline.enabled`: `villes_principales` declares the
        // second without the first, and pulling it would only ever produce a
        // `refused: "noSource"` on a profile that is not misconfigured.
        expect(pullLayer).toHaveBeenCalledTimes(1);
        // The gesture's signal goes with every pull — see « Arrêter » below.
        expect(pullLayer).toHaveBeenCalledWith("sites_rosario", {
            signal: expect.any(AbortSignal),
        });
        expect(result.pulledLayers).toEqual([
            {
                layerId: "sites_rosario",
                written: 12,
                capped: false,
                aborted: false,
                refused: null,
            },
        ]);
    });

    test("APRÈS les ressources — un rapatriement sans sa configuration ne rend rien", async () => {
        const order: string[] = [];
        downloaderCacheProfile.mockImplementation(async () => {
            order.push("resources");
            return { ok: true };
        });
        pullLayer.mockImplementation(async () => {
            order.push("pull");
            return { written: 0, capped: false, aborted: false, refused: null };
        });
        saveManifest.mockImplementation(async () => {
            order.push("manifest");
        });

        await CacheManager.cacheProfile("tourism");

        expect(order).toEqual(["resources", "pull", "manifest"]);
    });

    test("la sélection de l'utilisateur est une LISTE BLANCHE, comme pour les ressources", async () => {
        await CacheManager.cacheProfile("tourism", {
            selection: { layers: ["villes_principales"] },
        });
        expect(pullLayer).not.toHaveBeenCalled();

        await CacheManager.cacheProfile("tourism", { selection: { layers: ["sites_rosario"] } });
        expect(pullLayer).toHaveBeenCalledTimes(1);
    });

    test("la zone tracée dans la fenêtre BORNE le rapatriement : sa `bbox` part à chaque couche", async () => {
        // The zone the user drew is persisted in the selection and reaches `cacheProfile`
        // whole — it bounded the vector tiles, and the entities still left as the whole
        // collection. `[west, south, east, north]` is the order `pullLayer` and OGC read.
        await CacheManager.cacheProfile("tourism", {
            selection: {
                layers: ["sites_rosario"],
                vectorZone: {
                    bounds: { north: -32.8, south: -33.1, east: -60.5, west: -60.8 },
                    cacheMinZoom: 10,
                    cacheMaxZoom: 14,
                    source: "view",
                },
            },
        });
        expect(pullLayer).toHaveBeenCalledWith("sites_rosario", {
            signal: expect.any(AbortSignal),
            bbox: [-60.8, -33.1, -60.5, -32.8],
        });
    });

    test("une zone malformée ne s'invente pas : le rapatriement part sans `bbox`", async () => {
        await CacheManager.cacheProfile("tourism", {
            selection: { layers: ["sites_rosario"], vectorZone: { bounds: { north: "x" } } },
        });
        expect(pullLayer).toHaveBeenCalledWith("sites_rosario", {
            signal: expect.any(AbortSignal),
        });
    });

    test("une source injoignable NE FAIT PAS échouer le téléchargement", async () => {
        // 🛑 Losing tens of megabytes of tiles because one OGC endpoint answered 503 is a
        // worse outcome than the partial state it would be protecting from. The refusal
        // is reported, never raised.
        pullLayer.mockResolvedValue({
            written: 0,
            capped: false,
            aborted: false,
            refused: "sourceUnreachable",
        });

        const result = await CacheManager.cacheProfile("tourism");

        expect(result.error).toBeUndefined();
        expect(present(present(result.pulledLayers)[0]).refused).toBe("sourceUnreachable");
        expect(saveManifest).toHaveBeenCalledTimes(1);
    });

    test("un profil qui n'est PAS le profil actif ne rapatrie rien", async () => {
        // `pullLayer` resolves its layers through the ACTIVE profile, while `cacheProfile`
        // takes an id. Pulling here would write the active profile's entities under
        // another profile's name — right-looking marker, wrong store.
        const result = await CacheManager.cacheProfile("autre_profil");

        expect(pullLayer).not.toHaveBeenCalled();
        expect(result.pulledLayers).toBeUndefined();
    });

    test("un profil sans aucune source ne pose PAS de compte vide", async () => {
        (present(g.GeoLeaf).Config as { getActiveProfile: () => unknown }).getActiveProfile =
            () => ({ layers: [{ id: "fond_statique" }] });

        const result = await CacheManager.cacheProfile("tourism");

        // Absent, not `[]`: "this profile pulls no entities" and "the pull ran and wrote
        // nothing" are opposite situations, and one field must not say both.
        expect("pulledLayers" in result).toBe(false);
    });

    describe("« Arrêter » arrête aussi le rapatriement", () => {
        // 🛑 `cancelDownload()` reached the resource downloader only. Its controller is
        // already gone when the entities phase starts, and the pull was handed no signal at
        // all: the panel said "stopped" while the pull ran to its end — and a complete pull
        // REMOVES what it did not return, the new zone replacing the old one.
        //
        // Targets (`🛑`) were seen red before the fix; plain titles are guards, green before
        // it, whose bite was seen by mutating the fix.

        /** A pull held until the test releases it, reporting what its signal said then. */
        function heldPull() {
            let entered: (value: void) => void;
            // Assigned synchronously by the Promise executor below.
            let release: ((value: void) => void) | undefined;
            const inside = new Promise<void>((resolve) => (entered = resolve));
            const gate = new Promise<void>((resolve) => (release = resolve));
            const signals: (AbortSignal | undefined)[] = [];
            pullLayer.mockImplementation(
                async (layerId: string, options: { signal?: AbortSignal }) => {
                    signals.push(options.signal);
                    entered();
                    await gate;
                    return {
                        layerId,
                        written: 0,
                        capped: false,
                        aborted: options.signal?.aborted === true,
                        refused: null,
                    };
                }
            );
            return { inside, release: release as (value: void) => void, signals };
        }

        /** The downloader as it ends on a cancel: its workers leave their loop, it returns. */
        function stoppedDuringResources() {
            downloaderCacheProfile.mockImplementationOnce(async () => {
                CacheManager.cancelDownload();
                return { ok: true };
            });
        }

        test("🛑 pendant la phase des entités, le rapatriement en cours reçoit l'abandon", async () => {
            const pull = heldPull();
            const run = CacheManager.cacheProfile("tourism");
            await pull.inside;

            CacheManager.cancelDownload();
            pull.release();
            const result = await run;

            expect(pull.signals[0]?.aborted).toBe(true);
            expect(result.pulledLayers?.[0]?.aborted).toBe(true);
        });

        test("🛑 pendant la phase des ressources, le rapatriement n'est pas tenté", async () => {
            stoppedDuringResources();

            await CacheManager.cacheProfile("tourism");

            expect(pullLayer).not.toHaveBeenCalled();
        });

        test("🛑 pendant la préparation, rien n'est téléchargé — et le manifeste reste celui d'avant", async () => {
            // The downloader creates its controller when it starts: a stop pressed while the
            // resources are still being enumerated reached nothing, and every one of them left.
            enumerateAll.mockImplementationOnce(async () => {
                CacheManager.cancelDownload();
                return [{ url: "a", type: "config" }];
            });

            const result = await CacheManager.cacheProfile("tourism");

            expect(downloaderCacheProfile).not.toHaveBeenCalled();
            expect(pullLayer).not.toHaveBeenCalled();
            // Nothing was downloaded: a manifest written now would list nothing, over the one
            // an earlier download left.
            expect(saveManifest).not.toHaveBeenCalled();
            expect(result.cancelled).toBe(true);
        });

        test("🛑 pendant la phase des ressources, le manifeste reste celui d'avant", async () => {
            // The downloader ends a stopped run with `{ cancelled }` and no list: recorded,
            // it would have emptied the manifest of everything an earlier download cached.
            stoppedDuringResources();

            await CacheManager.cacheProfile("tourism");

            expect(saveManifest).not.toHaveBeenCalled();
        });

        test("🛑 pendant la phase des entités, le manifeste reste celui d'avant", async () => {
            // The pull keeps what it wrote and removes nothing when stopped — but the manifest
            // was written anyway, recording a zone the person had just stopped preparing.
            const pull = heldPull();
            const run = CacheManager.cacheProfile("tourism");
            await pull.inside;

            CacheManager.cancelDownload();
            pull.release();
            const result = await run;

            expect(saveManifest).not.toHaveBeenCalled();
            expect(result.cancelled).toBe(true);
        });

        test("🛑 `geoleaf:cache:completed` part à la FIN du geste, entités et manifeste compris", async () => {
            // The downloader emitted it when the RESOURCES were in: a stop pressed during the
            // entities then produced `completed` followed by `cancelled`, and a reader of
            // `completed` read a zone that was not ready.
            const order: string[] = [];
            const onCompleted = () => order.push("completed");
            document.addEventListener("geoleaf:cache:completed", onCompleted);
            saveManifest.mockImplementation(async () => order.push("manifest"));
            pullLayer.mockImplementation(async (layerId) => {
                order.push("pull");
                return { layerId, written: 0, capped: false, aborted: false, refused: null };
            });
            try {
                await CacheManager.cacheProfile("tourism");
            } finally {
                document.removeEventListener("geoleaf:cache:completed", onCompleted);
            }

            expect(order).toEqual(["pull", "manifest", "completed"]);
        });

        test("un geste arrêté pendant les entités n'émet pas `geoleaf:cache:completed`", async () => {
            const completed = vi.fn();
            document.addEventListener("geoleaf:cache:completed", completed);
            const pull = heldPull();
            const run = CacheManager.cacheProfile("tourism");
            await pull.inside;
            CacheManager.cancelDownload();
            pull.release();
            try {
                await run;
            } finally {
                document.removeEventListener("geoleaf:cache:completed", completed);
            }
            expect(completed).not.toHaveBeenCalled();
        });

        test("🛑 le résultat dit que le geste a été arrêté", async () => {
            stoppedDuringResources();

            const result = await CacheManager.cacheProfile("tourism");

            expect(result.cancelled).toBe(true);
        });

        test("un téléchargement que personne n'arrête ne se dit pas arrêté", async () => {
            const result = await CacheManager.cacheProfile("tourism");

            expect(pullLayer).toHaveBeenCalledTimes(1);
            expect("cancelled" in result).toBe(false);
        });

        test("un arrêt ne survit pas à son geste : le téléchargement suivant rapatrie", async () => {
            stoppedDuringResources();
            await CacheManager.cacheProfile("tourism");
            // Pressed once more, with nothing running.
            CacheManager.cancelDownload();
            pullLayer.mockClear();

            const next = await CacheManager.cacheProfile("tourism");

            expect(pullLayer).toHaveBeenCalledTimes(1);
            expect("cancelled" in next).toBe(false);
        });
    });
});
