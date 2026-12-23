/**
 * layer-manager-geojson-bridge-branches.test.ts
 * Covers: src/kernel/geojson/layers/integration.ts
 * Strategy: await import() + mock GeoJSONShared, getLog, globalThis.GeoLeaf
 */
"use strict";

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";
vi.mock("../../src/utils/log/index.js", () => ({
    Log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

// Mock GeoJSONShared with controllable state
const _mockLayers = new Map();
vi.mock("../../src/kernel/geojson/shared.js", () => ({
    GeoJSONShared: {
        get state() {
            return { layers: _mockLayers };
        },
    },
}));

vi.mock("../../src/utils/general/di-accessors.js", () => ({
    getLog: vi.fn(() => ({
        info: vi.fn(),
        warn: vi.fn(),
        debug: vi.fn(),
        error: vi.fn(),
    })),
}));

// Helper to create a mock layer data object
function makeLayerData(
    overrides: { config?: Record<string, unknown>; [key: string]: unknown } = {}
) {
    return {
        label: "Test Layer",
        visible: true,
        layer: { _type: "geojson" },
        currentStyle: null,
        config: {
            style: null,
            pointStyle: null,
            labels: null,
            styles: null,
            themes: null,
            zIndex: 0,
            layerManagerId: null,
            ...overrides.config,
        },
        ...overrides,
    };
}

/** The payload the integration hands to `GeoLeaf.LayerManager._registerGeoJsonLayer`. */
type RegisterPayload = {
    labels?: unknown;
    layerManagerId?: string;
    themes?: unknown;
    styles?: unknown;
};
type IntegrationModule = typeof import("../../src/kernel/geojson/layers/integration.ts");
/** The host global, read and written by these tests. */
type HostGlobal = typeof globalThis & { GeoLeaf?: { LayerManager?: unknown } };
const host = globalThis as HostGlobal;

describe("LayerManager Integration", () => {
    let LayerManagerIntegration: IntegrationModule["LayerManagerIntegration"] & {
        detectLayerType?: (layer: { _type?: string } | undefined) => string;
    };
    let mockGeoLeafLayerManager: {
        _registerGeoJsonLayer: Mock<(id: string, payload: RegisterPayload) => void>;
    };

    /** Returns the `i`-th registration, throwing like the bare index would when absent. */
    function registeredCall(i: number): [string, RegisterPayload] {
        const call = mockGeoLeafLayerManager._registerGeoJsonLayer.mock.calls[i];
        if (!call) throw new TypeError(`registration #${i} was not recorded`);
        return call;
    }

    beforeAll(async () => {
        const mod = await import("../../src/kernel/geojson/layers/integration.ts");
        LayerManagerIntegration = mod.LayerManagerIntegration;
    });

    beforeEach(() => {
        _mockLayers.clear();
        vi.clearAllMocks();

        // Setup global GeoLeaf.LayerManager mock
        mockGeoLeafLayerManager = {
            _registerGeoJsonLayer: vi.fn(),
        };
        if (!host.GeoLeaf) host.GeoLeaf = {};
        host.GeoLeaf.LayerManager = mockGeoLeafLayerManager;

        // Setup LayerManager.detectLayerType on the exported object
        if (LayerManagerIntegration) {
            LayerManagerIntegration.detectLayerType = vi.fn(
                (layer: { _type?: string } | undefined) => {
                    return layer?._type ?? "other";
                }
            );
        }
    });

    afterEach(() => {
        if (host.GeoLeaf) {
            delete host.GeoLeaf.LayerManager;
        }
    });

    // The `_resolveLegendType` / `_resolveLayerColor` blocks were removed on
    // 11/08/2026 WITH the functions they named. They fed `SectionItem.type`
    // and `.color`, two fields the registration payload does not declare and
    // nobody reread. 🛑 Their deletion turned NO test red: these cases
    // exercised the lines for coverage without ever asserting their result.
    // ── _resolveLayerLabels (via registerWithLayerManager) ───────────────────

    describe("_resolveLayerLabels()", () => {
        it("returns hasLabels=true when config.labels.enabled is true", () => {
            _mockLayers.set(
                "ll1",
                makeLayerData({
                    config: { labels: { enabled: true, field: "name" } },
                })
            );
            LayerManagerIntegration.registerWithLayerManager();
            const call = registeredCall(0);
            expect(call[1].labels).not.toBeNull();
        });

        it("returns hasLabels=true when currentStyle.label.enabled is true", () => {
            _mockLayers.set("ll2", {
                ...makeLayerData({ config: { labels: null } }),
                currentStyle: { label: { enabled: true } },
            });
            LayerManagerIntegration.registerWithLayerManager();
            const call = registeredCall(0);
            expect(call[1].labels).toEqual({ enabled: true });
        });

        it("returns hasLabels=false when no labels config", () => {
            _mockLayers.set(
                "ll3",
                makeLayerData({
                    config: { labels: null },
                })
            );
            LayerManagerIntegration.registerWithLayerManager();
            const call = registeredCall(0);
            expect(call[1].labels).toBeNull();
        });
    });

    // ── registerWithLayerManager: edge cases ──────────────────────────────────

    describe("registerWithLayerManager()", () => {
        it("warns and returns early when LayerManager is unavailable", () => {
            _mockLayers.set("lw1", makeLayerData({}));
            delete (host.GeoLeaf as { LayerManager?: unknown }).LayerManager;
            expect(() => LayerManagerIntegration.registerWithLayerManager()).not.toThrow();
        });

        it("warns and returns early when _registerGeoJsonLayer is not a function", () => {
            _mockLayers.set("lw2", makeLayerData({}));
            (host.GeoLeaf as { LayerManager?: unknown }).LayerManager = {
                _registerGeoJsonLayer: "not-a-function",
            };
            expect(() => LayerManagerIntegration.registerWithLayerManager()).not.toThrow();
        });

        it("groups multiple layers in same section", () => {
            _mockLayers.set(
                "section1_a",
                makeLayerData({
                    config: { layerManagerId: "group1" },
                })
            );
            _mockLayers.set(
                "section1_b",
                makeLayerData({
                    config: { layerManagerId: "group1" },
                })
            );
            LayerManagerIntegration.registerWithLayerManager();
            expect(mockGeoLeafLayerManager._registerGeoJsonLayer).toHaveBeenCalledTimes(2);
        });

        it("handles layers across different sections", () => {
            _mockLayers.set("sa", makeLayerData({ config: { layerManagerId: "sec-a" } }));
            _mockLayers.set("sb", makeLayerData({ config: { layerManagerId: "sec-b" } }));
            LayerManagerIntegration.registerWithLayerManager();
            expect(mockGeoLeafLayerManager._registerGeoJsonLayer).toHaveBeenCalledTimes(2);
        });

        it("uses 'geojson-default' section when layerManagerId is absent", () => {
            _mockLayers.set("ldefault", makeLayerData({ config: { layerManagerId: null } }));
            LayerManagerIntegration.registerWithLayerManager();
            const call = registeredCall(0);
            expect(call[1].layerManagerId).toBe("geojson-default");
        });

        it("sorts items by descending zIndex within a section", () => {
            _mockLayers.set(
                "z_low",
                makeLayerData({
                    label: "Low",
                    config: { layerManagerId: "ztest", zIndex: 1 },
                })
            );
            _mockLayers.set(
                "z_high",
                makeLayerData({
                    label: "High",
                    config: { layerManagerId: "ztest", zIndex: 10 },
                })
            );
            LayerManagerIntegration.registerWithLayerManager();
            // First registered should be the one with higher zIndex
            expect(registeredCall(0)[0]).toBe("z_high");
        });

        it("passes themes and styles metadata to LayerManager", () => {
            _mockLayers.set(
                "meta_layer",
                makeLayerData({
                    config: {
                        themes: ["theme1", "theme2"],
                        styles: { available: [{ id: "s1", file: "s1.json" }] },
                    },
                })
            );
            LayerManagerIntegration.registerWithLayerManager();
            const call = registeredCall(0);
            expect(call[1].themes).toEqual(["theme1", "theme2"]);
            expect(call[1].styles).toBeDefined();
        });

        it("runs without error when state has no layers", () => {
            _mockLayers.clear();
            expect(() => LayerManagerIntegration.registerWithLayerManager()).not.toThrow();
        });
    });
});
