/**
 * R5 — Tests app/app-namespace.ts (_app.AppLog, getProfilesBasePath, checkPlugins,
 *       showNotification).
 */
import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";
import type { MockInstance } from "vitest";
("use strict");

// vi.hoisted(): `vi.mock` is hoisted above the module body, so a factory closing over a
// module-level binding would run before that binding exists (TDZ). The require() used to
// hide it by calling the factory late.
const GeoLeafMock = vi.hoisted((): Record<string, unknown> => ({}));

// helpers.ts reads the namespace via the pure accessor `ensureGeoLeaf()` (presets
// build, S1) and reads `location` from the global — no more `_g.location`.
vi.mock("../../src/utils/general/geoleaf-global.js", () => ({
    ensureGeoLeaf: () => GeoLeafMock,
    getGeoLeaf: () => GeoLeafMock,
}));

vi.mock("../../src/utils/log/index.js", () => ({
    Log: { debug: vi.fn() },
}));

// Helpers attaches to GeoLeaf._app as a side effect at load time; loaded once here and
// referenced through the named export.
import { _app } from "../../src/app/app-namespace.js";

describe("app/app-namespace (R5)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        // Reset GeoLeaf to a clean state each test
        Object.keys(GeoLeafMock).forEach((k) => delete GeoLeafMock[k]);
        GeoLeafMock._app = _app;
    });

    // ── AppLog ─────────────────────────────────────────────────────────────
    describe("AppLog", () => {
        it("log: console.debug appelé si search contient debug=true", () => {
            const origLocation = globalThis.location;
            Object.defineProperty(globalThis, "location", {
                configurable: true,
                value: { search: "?debug=true" },
            });
            const spy = vi.spyOn(console, "debug").mockImplementation(() => {});
            _app.AppLog.log("test message");
            expect(spy).toHaveBeenCalledWith("[GeoLeaf]", "test message");
            spy.mockRestore();
            Object.defineProperty(globalThis, "location", {
                configurable: true,
                value: origLocation,
            });
        });
        it("log: console.debug pas appelé sans debug=true", () => {
            const spy = vi.spyOn(console, "debug").mockImplementation(() => {});
            _app.AppLog.log("test message");
            expect(spy).not.toHaveBeenCalled();
            spy.mockRestore();
        });
        it("info: appelle console.info", () => {
            const spy = vi.spyOn(console, "info").mockImplementation(() => {});
            _app.AppLog.info("info msg");
            expect(spy).toHaveBeenCalledWith("[GeoLeaf]", "info msg");
            spy.mockRestore();
        });
        it("error: appelle console.error", () => {
            const spy = vi.spyOn(console, "error").mockImplementation(() => {});
            _app.AppLog.error("err msg");
            expect(spy).toHaveBeenCalledWith("[GeoLeaf]", "err msg");
            spy.mockRestore();
        });
        it("warn: appelle console.warn", () => {
            const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
            _app.AppLog.warn("warn msg");
            expect(spy).toHaveBeenCalledWith("[GeoLeaf]", "warn msg");
            spy.mockRestore();
        });
    });

    // ── getProfilesBasePath ────────────────────────────────────────────────
    describe("getProfilesBasePath", () => {
        // getProfilesBasePath reads the global `location.pathname` (S1) — stub it.
        let origLocation: Location;
        beforeEach(() => {
            origLocation = globalThis.location;
        });
        afterEach(() => {
            Object.defineProperty(globalThis, "location", {
                configurable: true,
                value: origLocation,
            });
        });
        it("retourne ../profiles/ si pathname contient /demo/", () => {
            Object.defineProperty(globalThis, "location", {
                configurable: true,
                value: { pathname: "/demo/index.html" },
            });
            expect(_app.getProfilesBasePath()).toBe("../profiles/");
        });
        it("retourne ./profiles/ si pathname ne contient pas /demo/", () => {
            Object.defineProperty(globalThis, "location", {
                configurable: true,
                value: { pathname: "/" },
            });
            expect(_app.getProfilesBasePath()).toBe("./profiles/");
        });
    });

    // ── checkPlugins ───────────────────────────────────────────────────────
    describe("checkPlugins", () => {
        let warnSpy: MockInstance<typeof console.warn>;
        beforeEach(() => {
            warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
        });
        afterEach(() => warnSpy.mockRestore());

        it("warn si modules.storage et GeoLeaf.Storage absent", () => {
            _app.checkPlugins({ modules: { storage: {} } });
            expect(warnSpy).toHaveBeenCalledWith(
                "[GeoLeaf]",
                expect.stringContaining("Storage plugin is not loaded")
            );
        });
        // ⚠️ THE `enableServiceWorker` GUARD TEST IS REMOVED, not loosened: the
        // guard itself is. It never fired in production —
        // `grep -rl enableServiceWorker profiles/` returns 0, no profile sets
        // the key — and its message was wrong twice: it cited a vanished
        // `sw.js` and promised a "background sync" the worker never had. A
        // test that only reaches its subject by crafting a config no profile
        // writes does not guard a behaviour, it guards a branch.
        //
        // What stays guarded above is the real guard: `modules.storage` without the plugin.
        it("un `modules.storage` sans clé connue ne fait plus qu'UN seul avertissement", () => {
            _app.checkPlugins({ modules: { storage: { enableServiceWorker: true } } });
            expect(warnSpy).toHaveBeenCalledTimes(1);
            expect(warnSpy).toHaveBeenCalledWith(
                "[GeoLeaf]",
                expect.stringContaining("Storage plugin is not loaded")
            );
        });
        it("pas de warn si cfg est null", () => {
            _app.checkPlugins(null as never);
            expect(warnSpy).not.toHaveBeenCalled();
        });
    });

    // ── showNotification ───────────────────────────────────────────────────
    // showNotification now delegates to notifyPrimitive.notify() and always
    // returns true. The guard-chain (UI.Notifications → _UINotifications → Log.debug)
    // has been replaced by the buffering primitive.
    describe("showNotification", () => {
        it("retourne toujours true", () => {
            const spy = vi.spyOn(console, "info").mockImplementation(() => {});
            const result = _app.showNotification("msg");
            expect(result).toBe(true);
            spy.mockRestore();
        });
        it("fallback console.info (pas de renderer enregistré dans les tests)", () => {
            const spy = vi.spyOn(console, "info").mockImplementation(() => {});
            _app.showNotification("hello");
            expect(spy).toHaveBeenCalledWith("[GeoLeaf]", "hello");
            spy.mockRestore();
        });
        it("délègue au renderer si enregistré", async () => {
            const { createNotifyPrimitive } =
                await import("../../src/utils/notify/notify.primitive.js");
            const p = createNotifyPrimitive();
            const renderer = vi.fn();
            p.registerRenderer(renderer);
            p.notify("direct", "success");
            expect(renderer).toHaveBeenCalledWith("direct", "success");
        });
    });

    // ── _ensureModule (removed) ────────────────────────────────────────────
    // The helper had 0 production callers, and the chunks these tests fed it
    // ("poi", "route") no longer existed. Anti-resurrection guard: it must
    // not come back inadvertently with a rebuilt `GeoLeaf._loadModule` beside it.
    it("n'expose plus _app._ensureModule (machinerie lazy purgée en S5)", () => {
        expect(_app._ensureModule).toBeUndefined();
    });
});
