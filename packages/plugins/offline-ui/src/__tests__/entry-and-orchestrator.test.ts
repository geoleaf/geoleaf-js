/**
 * Unit tests — `entry.ts` and `ui/cache-button.ts`, real coverage.
 *
 * Two SIDE-EFFECT modules, no exports: `entry.ts` registers i18n + the plugin +
 * the toolbar on `globalThis.GeoLeaf` at load; `cache-button.ts` publishes the
 * orchestrator on `GeoLeaf.UI.CacheButton`. We load them dynamically
 * (`vi.resetModules()` first) after preparing the global namespace, which makes
 * the registration observable.
 */
import { vi, describe, test, expect, beforeEach } from "vitest";
import type { ButtonControl } from "../ui/cache-button/button-control.js";
import type { CachePane } from "../ui/cache-button/cache-pane.js";

// The plugin's global, viewed loosely: the tests plant doubles, not the core's facades.
const G = globalThis as { GeoLeaf?: { [K in keyof GeoLeafGlobal]?: unknown } };

/** What the orchestrator mounts on `GeoLeaf.UI.CacheButton`. */
interface CacheButtonView {
    init(map: unknown, cfg: Record<string, unknown>): unknown;
    openModal(): unknown;
    closeModal(): unknown;
    Modules: {
        ButtonControl: typeof ButtonControl;
        CachePane: typeof CachePane;
        ExportLogic: unknown;
    };
}

beforeEach(() => {
    G.GeoLeaf = G.GeoLeaf || {};
});

describe("entry.ts", () => {
    test("enregistre les dictionnaires i18n, le plugin et la toolbar", async () => {
        vi.resetModules();
        const registerLang = vi.fn();
        const register = vi.fn<(id: string, opts: { healthCheck: () => boolean }) => void>();
        const registryRegister = vi.fn();
        G.GeoLeaf = {
            I18n: { registerLang, getLabel: (k: string) => k },
            plugins: { register },
            registry: { register: registryRegister },
            UI: {},
        };

        await import("../entry.js");

        expect(registerLang).toHaveBeenCalledWith(
            "offline-ui",
            expect.any(Object),
            expect.any(Object)
        );
        expect(register).toHaveBeenCalledWith(
            "offline-ui",
            // `optional` cites `editor`, not `addpoi`: the `Sync` seam's `"poi"`
            // handler did not change identifier, it changed PROVIDER. The
            // assertion stays on the exact value — loosening it to
            // `expect.any(Array)` would let an empty `optional` through, hence a
            // plugin no longer declaring its weak dependency on the replay
            // provider.
            expect.objectContaining({ label: expect.any(String), optional: ["editor"] })
        );
        // the healthCheck reads the Storage facade's presence
        const opts = register.mock.calls[0]?.[1];
        if (!opts) throw new Error("plugins.register was not called");
        expect(opts.healthCheck()).toBe(false);
        G.GeoLeaf.Storage = {};
        expect(opts.healthCheck()).toBe(true);
        // toolbar registered on the registry
        expect(registryRegister).toHaveBeenCalled();
    });

    test("sans plugins.register → charge sans enregistrer de plugin", async () => {
        vi.resetModules();
        G.GeoLeaf = {
            I18n: { registerLang: vi.fn(), getLabel: (k: string) => k },
            registry: { register: vi.fn() },
        };
        await expect(import("../entry.js")).resolves.toBeDefined();
    });
});

describe("cache-button.ts (orchestrateur)", () => {
    test("s'enregistre sur GeoLeaf.UI et délègue aux sous-modules", async () => {
        vi.resetModules();
        G.GeoLeaf = { UI: {} };
        await import("../ui/cache-button.js");

        const CB = (G.GeoLeaf?.UI as { CacheButton?: CacheButtonView } | undefined)?.CacheButton;
        expect(CB).toBeTruthy();
        if (!CB) throw new Error("GeoLeaf.UI.CacheButton was not mounted");
        expect(CB.Modules.ButtonControl).toBeTruthy();
        expect(CB.Modules.CachePane).toBeTruthy();
        expect(CB.Modules.ExportLogic).toBeTruthy();

        // Isolate the delegation from the sub-modules' internals.
        const initSpy = vi.spyOn(CB.Modules.ButtonControl, "init").mockReturnValue("ctrl" as never);
        const openSpy = vi.spyOn(CB.Modules.CachePane, "openModal").mockReturnValue(undefined);
        const closeSpy = vi.spyOn(CB.Modules.CachePane, "closeModal").mockReturnValue(undefined);

        expect(CB.init({ id: "map" }, { ui: { showCacheButton: true } })).toBe("ctrl");
        expect(initSpy).toHaveBeenCalled();
        CB.openModal();
        expect(openSpy).toHaveBeenCalled();
        CB.closeModal();
        expect(closeSpy).toHaveBeenCalled();
    });

    test("sans GeoLeaf.UI → se charge sans enregistrer (branche `if UI`)", async () => {
        vi.resetModules();
        G.GeoLeaf = {}; // pas de UI
        await expect(import("../ui/cache-button.js")).resolves.toBeDefined();
    });
});
