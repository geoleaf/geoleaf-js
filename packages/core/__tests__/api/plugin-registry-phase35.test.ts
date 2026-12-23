/**
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
/* src/kernel/api/plugin-registry.ts */

/*
 * ⚠️ DEBT — strict duplicate of `api/plugin-registry.test.ts`.
 * Its 7 describes (register, isLoaded, getLoadedPlugins, canActivate,
 * getInfo, getAvailableModules, registerLazy/load) are ALL included in the
 * other file's 11, on the same SUT and the same import. The duplicate was
 * invisible while the two lived under different folders (`modules/` vs
 * `api/`); the mirror realignment lays it bare, which is all that was asked
 * of it. The `-phase35` suffix is a MARKER, not a resolution: that pass
 * fixed names, it did not merge suites. The merge is filed in the technical
 * backlog.
 */
vi.mock("../../src/utils/log/index.js", () => ({
    Log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { PluginRegistry } from "../../src/kernel/api/plugin-registry.js";
import type { PluginEntry } from "../../src/kernel/api/api-types.js";

describe("api/plugin-registry", () => {
    beforeEach(() => {
        PluginRegistry._registry.clear();
        PluginRegistry._lazyResolvers.clear();
    });

    describe("register", () => {
        it("registers a plugin with metadata", () => {
            PluginRegistry.register("test-module", { version: "1.0.0" });
            expect(PluginRegistry.isLoaded("test-module")).toBe(true);
            const info = PluginRegistry.getInfo("test-module");
            expect(info).toBeTruthy();
            expect((info as PluginEntry).version).toBe("1.0.0");
            expect((info as PluginEntry).loaded).toBe(true);
        });

        it("registers without metadata", () => {
            PluginRegistry.register("minimal");
            expect(PluginRegistry.isLoaded("minimal")).toBe(true);
        });
    });

    describe("isLoaded", () => {
        it("returns false for unregistered plugin", () => {
            expect(PluginRegistry.isLoaded("missing")).toBe(false);
        });

        it("returns true after register", () => {
            PluginRegistry.register("core");
            expect(PluginRegistry.isLoaded("core")).toBe(true);
        });
    });

    describe("getLoadedPlugins", () => {
        it("returns empty array when none registered", () => {
            expect(PluginRegistry.getLoadedPlugins()).toEqual([]);
        });

        it("returns names of registered plugins", () => {
            PluginRegistry.register("a");
            PluginRegistry.register("b");
            expect(PluginRegistry.getLoadedPlugins()).toContain("a");
            expect(PluginRegistry.getLoadedPlugins()).toContain("b");
        });
    });

    describe("canActivate", () => {
        it("returns true for registered plugin with no requires", () => {
            PluginRegistry.register("standalone");
            expect(PluginRegistry.canActivate("standalone")).toBe(true);
        });

        it("returns false when dependency not loaded", () => {
            PluginRegistry.register("child", { requires: ["parent"] });
            expect(PluginRegistry.canActivate("child")).toBe(false);
        });

        it("returns true when dependencies loaded", () => {
            PluginRegistry.register("parent");
            PluginRegistry.register("child", { requires: ["parent"] });
            expect(PluginRegistry.canActivate("child")).toBe(true);
        });
    });

    describe("getInfo", () => {
        it("returns null for unknown plugin", () => {
            expect(PluginRegistry.getInfo("x")).toBeNull();
        });

        it("returns metadata for registered plugin", () => {
            PluginRegistry.register("m", { version: "2.0", label: "Module M" });
            const info = PluginRegistry.getInfo("m");
            expect((info as PluginEntry).version).toBe("2.0");
            expect((info as PluginEntry).label).toBe("Module M");
        });
    });

    describe("getAvailableModules", () => {
        it("includes loaded and lazy modules", () => {
            PluginRegistry.register("loaded");
            PluginRegistry.registerLazy("lazy", () => Promise.resolve());
            const avail = PluginRegistry.getAvailableModules();
            expect(avail).toContain("loaded");
            expect(avail).toContain("lazy");
        });
    });

    describe("registerLazy and load", () => {
        it("load resolves and marks plugin loaded", async () => {
            let resolved = false;
            PluginRegistry.registerLazy("lazyMod", () => {
                resolved = true;
                PluginRegistry.register("lazyMod");
                return Promise.resolve();
            });
            expect(PluginRegistry.isLoaded("lazyMod")).toBe(false);
            await PluginRegistry.load("lazyMod");
            expect(resolved).toBe(true);
            expect(PluginRegistry.isLoaded("lazyMod")).toBe(true);
        });

        it("load throws when module unknown", async () => {
            await expect(PluginRegistry.load("unknown-module")).rejects.toThrow(/Unknown module/);
        });
    });
});
