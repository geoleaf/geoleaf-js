/**
 * Phase 60 — Step 2.6: src/kernel/api/module-manager.ts (0% → 60%)
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
vi.mock("../../src/utils/log/index.ts", () => ({
    Log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { APIModuleManager } from "../../src/kernel/api/module-manager.js";

/** Local view of the global namespace, which this suite populates by hand. */
const _g = globalThis as { GeoLeaf?: Record<string, unknown> };
function gl(): Record<string, unknown> {
    if (!_g.GeoLeaf) throw new Error("globalThis.GeoLeaf is not set");
    return _g.GeoLeaf;
}

describe("api/module-manager (step 2.6)", () => {
    let manager: APIModuleManager;

    beforeEach(() => {
        manager = new APIModuleManager();
        _g.GeoLeaf = _g.GeoLeaf || {};
    });

    it("instancie avec modules Map et isInitialized false", () => {
        expect(manager.modules).toBeInstanceOf(Map);
        expect(manager.isInitialized).toBe(false);
        expect(manager.stats.totalModules).toBe(0);
    });

    it("init scanne GeoLeaf et enregistre les modules", () => {
        gl().Core = {};
        gl().UI = {};
        expect(manager.init()).toBe(true);
        expect(manager.isInitialized).toBe(true);
        expect(manager.getModule("Core")).toBe(gl().Core);
        expect(manager.getModule("UI")).toBe(gl().UI);
    });

    it("init idempotent returns true", () => {
        gl().Core = {};
        expect(manager.init()).toBe(true);
        expect(manager.init()).toBe(true);
    });

    it("getModule avec nom invalid returns null", () => {
        manager.init();
        expect((manager.getModule as (name?: string) => unknown)()).toBeNull();
        expect(manager.getModule(null as never)).toBeNull();
        expect(manager.getModule(123 as never)).toBeNull();
    });

    it("registerModule et hasModule", () => {
        expect(manager.registerModule("", {})).toBe(false);
        expect(manager.registerModule("X", null)).toBe(false);
        expect(manager.registerModule("Custom", { foo: 1 })).toBe(true);
        expect(manager.getModule("Custom")).toEqual({ foo: 1 });
        expect(manager.hasModule("Custom")).toBe(true);
        expect(manager.hasModule("Missing")).toBe(false);
    });

    it("getModule fallback towards GeoLeaf", () => {
        gl().Other = { bar: 2 };
        manager.init();
        expect(manager.getModule("Other")).toEqual({ bar: 2 });
    });
});
