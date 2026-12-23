/**
 */

// Tests for GeoLeaf.LayerManager module

import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";
import type { Mock } from "vitest";
import type { LayerManager } from "../../../src/api/geoleaf.layer-manager.ts";
import type { LMSection } from "../../../src/kernel/layer-manager/layer-manager-helpers.js";

type FakeGeoLeaf = {
    Log: { debug: Mock; info: Mock; warn: Mock; error: Mock };
    CONSTANTS: Record<string, unknown>;
    Core: { getMap: Mock };
    Config: { get: Mock };
    Baselayers: { getBaseLayers: Mock };
    _LayerManagerControl: { create: Mock };
};
const G = globalThis as typeof globalThis & { GeoLeaf: FakeGeoLeaf };

describe("GeoLeaf.LayerManager", () => {
    let Legend: typeof LayerManager;
    let mockMap: {
        addControl: Mock;
        removeControl: Mock;
        hasLayer: Mock;
        on: Mock;
        off: Mock;
    };
    let mockControl: { addTo: Mock; remove: Mock; getContainer: Mock };

    beforeEach(async () => {
        // Create mock control element
        const mockContainer = document.createElement("div");
        mockContainer.className = "geoleaf-legend";

        mockControl = {
            addTo: vi.fn().mockReturnThis(),
            remove: vi.fn(),
            getContainer: vi.fn().mockReturnValue(mockContainer),
        };

        // Mock map
        mockMap = {
            addControl: vi.fn(),
            removeControl: vi.fn(),
            hasLayer: vi.fn().mockReturnValue(true),
            on: vi.fn(),
            off: vi.fn(),
        };

        // Mock GeoLeaf namespace
        G.GeoLeaf = {
            Log: {
                debug: vi.fn(),
                info: vi.fn(),
                warn: vi.fn(),
                error: vi.fn(),
            },
            CONSTANTS: {},
            Core: {
                getMap: vi.fn().mockReturnValue(mockMap),
            },
            Config: {
                get: vi.fn().mockReturnValue(null),
            },
            Baselayers: {
                getBaseLayers: vi.fn().mockReturnValue({
                    street: { label: "Street" },
                    satellite: { label: "Satellite" },
                }),
            },
            _LayerManagerControl: {
                create: vi.fn().mockReturnValue(mockControl),
            },
        };

        vi.resetModules();
        const lmModule = await import("../../../src/api/geoleaf.layer-manager.ts");

        Legend = lmModule.LayerManager;
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe("init()", () => {
        it("should initialize with map", () => {
            const result = Legend.init({ map: mockMap });

            expect(result).toBeDefined();
        });

        it("should get map from Core if not provided", () => {
            Legend.init({});

            expect(G.GeoLeaf.Core.getMap).toHaveBeenCalled();
        });

        it("should return null if no map available", () => {
            G.GeoLeaf.Core.getMap = vi.fn().mockReturnValue(null);

            const result = Legend.init({});

            expect(result).toBeNull();
            expect(G.GeoLeaf.Log.error).toHaveBeenCalled();
        });

        it("should return null if _LayerManagerControl not available", () => {
            G.GeoLeaf._LayerManagerControl = undefined as never;

            const result = Legend.init({ map: mockMap });

            expect(result).toBeNull();
        });

        it("should accept custom position", () => {
            Legend.init({ map: mockMap, position: "topleft" });

            expect(Legend._options.position).toBe("topleft");
        });

        it("should accept custom title", () => {
            Legend.init({ map: mockMap, title: "My Legend" });

            expect(Legend._options.title).toBe("My Legend");
        });

        it("should accept collapsible option", () => {
            Legend.init({ map: mockMap, collapsible: false });

            expect(Legend._options.collapsible).toBe(false);
        });

        it("should accept sections array", () => {
            const sections = [{ id: "test", label: "Test Section", items: [] }];

            Legend.init({ map: mockMap, sections });

            expect(Legend._options.sections).toContainEqual(
                expect.objectContaining({ id: "test" })
            );
        });
    });

    describe("Default options", () => {
        it("should have default position", () => {
            expect(Legend._options.position).toBe("bottomright");
        });

        // The title was hardcoded to « Gestionnaire de layers », franglais
        // VISIBLE on screen. It now goes through `ui.layer_manager.title`,
        // whose FR default is « Gestionnaire de couches ». The panel becomes
        // translatable in passing (the neighbouring `ui.layer_manager.*` keys
        // already existed).
        //
        // It is resolved when the control is BUILT, not at import: resolved at
        // import, it was frozen in the default language before any profile or
        // host had set one (`__tests__/i18n/labels-resolved-at-init.test.ts`).
        it("should resolve its default title through i18n — at init, not at import", () => {
            expect(Legend._options.title).toBeUndefined();
            Legend.init({ map: mockMap });
            expect(G.GeoLeaf._LayerManagerControl.create).toHaveBeenCalledWith(
                expect.objectContaining({ title: "Gestionnaire de couches" })
            );
        });

        it("should be collapsible by default", () => {
            expect(Legend._options.collapsible).toBe(true);
        });

        it("should not be collapsed by default", () => {
            expect(Legend._options.collapsed).toBe(false);
        });

        it("should have empty sections array by default", () => {
            expect(Legend._options.sections).toEqual([]);
        });
    });

    // ⚠️ This block was titled `removeSection()` — a member existing on NO
    // surface and in no source. It called none of it anyway: it exercises
    // `init()` with sections. The title is corrected to what it does; the
    // test itself was valid.
    describe("init() — avec des sections déclarées", () => {
        beforeEach(() => {
            Legend.init({
                map: mockMap,
                sections: [
                    { id: "section1", label: "Section 1", items: [] },
                    { id: "section2", label: "Section 2", items: [] },
                ],
            });
        });

        it("should have initialized sections", () => {
            expect(Legend._options.sections.length).toBeGreaterThan(0);
        });
    });

    describe("sections access", () => {
        beforeEach(() => {
            Legend.init({
                map: mockMap,
                sections: [{ id: "test", label: "Test", items: [] }],
            });
        });

        it("should have sections in options", () => {
            expect(Legend._options.sections).toBeDefined();
            expect(Array.isArray(Legend._options.sections)).toBe(true);
        });

        it("should find section via array methods", () => {
            const section = Legend._options.sections.find((s) => s.id === "test");
            expect(section).toBeDefined();
        });
    });

    describe("internal state", () => {
        beforeEach(() => {
            Legend.init({ map: mockMap });
        });

        it("should have _map reference", () => {
            expect(Legend._map).toBe(mockMap);
        });

        it("should have collapsed option", () => {
            expect(typeof Legend._options.collapsed).toBe("boolean");
        });
    });

    describe("_mergeOptions()", () => {
        it("should merge options objects", () => {
            const defaults = { a: 1, b: 2 };
            const overrides = { b: 3, c: 4 };

            const result = Legend._mergeOptions(defaults, overrides);

            expect(result.a).toBe(1);
            expect(result.b).toBe(3);
            expect(result.c).toBe(4);
        });
    });

    describe("Auto-population", () => {
        it("should auto-populate basemap section from Baselayers", () => {
            Legend.init({
                map: mockMap,
                sections: [{ id: "basemap", label: "Basemaps", items: [] }],
            });

            const basemapSection = Legend._options.sections.find((s) => s.id === "basemap");
            expect((basemapSection as LMSection).items.length).toBeGreaterThan(0);
        });
    });

    describe("legendConfig integration", () => {
        it('should load sections from Config.get("legendConfig")', () => {
            G.GeoLeaf.Config.get = vi.fn((key: string) => {
                if (key === "layerManagerConfig") {
                    return {
                        title: "Custom Legend",
                        sections: [{ id: "custom", label: "Custom Section", order: 1 }],
                    };
                }
                return null;
            });

            Legend.init({ map: mockMap });

            expect(Legend._options.title).toBe("Custom Legend");
        });
    });
});
