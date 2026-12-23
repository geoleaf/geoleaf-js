/**
 * Unit tests — `capabilities/offline/lifecycle.ts` OfflineLifecycle.init (gisement offline).
 *
 * `lifecycle-detector-teardown.test.ts` covers `_reset`; `init` remained the
 * hole (~41%). We exercise it by injecting the deps (pure DI, no global
 * access) and spying on the two real seams: `CapabilityRegistry.ensureLoaded`
 * (the engine's dynamic import) and `StorageContract._markReady`. Three
 * modes: engine (enabled+pwa+storage), badge only, nothing.
 */
import { vi, describe, test, expect, beforeEach, afterEach } from "vitest";

import { OfflineLifecycle } from "../../../src/capabilities/offline/lifecycle.js";
import { CapabilityRegistry } from "../../../src/kernel/api/index.js";
import { StorageContract } from "../../../src/kernel/shared/index.js";

const flush = () => new Promise((r) => setTimeout(r, 0));

type StorageInitOptions = { cache?: unknown; offline?: unknown };

const g = globalThis as { GeoLeaf?: Record<string, unknown> };

/** The `opts` given to the first `storage.init` call, throwing when it was never called. */
function firstInitArg(init: { mock: { calls: [StorageInitOptions][] } }): StorageInitOptions {
    const call = init.mock.calls[0];
    if (call === undefined) throw new TypeError("storage.init was never called");
    return call[0];
}

beforeEach(() => {
    g.GeoLeaf = {
        ...(g.GeoLeaf ?? {}),
        Log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    };
});

afterEach(() => {
    OfflineLifecycle._reset();
    vi.restoreAllMocks();
});

describe("OfflineLifecycle.init — mode moteur", () => {
    test("enabled + pwa + storage → charge le moteur, init, marque prêt", async () => {
        const ensure = vi.spyOn(CapabilityRegistry, "ensureLoaded").mockResolvedValue(undefined);
        const markReady = vi.spyOn(StorageContract, "_markReady");
        const storage = {
            init: vi.fn<(opts: StorageInitOptions) => Promise<void>>(() => Promise.resolve()),
        };

        OfflineLifecycle.init(
            { storage },
            { enabled: true, pwaEnabled: true, cache: { maxCacheBytes: 5 } }
        );
        await flush();

        expect(ensure).toHaveBeenCalledWith("offline");
        expect(storage.init).toHaveBeenCalledTimes(1);
        // the cache config merges the defaults + the override
        const initArg = firstInitArg(storage.init);
        expect(initArg.cache).toMatchObject({ enableProfileCache: true, maxCacheBytes: 5 });
        expect(markReady).toHaveBeenCalled();
    });

    // ── R7: the offline badge was UNREACHABLE in engine mode ────────────────────────
    test("🛑 mode moteur : `showBadge` est TRANSMIS au détecteur, pas noyé dans un objet vide", async () => {
        vi.spyOn(CapabilityRegistry, "ensureLoaded").mockResolvedValue(undefined);
        const storage = {
            init: vi.fn<(opts: StorageInitOptions) => Promise<void>>(() => Promise.resolve()),
        };

        OfflineLifecycle.init(
            { storage },
            { enabled: true, pwaEnabled: true, offlineDetectorEnabled: true }
        );
        await flush();

        // The engine branch passed `offline: {}`: the facade spreads what it gets onto the
        // detector's defaults, where `showBadge` is `false`. The badge could therefore only
        // ever appear in the one mode where offline does not exist.
        expect(firstInitArg(storage.init).offline).toMatchObject({ showBadge: true });
    });

    test("détecteur désactivé → le badge reste éteint, sans que rien d'autre change", async () => {
        vi.spyOn(CapabilityRegistry, "ensureLoaded").mockResolvedValue(undefined);
        const storage = {
            init: vi.fn<(opts: StorageInitOptions) => Promise<void>>(() => Promise.resolve()),
        };

        OfflineLifecycle.init(
            { storage },
            { enabled: true, pwaEnabled: true, offlineDetectorEnabled: false }
        );
        await flush();

        expect(firstInitArg(storage.init).offline).toMatchObject({ showBadge: false });
    });

    test("`badgePosition` du profil arrive jusqu'au détecteur", async () => {
        vi.spyOn(CapabilityRegistry, "ensureLoaded").mockResolvedValue(undefined);
        const storage = {
            init: vi.fn<(opts: StorageInitOptions) => Promise<void>>(() => Promise.resolve()),
        };

        OfflineLifecycle.init(
            { storage },
            {
                enabled: true,
                pwaEnabled: true,
                offlineDetectorEnabled: true,
                badgePosition: "bottomright",
            }
        );
        await flush();

        expect(firstInitArg(storage.init).offline).toMatchObject({
            badgePosition: "bottomright",
        });
    });

    // ── R7: the lifecycle ARMS the drain, and at a precise instant ──────────────────
    test("🛑 arme le drain APRÈS `_markReady`, jamais avant", async () => {
        vi.spyOn(CapabilityRegistry, "ensureLoaded").mockResolvedValue(undefined);
        const order: string[] = [];
        vi.spyOn(StorageContract, "_markReady").mockImplementation(() => order.push("markReady"));
        const storage = {
            init: vi.fn<(opts: StorageInitOptions) => Promise<void>>(() => Promise.resolve()),
            _armOutboxDrain: vi.fn(() => order.push("arm")),
        };

        OfflineLifecycle.init({ storage }, { enabled: true, pwaEnabled: true });
        await flush();

        // ⚠️ The ORDER is the subject, not merely the call. Arming is itself the "storage
        // initialised" trigger — the function ends on a first pass. Firing it before the
        // contract declares the engine drivable would drain a database the rest of the
        // application does not yet know is open.
        expect(order).toEqual(["markReady", "arm"]);
    });

    test("la période de tic du profil est transmise telle quelle", async () => {
        vi.spyOn(CapabilityRegistry, "ensureLoaded").mockResolvedValue(undefined);
        const storage = {
            init: vi.fn<(opts: StorageInitOptions) => Promise<void>>(() => Promise.resolve()),
            _armOutboxDrain: vi.fn(),
        };

        OfflineLifecycle.init(
            { storage },
            { enabled: true, pwaEnabled: true, drain: { pollIntervalMs: 0 } }
        );
        await flush();

        expect(storage._armOutboxDrain).toHaveBeenCalledWith({ pollIntervalMs: 0 });
    });

    test("🛑 `_reset` DÉSARME — sinon un minuteur survit à la capacité", async () => {
        vi.spyOn(CapabilityRegistry, "ensureLoaded").mockResolvedValue(undefined);
        const storage = {
            init: vi.fn<(opts: StorageInitOptions) => Promise<void>>(() => Promise.resolve()),
            _armOutboxDrain: vi.fn(),
            _disarmOutboxDrain: vi.fn(),
        };
        OfflineLifecycle.init({ storage }, { enabled: true, pwaEnabled: true });
        await flush();

        OfflineLifecycle._reset();

        expect(storage._disarmOutboxDrain).toHaveBeenCalledTimes(1);
    });

    test("moteur non chargé (pwa absent) → le drain n'est JAMAIS armé", async () => {
        vi.spyOn(CapabilityRegistry, "ensureLoaded").mockResolvedValue(undefined);
        const storage = { init: vi.fn(), _armOutboxDrain: vi.fn() };

        OfflineLifecycle.init({ storage }, { enabled: true, pwaEnabled: false });
        await flush();

        expect(storage._armOutboxDrain).not.toHaveBeenCalled();
    });

    test("enabled sans pwa → PAS de mode moteur (dépendance gardée)", async () => {
        const ensure = vi.spyOn(CapabilityRegistry, "ensureLoaded").mockResolvedValue(undefined);
        OfflineLifecycle.init({ storage: { init: vi.fn() } }, { enabled: true, pwaEnabled: false });
        await flush();
        expect(ensure).not.toHaveBeenCalled();
    });

    test("chargement du moteur en échec → journalisé, ne jette pas", async () => {
        vi.spyOn(CapabilityRegistry, "ensureLoaded").mockRejectedValue(new Error("chunk KO"));
        const storage = { init: vi.fn() };
        OfflineLifecycle.init({ storage }, { enabled: true, pwaEnabled: true });
        await flush();
        expect(storage.init).not.toHaveBeenCalled();
        expect((g.GeoLeaf as { Log: { warn: unknown } }).Log.warn).toHaveBeenCalled();
    });

    test("storage.init en échec → journalisé, pas de markReady", async () => {
        vi.spyOn(CapabilityRegistry, "ensureLoaded").mockResolvedValue(undefined);
        const markReady = vi.spyOn(StorageContract, "_markReady");
        const storage = { init: vi.fn(() => Promise.reject(new Error("IDB KO"))) };
        OfflineLifecycle.init({ storage }, { enabled: true, pwaEnabled: true });
        await flush();
        await flush();
        expect(markReady).not.toHaveBeenCalled();
        expect((g.GeoLeaf as { Log: { warn: unknown } }).Log.warn).toHaveBeenCalled();
    });
});

