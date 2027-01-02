/**
 * Deep branch-coverage tests for ui-api.ts
 * Covers: $create, checkModuleAvailability, delegation guards, init,
 * _tryControl, _initThemeControl, _initFilterState,
 * cleanup, legacy compat functions.
 */
vi.mock("../../src/utils/log/index.js", () => ({
    Log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
// geolocation-state relocated to the in-core `geolocation` capability (ui-api no longer imports it).

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Mock } from "vitest";
import { UI } from "../../src/kernel/ui/ui-api.js";

type MockBag = { [k: string]: Mock | undefined };
type GeoLeafView = {
    UI: Record<string, unknown>;
    Config?: MockBag | undefined;
    _UITheme?: MockBag | undefined;
    _UINotifications?: MockBag | undefined;
};

const _g = (typeof globalThis !== "undefined" ? globalThis : window) as typeof globalThis & {
    GeoLeaf: GeoLeafView;
};

describe("ui-api — branch coverage", () => {
    let savedGeoLeaf: GeoLeafView;
    beforeEach(() => {
        savedGeoLeaf = _g.GeoLeaf;
        vi.restoreAllMocks();
    });
    afterEach(() => {
        _g.GeoLeaf = savedGeoLeaf;
    });

    // ── getModuleStatus (checkModuleAvailability) ────────────────────────
    it("getModuleStatus returns all missing when no sub-modules set", () => {
        _g.GeoLeaf._UITheme = undefined;
        _g.GeoLeaf._UINotifications = undefined;
        const status = UI.getModuleStatus();
        expect(status.allAvailable).toBe(false);
        expect(status.missing.length).toBeGreaterThan(0);
    });

    it("getModuleStatus returns allAvailable=true when all modules set", () => {
        _g.GeoLeaf._UITheme = {
            initThemeToggle: vi.fn(),
            initAutoTheme: vi.fn(),
            toggleTheme: vi.fn(),
            applyTheme: vi.fn(),
            getCurrentTheme: vi.fn(),
        };
        _g.GeoLeaf._UINotifications = {
            show: vi.fn(),
            success: vi.fn(),
            error: vi.fn(),
            warning: vi.fn(),
            info: vi.fn(),
            clearAll: vi.fn(),
            enable: vi.fn(),
            disable: vi.fn(),
            getStatus: vi.fn(),
        };
        const status = UI.getModuleStatus();
        expect(status.allAvailable).toBe(true);
        expect(status.missing).toEqual([]);
    });

    // ── init ─────────────────────────────────────────────────────────────
    it("init applies the declared `ui.theme`", () => {
        _g.GeoLeaf.Config = { get: vi.fn(() => ({ theme: "dark" })) };
        _g.GeoLeaf._UITheme = { initAutoTheme: vi.fn(), initThemeToggle: vi.fn() };
        _g.GeoLeaf.UI.initAutoTheme = _g.GeoLeaf._UITheme.initAutoTheme;
        _g.GeoLeaf.UI.initThemeToggle = _g.GeoLeaf._UITheme.initThemeToggle;
        UI.init({});
        expect(_g.GeoLeaf._UITheme.initAutoTheme).toHaveBeenCalledWith("dark");
    });

    // The default the user sees: this resolution runs last at boot, so an absent `ui.theme`
    // follows the system — whatever the map option carried before it.
    it("init resolves an absent `ui.theme` to `auto`", () => {
        _g.GeoLeaf.Config = { get: vi.fn(() => ({})) };
        _g.GeoLeaf._UITheme = { initAutoTheme: vi.fn(), initThemeToggle: vi.fn() };
        _g.GeoLeaf.UI.initAutoTheme = _g.GeoLeaf._UITheme.initAutoTheme;
        _g.GeoLeaf.UI.initThemeToggle = _g.GeoLeaf._UITheme.initThemeToggle;
        UI.init({});
        expect(_g.GeoLeaf._UITheme.initAutoTheme).toHaveBeenCalledWith("auto");
    });

    // ── VERSION / BUILD ──────────────────────────────────────────────────
    it("VERSION is set", () => {
        expect(UI.VERSION).toBe("4.4.1");
    });

    it("BUILD is set", () => {
        expect(UI.BUILD).toBe("Sprint-4.4-Modular");
    });
});
