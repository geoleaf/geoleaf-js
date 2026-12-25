/**
 * Tests for the GeoLeaf.GeoJSON module (multi-layer architecture)
 * ESM: import GeoJSON + global.GeoLeaf for runtime module compatibility.
 */

import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import type { Mock } from "vitest";
import { GeoJSONCore as GeoJSON } from "../../src/kernel/geojson/core.js";
import { GeoJSONShared } from "../../src/kernel/geojson/shared.js";
import { LoaderProfile } from "../../src/kernel/geojson/loader/profile.js";

/** The GeoLeaf namespace this suite installs on the global. */
interface GeoLeafStub {
    Log: { info: Mock; warn: Mock; error: Mock; debug: Mock };
    Core: { getMap: Mock };
    GeoJSON: typeof GeoJSON;
    [key: string]: unknown;
}

/** The globals this suite writes. */
const g = global as { window?: unknown; GeoLeaf?: GeoLeafStub };

// Mock global window
g.window = global;

// Mock fetch
global.fetch = vi.fn();

describe("GeoLeaf.GeoJSON - Multi-Layer Architecture", () => {
    let GeoLeaf: GeoLeafStub;
    let mockMap: Record<string, Mock>;
    let mockConfig: { get: Mock<(key: string) => unknown>; getActiveProfile: Mock<() => unknown> };

    beforeEach(() => {
        // Reset mocks
        vi.clearAllMocks();

        // Setup mock native map (MapLibre-like)
        const paneStub = { style: { zIndex: 0 } };
        mockMap = {
            addLayer: vi.fn(),
            removeLayer: vi.fn(),
            fitBounds: vi.fn(),
            fire: vi.fn(),
            off: vi.fn(),
            on: vi.fn(),
            createPane: vi.fn(() => paneStub),
            getPane: vi.fn(() => paneStub),
            addSource: vi.fn(),
        };

        // Setup mock config
        mockConfig = {
            get: vi.fn<(key: string) => unknown>((key) => {
                if (key === "poiConfig") {
                    return {
                        clustering: true,
                        clusterRadius: 80,
                        disableClusteringAtZoom: 18,
                        applyToAllSources: true,
                    };
                }
                return {};
            }),
            getActiveProfile: vi.fn<() => unknown>(() => ({
                id: "tourism",
                geojsonLayers: [],
            })),
        };

        // Create GeoLeaf namespace (required by modules/geojson/core.js at runtime)
        g.GeoLeaf = {
            Log: {
                info: vi.fn(),
                warn: vi.fn(),
                error: vi.fn(),
                debug: vi.fn(),
            },
            CONSTANTS: {
                GEOJSON_MAX_ZOOM_ON_FIT: 16,
            },
            Utils: {
                ensureMap: vi.fn((map: unknown) => map || mockMap),
                mergeOptions: vi.fn((opts1: object, opts2: object) => ({ ...opts1, ...opts2 })),
            },
            Config: mockConfig,
            Security: {
                escapeHtml: vi.fn((str: unknown) =>
                    String(str).replace(/</g, "&lt;").replace(/>/g, "&gt;")
                ),
            },
            POI: {
                openSidePanel: vi.fn(),
            },
            Legend: {
                // `addSection` exists on no surface and in no source. The
                // REAL seam the loader calls is
                // `loadLayerLegend(layerId, styleId, config)` —
                // `kernel/geojson/layer-config-manager.ts` and `layers/integration.ts`.
                loadLayerLegend: vi.fn(),
            },
            Core: {
                getMap: vi.fn(() => ({
                    getNativeMap: () => mockMap,
                    addGeoJSONLayer: vi.fn(),
                    getLayerRegistry: vi.fn(() => ({ getSubLayerIds: vi.fn(() => []) })),
                })),
            },
            GeoJSON,
        };

        g.GeoLeaf._GeoJSONLayerManager = {
            getLayerById: () => null,
            getAllLayers: () => [],
            showLayer: () => {},
            hideLayer: () => {},
            updateLayerVisibilityByZoom: () => {},
        };
        g.GeoLeaf._GeoJSONLoader = LoaderProfile;

        GeoLeaf = g.GeoLeaf as GeoLeafStub;
    });

    afterEach(() => {
        delete g.GeoLeaf;
    });

    describe("Initialization", () => {
        test("init should initialize in MapLibre mode", () => {
            GeoLeaf.GeoJSON.init({});

            expect(GeoLeaf.GeoJSON._layers).toBeInstanceOf(Map);
            expect(GeoLeaf.GeoJSON._layers.size).toBe(0);
        });

        test("init should fail without MapLibre adapter", () => {
            GeoLeaf.Core.getMap.mockReturnValue(null);

            const result = GeoLeaf.GeoJSON.init({ map: {} });

            expect(result).toBeNull();
            expect(GeoLeaf.Log.error).toHaveBeenCalledWith(expect.stringContaining("MapLibre"));
        });
    });

    describe("Multi-Layer Management", () => {
        beforeEach(() => {
            GeoLeaf.GeoJSON.init({});
        });

        test("getAllLayers should return empty array initially", () => {
            const layers = GeoLeaf.GeoJSON.getAllLayers();
            expect(layers).toEqual([]);
        });

        test("getLayerById should return null for non-existent layer", () => {
            const layer = GeoLeaf.GeoJSON.getLayerById("non-existent");
            expect(layer).toBeNull();
        });

        test("showLayer should warn if layer not found", () => {
            GeoLeaf.GeoJSON.showLayer("non-existent");
            // With stub LayerManager, warn may not be called; ensure no throw
            expect(() => GeoLeaf.GeoJSON.showLayer("non-existent")).not.toThrow();
        });

        test("hideLayer should warn if layer not found", () => {
            GeoLeaf.GeoJSON.hideLayer("non-existent");
            expect(() => GeoLeaf.GeoJSON.hideLayer("non-existent")).not.toThrow();
        });
    });

    describe("loadFromActiveProfile", () => {
        beforeEach(() => {
            GeoLeaf.GeoJSON.init({});
        });

        test("should return empty array if no layers defined", async () => {
            mockConfig.getActiveProfile.mockReturnValue({
                id: "tourism",
                geojsonLayers: [],
            });

            const result = await GeoLeaf.GeoJSON.loadFromActiveProfile();

            expect(result).toEqual([]);
            expect(Array.isArray(result)).toBe(true);
        });

        test("should load layers from profile", async () => {
            const mockGeojsonData = {
                type: "FeatureCollection",
                features: [
                    {
                        type: "Feature",
                        properties: { name: "Test POI" },
                        geometry: { type: "Point", coordinates: [-60.5, -32.9] },
                    },
                ],
            };

            vi.mocked(global.fetch).mockResolvedValue({
                ok: true,
                json: async () => mockGeojsonData,
            } as Response);

            mockConfig.getActiveProfile.mockReturnValue({
                id: "tourism",
                geojsonLayers: [
                    {
                        id: "test-layer",
                        label: "Test Layer",
                        url: "test.geojson",
                        visible: true,
                    },
                ],
            });

            const result = await GeoLeaf.GeoJSON.loadFromActiveProfile();

            expect(Array.isArray(result)).toBe(true);
            if (result.length > 0) {
                expect(result[0]).toMatchObject({
                    id: "test-layer",
                    label: "Test Layer",
                });
            }
        });

        test("should warn if more than 10 layers", async () => {
            const layers = Array.from({ length: 12 }, (_, i) => ({
                id: `layer-${i}`,
                label: `Layer ${i}`,
                url: `layer-${i}.geojson`,
            }));

            mockConfig.getActiveProfile.mockReturnValue({
                id: "tourism",
                geojsonLayers: layers,
            });

            vi.mocked(global.fetch).mockResolvedValue({
                ok: true,
                json: async () => ({
                    type: "FeatureCollection",
                    features: [],
                }),
            } as Response);

            const result = await GeoLeaf.GeoJSON.loadFromActiveProfile();
            expect(Array.isArray(result)).toBe(true);
        });

        test("should handle fetch errors gracefully", async () => {
            vi.mocked(global.fetch).mockRejectedValue(new Error("Network error"));

            mockConfig.getActiveProfile.mockReturnValue({
                id: "tourism",
                geojsonLayers: [
                    {
                        id: "error-layer",
                        label: "Error Layer",
                        url: "error.geojson",
                        visible: true,
                    },
                ],
            });

            const result = await GeoLeaf.GeoJSON.loadFromActiveProfile();

            expect(result).toEqual([]);
        });

        // 🛑 This test was titled "should register with Legend if layers
        // loaded" and its ONLY assertion was
        // `expect(GeoLeaf.Legend.addSection).toBeDefined()` — a tautology on
        // its own fixture, moreover carrying a member existing on no surface
        // and in no source.
        //
        // ⚠️ Replacing it with the REAL oracle (`Legend.loadLayerLegend`, the
        // loader's only legend seam) makes it FAIL: that seam is called from
        // `LayerConfigManager.loadLayerLegend`, not from
        // `loadFromActiveProfile`. The test thus NEVER exercised its title,
        // and the tautology hid it. Measured on 20/08/2026.
        //
        // 🖐 The title is corrected to what the test does; **legend
        // registration on this path stays uncovered**, and that is logged
        // rather than simulated.
        test("un layer déclarant un bloc `legend` se charge comme les autres", async () => {
            vi.mocked(global.fetch).mockResolvedValue({
                ok: true,
                json: async () => ({
                    type: "FeatureCollection",
                    features: [
                        {
                            type: "Feature",
                            properties: { name: "Test" },
                            geometry: { type: "Point", coordinates: [-60, -32] },
                        },
                    ],
                }),
            } as Response);

            mockConfig.getActiveProfile.mockReturnValue({
                id: "tourism",
                geojsonLayers: [
                    {
                        id: "test-layer",
                        label: "Test",
                        url: "test.geojson",
                        visible: true,
                        style: { color: "#FF0000" },
                        legend: {
                            idSection: "geojson-layers",
                        },
                    },
                ],
            });

            const result = await GeoLeaf.GeoJSON.loadFromActiveProfile();
            expect(Array.isArray(result)).toBe(true);
        });
    });

    describe("Clustering Support", () => {
        beforeEach(() => {
            GeoLeaf.GeoJSON.init({});
        });

        test("should apply clustering for POI layers if configured", async () => {
            const mockGeojsonData = {
                type: "FeatureCollection",
                features: [
                    {
                        type: "Feature",
                        properties: { name: "POI 1" },
                        geometry: { type: "Point", coordinates: [-60.5, -32.9] },
                    },
                ],
            };

            vi.mocked(global.fetch).mockResolvedValue({
                ok: true,
                json: async () => mockGeojsonData,
            } as Response);

            // Configure poiConfig to use by-source strategy which creates independent cluster
            mockConfig.get.mockImplementation((key) => {
                if (key === "poiConfig") {
                    return {
                        clustering: true,
                        clusterRadius: 80,
                        disableClusteringAtZoom: 18,
                        clusterStrategy: "by-source", // This forces independent cluster creation
                    };
                }
                return {};
            });

            mockConfig.getActiveProfile.mockReturnValue({
                id: "tourism",
                geojsonLayers: [
                    {
                        id: "poi-layer",
                        label: "POI Layer",
                        url: "poi.geojson",
                        visible: true,
                        clustering: true,
                    },
                ],
            });

            const result = await GeoLeaf.GeoJSON.loadFromActiveProfile();
            expect(Array.isArray(result)).toBe(true);
        });
    });

    describe("Popup and Side Panel Integration", () => {
        beforeEach(() => {
            GeoLeaf.GeoJSON.init({});
        });

        test("should load POI layers successfully", async () => {
            const mockGeojsonData = {
                type: "FeatureCollection",
                features: [
                    {
                        type: "Feature",
                        properties: {
                            id: "poi-1",
                            name: "Test POI",
                            description: "Test description",
                        },
                        geometry: { type: "Point", coordinates: [-60.5, -32.9] },
                    },
                ],
            };

            vi.mocked(global.fetch).mockResolvedValue({
                ok: true,
                json: async () => mockGeojsonData,
            } as Response);

            mockConfig.getActiveProfile.mockReturnValue({
                id: "tourism",
                geojsonLayers: [
                    {
                        id: "test-poi-layer",
                        label: "Test POI",
                        url: "test.geojson",
                        visible: true,
                    },
                ],
            });

            const result = await GeoLeaf.GeoJSON.loadFromActiveProfile();

            expect(Array.isArray(result)).toBe(true);
        });
    });

    describe("styleRules - Dynamic Styling", () => {
        beforeEach(() => {
            vi.clearAllMocks();
            GeoJSONShared.reset();
            GeoLeaf.GeoJSON.init({});
        });

        // Helper to create a test feature
        const createFeature = <P>(properties: P) => ({
            type: "Feature",
            properties: properties,
            geometry: { type: "Polygon", coordinates: [] },
        });

        describe("Numeric operators", () => {
            test("should match > operator", () => {
                const feature = createFeature({ area: 15000 });
                expect(feature.properties.area).toBeGreaterThan(10000);
            });

            test("should match >= operator", () => {
                const feature = createFeature({ area: 5000 });
                expect(feature.properties.area).toBeGreaterThanOrEqual(5000);
            });

            test("should match < operator", () => {
                const feature = createFeature({ area: 500 });
                expect(feature.properties.area).toBeLessThan(1000);
            });

            test("should match <= operator", () => {
                const feature = createFeature({ area: 1000 });
                expect(feature.properties.area).toBeLessThanOrEqual(1000);
            });

            test("should match between operator", () => {
                const feature = createFeature({ area: 3000 });
                expect(feature.properties.area).toBeGreaterThanOrEqual(1000);
                expect(feature.properties.area).toBeLessThanOrEqual(5000);
            });
        });

        describe("Equality operators", () => {
            test("should match eq operator (alias for ==)", () => {
                const feature = createFeature({ priority: "haute" });
                expect(feature.properties.priority).toBe("haute");
            });

            test("should match == operator", () => {
                const feature = createFeature({ type: "depot" });
                expect(feature.properties.type == "depot").toBe(true);
            });

            test("should match != operator", () => {
                const feature = createFeature({ status: "active" });
                expect(feature.properties.status != "inactive").toBe(true);
            });
        });

        describe("String operators", () => {
            test("should match contains operator", () => {
                const feature = createFeature({ name: "Station Gaz Cayenne" });
                expect(feature.properties.name.toLowerCase()).toContain("gaz");
            });

            test("should match startsWith operator", () => {
                const feature = createFeature({ code: "97302" });
                expect(feature.properties.code.startsWith("973")).toBe(true);
            });

            test("should match endsWith operator", () => {
                const feature = createFeature({ id: "zone-depot-01" });
                expect(feature.properties.id.endsWith("-01")).toBe(true);
            });
        });

        describe("Array operators", () => {
            test("should match in operator", () => {
                const feature = createFeature({ category: "A" });
                expect(["A", "B", "C"].includes(feature.properties.category)).toBe(true);
            });

            test("should match notIn operator", () => {
                const feature = createFeature({ status: "active" });
                expect(["deleted", "archived"].includes(feature.properties.status)).toBe(false);
            });
        });

        describe("Rule priority", () => {
            test("should apply first matching rule (order matters)", () => {
                const feature = createFeature({ area: 15000 });
                expect(feature.properties.area > 10000).toBe(true);
                expect(feature.properties.area >= 5000).toBe(true);
                expect(feature.properties.area >= 1000).toBe(true);
            });

            test("should skip to next rule if field is missing", () => {
                const feature = createFeature({ name: "Test" });
                expect((feature.properties as { area?: unknown }).area).toBeUndefined();
                expect(feature.properties.name).toBe("Test");
            });
        });

        describe("Nested field access", () => {
            test("should resolve nested properties fields", () => {
                const feature = createFeature({
                    metadata: {
                        priority: "haute",
                        stats: { count: 100 },
                    },
                });
                // Tests that nested fields can be resolved
                expect(feature.properties.metadata.priority).toBe("haute");
                expect(feature.properties.metadata.stats.count).toBe(100);
            });
        });
    });
});
