/**
 * Tests for config.ts — getMeasureConfig() merge, validation and clamping.
 *
 * config.ts is otherwise only exercised indirectly; these tests cover its
 * validation/clamp branches directly (S7 branch-coverage top-up).
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { installMockGeoLeaf, uninstallMockGeoLeaf } from "./setup.js";
import { getMeasureConfig } from "../config.js";
import { clearStorage, flushPendingSave, initPersistence, scheduleSave } from "../persistence.js";

afterEach(() => {
    uninstallMockGeoLeaf();
});

describe("getMeasureConfig — defaults", () => {
    it("returns the documented defaults when modules.measure is empty", () => {
        installMockGeoLeaf({ measureConfig: {} });
        const cfg = getMeasureConfig();
        expect(cfg.enabled).toBe(true);
        expect(cfg.showButton).toBe(true);
        // `auto` by default: the unit follows the magnitude (square metres printed a field's
        // area as « 311708308915 m² »).
        expect(cfg.defaultDistanceUnit).toBe("auto");
        expect(cfg.defaultAreaUnit).toBe("auto");
        expect(cfg.snapPx).toBe(12);
        expect(cfg.circleSteps).toBe(64);
        expect(cfg.maxFeatures).toBe(500);
        expect(cfg.gpsCloseThresholdM).toBe(15);
        expect(cfg.gpsMaxJumpMps).toBe(25);
        expect(cfg.enabledTools).toContain("distance");
        expect(cfg.enabledTools).toContain("annotation-tooltip");
    });

    it("returns defaults when GeoLeaf.Config yields nothing for modules.measure", () => {
        const gl = installMockGeoLeaf({ measureConfig: {} });
        gl.Config.get.mockImplementation((_key: string, def: unknown) => def);
        const cfg = getMeasureConfig();
        expect(cfg.enabled).toBe(true);
        expect(cfg.enabledTools.length).toBeGreaterThan(0);
    });
});

describe("getMeasureConfig — valid overrides", () => {
    it("honours valid profile values", () => {
        installMockGeoLeaf({
            measureConfig: {
                showButton: true,
                defaultDistanceUnit: "km",
                defaultAreaUnit: "ha",
                snapPx: 20,
                circleSteps: 128,
                maxFeatures: 50,
                gpsCloseThresholdM: 30,
                gpsMaxJumpMps: 10,
                enabledTools: ["distance", "circle"],
            },
        });
        const cfg = getMeasureConfig();
        expect(cfg.defaultDistanceUnit).toBe("km");
        expect(cfg.defaultAreaUnit).toBe("ha");
        expect(cfg.snapPx).toBe(20);
        expect(cfg.circleSteps).toBe(128);
        expect(cfg.maxFeatures).toBe(50);
        expect(cfg.gpsCloseThresholdM).toBe(30);
        expect(cfg.gpsMaxJumpMps).toBe(10);
        expect(cfg.enabledTools).toEqual(["distance", "circle"]);
    });

    it("resolves showButton from the ui.showMeasure alias when not set on the plugin", () => {
        const gl = installMockGeoLeaf({ measureConfig: {} });
        gl.Config.get.mockImplementation((key: string, def: unknown) => {
            if (key === "modules.measure") return {};
            if (key === "ui") return { showMeasure: false };
            return def;
        });
        expect(getMeasureConfig().showButton).toBe(false);
    });
});

describe("getMeasureConfig — validation & clamping", () => {
    it("falls back to all tools when enabledTools is not an array", () => {
        installMockGeoLeaf({ measureConfig: { enabledTools: "distance" } });
        const cfg = getMeasureConfig();
        expect(Array.isArray(cfg.enabledTools)).toBe(true);
        expect(cfg.enabledTools).toContain("distance");
        expect(cfg.enabledTools.length).toBeGreaterThan(1);
    });

    it("filters out unknown tool identifiers", () => {
        installMockGeoLeaf({
            measureConfig: { enabledTools: ["distance", "bogus", "circle"] },
        });
        expect(getMeasureConfig().enabledTools).toEqual(["distance", "circle"]);
    });

    it("clamps negative numeric bounds up to the minimum", () => {
        installMockGeoLeaf({
            measureConfig: {
                snapPx: -5,
                maxFeatures: -10,
                gpsCloseThresholdM: -3,
                gpsMaxJumpMps: -3,
            },
        });
        const cfg = getMeasureConfig();
        expect(cfg.snapPx).toBe(1);
        expect(cfg.maxFeatures).toBe(1);
        expect(cfg.gpsCloseThresholdM).toBe(1);
        expect(cfg.gpsMaxJumpMps).toBe(1);
    });

    it("substitutes the default when a numeric bound is the falsy value 0", () => {
        installMockGeoLeaf({
            measureConfig: { maxFeatures: 0, gpsCloseThresholdM: 0, gpsMaxJumpMps: 0 },
        });
        const cfg = getMeasureConfig();
        // `Number(0) || DEFAULT` → the documented default (0 is falsy), then Math.max(1, …).
        expect(cfg.maxFeatures).toBe(500);
        expect(cfg.gpsCloseThresholdM).toBe(15);
        expect(cfg.gpsMaxJumpMps).toBe(25);
    });

    it("clamps circleSteps above the maximum down to 256", () => {
        installMockGeoLeaf({ measureConfig: { circleSteps: 1000 } });
        expect(getMeasureConfig().circleSteps).toBe(256);
    });

    it("raises circleSteps below the minimum to 8", () => {
        installMockGeoLeaf({ measureConfig: { circleSteps: 2 } });
        expect(getMeasureConfig().circleSteps).toBe(8);
    });

    it("rejects invalid unit values and falls back to defaults", () => {
        installMockGeoLeaf({
            measureConfig: { defaultDistanceUnit: "miles", defaultAreaUnit: "acres" },
        });
        const cfg = getMeasureConfig();
        expect(cfg.defaultDistanceUnit).toBe("auto");
        expect(cfg.defaultAreaUnit).toBe("auto");
    });

    it("accepts the 'auto' unit values", () => {
        installMockGeoLeaf({
            measureConfig: { defaultDistanceUnit: "auto", defaultAreaUnit: "auto" },
        });
        const cfg = getMeasureConfig();
        expect(cfg.defaultDistanceUnit).toBe("auto");
        expect(cfg.defaultAreaUnit).toBe("auto");
    });
});

describe("getMeasureConfig — decimals", () => {
    it("fixes none by default: the precision follows the magnitude", () => {
        installMockGeoLeaf({ measureConfig: {} });
        expect(getMeasureConfig().decimals).toEqual({});
    });

    it("keeps what a profile declares, zero included, one kind at a time", () => {
        installMockGeoLeaf({ measureConfig: { decimals: { distance: 0, area: 3 } } });
        expect(getMeasureConfig().decimals).toEqual({ distance: 0, area: 3 });
        installMockGeoLeaf({ measureConfig: { decimals: { area: 1 } } });
        expect(getMeasureConfig().decimals).toEqual({ area: 1 });
    });

    it("drops a value no number can be written with", () => {
        installMockGeoLeaf({ measureConfig: { decimals: { distance: -1, area: "2" } } });
        expect(getMeasureConfig().decimals).toEqual({});
    });
});

describe("getMeasureConfig — @security the storage key stays the plugin's own", () => {
    const keyOf = (storageKey: unknown): string => {
        installMockGeoLeaf({ measureConfig: { storageKey } as never });
        return getMeasureConfig().storageKey;
    };

    it("a key of the page is neither written over nor erased", () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
        localStorage.setItem("host.session", "precious");
        installMockGeoLeaf({ measureConfig: { persist: true, storageKey: "host.session" } });
        const cfg = getMeasureConfig();
        initPersistence(cfg);
        scheduleSave(() => ({ type: "FeatureCollection", features: [] }));
        flushPendingSave();
        expect(localStorage.getItem("host.session")).toBe("precious");
        expect(localStorage.getItem("geoleaf.measure.host.session")).toContain("FeatureCollection");
        clearStorage(cfg);
        expect(localStorage.getItem("geoleaf.measure.host.session")).toBeNull();
        expect(localStorage.getItem("host.session")).toBe("precious");

        getMeasureConfig();
        expect(warn).toHaveBeenCalledOnce();
        expect(String(warn.mock.calls[0]?.[0])).toContain("geoleaf.measure.host.session");
        warn.mockRestore();
        localStorage.clear();
    });

    it("keeps the default, and a key that already is the plugin's", () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
        expect(keyOf(undefined)).toBe("geoleaf.measure.fc");
        expect(keyOf("geoleaf.measure.fc")).toBe("geoleaf.measure.fc");
        expect(keyOf("geoleaf.measure.team-a")).toBe("geoleaf.measure.team-a");
        expect(warn).not.toHaveBeenCalled();
        warn.mockRestore();
    });

    it("reads an empty key, or one that is not a text, as the default", () => {
        for (const key of ["", "  ", 42, null, {}]) expect(keyOf(key)).toBe("geoleaf.measure.fc");
    });
});