describe("OfflineLifecycle.init — mode badge seul", () => {
    test("offline désactivé mais détecteur activé → init le badge", () => {
        const detector = { init: vi.fn(), destroy: vi.fn() };
        OfflineLifecycle.init({ offlineDetector: detector }, { offlineDetectorEnabled: true });
        expect(detector.init).toHaveBeenCalledWith(
            expect.objectContaining({ showBadge: true, badgePosition: "topleft" })
        );
    });

    test("🛑 `badgePosition` du profil arrive au détecteur dans CE mode aussi", () => {
        // The position was honoured with the offline engine on, and written `"topleft"` here:
        // an application showing the badge alone could not place it.
        const detector = { init: vi.fn(), destroy: vi.fn() };
        OfflineLifecycle.init(
            { offlineDetector: detector },
            { offlineDetectorEnabled: true, badgePosition: "bottomright" }
        );
        expect(detector.init).toHaveBeenCalledWith(
            expect.objectContaining({ showBadge: true, badgePosition: "bottomright" })
        );
    });

    test("tout désactivé → aucun effet", () => {
        const detector = { init: vi.fn() };
        OfflineLifecycle.init({ offlineDetector: detector }, {});
        expect(detector.init).not.toHaveBeenCalled();
    });
});

describe("OfflineLifecycle._reset", () => {
    test("détruit le détecteur mémorisé et ré-arme la promesse de disponibilité", () => {
        const detector = { init: vi.fn(), destroy: vi.fn() };
        const resetReady = vi.spyOn(StorageContract, "_resetReady");
        OfflineLifecycle.init({ offlineDetector: detector }, { offlineDetectorEnabled: true });

        OfflineLifecycle._reset();

        expect(detector.destroy).toHaveBeenCalled();
        expect(resetReady).toHaveBeenCalled();
    });
});
