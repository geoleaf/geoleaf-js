/**
 */
/* theme-applier/visibility */

import { describe, it, expect, vi, beforeEach } from "vitest";

const mockResetUserOverride = vi.hoisted(() => vi.fn());
const mockSetVisibility = vi.hoisted(() => vi.fn());
const mockGetLayers = vi.hoisted(() => vi.fn((): unknown => []));
/** A layer entry as the state holds it — only `currentStyle.scaleConfig` is read here. */
type LayerEntry = { [key: string]: unknown; currentStyle?: { scaleConfig?: unknown } };
const mockLayersMap = new Map<string, LayerEntry>();
const mockScheduleLayerConfig = vi.fn(() => Promise.resolve());
const mockLoadLayerFromProfile = vi.fn((): Promise<unknown> => Promise.resolve(null));

vi.mock("../../src/utils/log/index.js", () => ({
    Log: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
vi.mock("../../src/kernel/config/config-primitives.js", () => ({
    Config: { getActiveProfile: () => null },
}));
vi.mock("../../src/kernel/shared/geojson-state.js", () => ({
    GeoJSONShared: {
        state: {
            get layers() {
                return mockLayersMap;
            },
        },
        getLayers: mockGetLayers,
    },
}));
vi.mock("../../src/kernel/shared/layer-visibility-state.js", () => ({
    LayerVisibilityManager: {
        resetUserOverride: mockResetUserOverride,
        setVisibility: mockSetVisibility,
        VisibilitySource: { THEME: "theme" },
        getVisibilityState: () => ({ current: true }),
    },
}));
vi.mock("../../src/kernel/geojson/layers/style.js", () => ({
    LayerManagerStyle: { setLayerStyle: vi.fn() },
}));
vi.mock("../../src/utils/loaders/style-loader.js", () => ({
    StyleLoader: { loadAndValidateStyle: vi.fn() },
}));
// Labels + button manager are consumed via the runtime global (getGeoLeaf),
// not a static import (S4 in-core capability decoupling) — mock the global seam.
const labelsMocks = vi.hoisted(() => ({
    Labels: { disableLabels: vi.fn(), initializeLayerLabels: vi.fn() },
    LabelButtonManager: { syncImmediate: vi.fn() },
}));
vi.mock("../../src/utils/general/geoleaf-global.js", () => ({
    getGeoLeaf: () => ({
        Labels: labelsMocks.Labels,
        _LabelButtonManager: labelsMocks.LabelButtonManager,
    }),
    // ⚠️ PARTIAL mock: `capabilities/legend/legend.ts` also imports
    // `ensureGeoLeaf`, which the `require()` shim returned `undefined`
    // silently. The native mocker refuses an undeclared export. Declared
    // with its de-facto value — no test in the file calls it.
    ensureGeoLeaf: undefined,
}));
vi.mock("../../src/api/geoleaf.layer-manager.js", () => ({
    LayerManager: { refresh: vi.fn() },
}));
vi.mock("../../src/kernel/layer-manager/style-selector.js", () => ({
    StyleSelector: { setCurrentStyle: vi.fn() },
}));
// Records what the layer entry carried at the moment the range was re-pushed:
// the re-push reads `currentStyle.scaleConfig`, so it must run AFTER the full
// style document is restored, not on the flat paint `setLayerStyle` leaves.
const zoomRangeSeen = vi.hoisted((): Array<[string, unknown]> => []);
const mockSyncLayerZoomRange = vi.hoisted(() =>
    vi.fn((layerId: string) => {
        zoomRangeSeen.push([layerId, mockLayersMap.get(layerId)?.currentStyle?.scaleConfig]);
        return true;
    })
);
vi.mock("../../src/kernel/geojson/layers/zoom-range-sync.js", () => ({
    syncLayerZoomRange: mockSyncLayerZoomRange,
}));
const mockReconcileStyleFields = vi.hoisted(() => vi.fn());
vi.mock("../../src/kernel/geojson/field-reconciliation.js", () => ({
    reconcileStyleFields: mockReconcileStyleFields,
}));
import { ThemeApplierVisibility as TA } from "../../src/kernel/themes/theme-applier/visibility.js";
import { StyleLoader } from "../../src/utils/loaders/style-loader.js";
import { LayerManagerStyle } from "../../src/kernel/geojson/layers/style.js";

describe("theme-applier/visibility", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockLayersMap.clear();
        TA._scheduleLayerConfig = mockScheduleLayerConfig;
        TA._loadLayerFromProfile = mockLoadLayerFromProfile;
        TA._updateStyleSelector = vi.fn();
        TA._loadLegendForStyle = vi.fn();
    });

    describe("_hideAllLayers", () => {
        it("resets the user override of each layer and hides it", () => {
            const map = new Map([
                ["layer-1", {}],
                ["layer-2", {}],
            ]);
            mockGetLayers.mockReturnValue(map);
            TA._hideAllLayers();
            expect(mockResetUserOverride).toHaveBeenCalledWith("layer-1");
            expect(mockResetUserOverride).toHaveBeenCalledWith("layer-2");
            expect(mockSetVisibility).toHaveBeenCalledWith("layer-1", false, "theme");
            expect(mockSetVisibility).toHaveBeenCalledWith("layer-2", false, "theme");
        });

        // A technical layer with no row in the layer manager was switched off by the first
        // theme that did not list it, and nothing could switch it back on.
        it("leaves a `themeable: false` layer alone, and still hides an ordinary one", () => {
            mockGetLayers.mockReturnValue(
                new Map([
                    ["technical", { config: { themeable: false, showInLayerManager: false } }],
                    ["ordinary", { config: {} }],
                ])
            );
            TA._hideAllLayers();
            expect(mockSetVisibility).not.toHaveBeenCalledWith("technical", false, "theme");
            expect(mockResetUserOverride).not.toHaveBeenCalledWith("technical");
            expect(mockSetVisibility).toHaveBeenCalledWith("ordinary", false, "theme");
        });
    });

    describe("_applyLayerConfig", () => {
        it("resolves when layerConfig has no id", async () => {
            const spy = vi.spyOn(TA, "_setLayerVisibilityAndStyle");
            await expect(TA._applyLayerConfig({})).resolves.toBeUndefined();
            await expect(TA._applyLayerConfig(null as never)).resolves.toBeUndefined();
            expect(spy).not.toHaveBeenCalled();
            spy.mockRestore();
        });

        it("changes nothing on a `themeable: false` layer a theme lists", async () => {
            mockLayersMap.set("technical", { config: { themeable: false } });
            const setLayerSpy = vi
                .spyOn(TA, "_setLayerVisibilityAndStyle")
                .mockResolvedValue(undefined);
            await TA._applyLayerConfig({ id: "technical", visible: false, style: "other" });
            expect(setLayerSpy).not.toHaveBeenCalled();
            setLayerSpy.mockRestore();
        });

        // 🛑 Not loaded yet, and declared `themeable: false` by the profile: a theme listing it
        // neither loads it nor schedules its visibility for when something else loads it.
        it("neither loads nor schedules a `themeable: false` layer that is not loaded yet", async () => {
            TA._isDeclaredUnthemeable = vi.fn((id: string) => id === "technical");
            await TA._applyLayerConfig({ id: "technical", visible: true, style: "other" });
            expect(mockLoadLayerFromProfile).not.toHaveBeenCalled();
            expect(mockScheduleLayerConfig).not.toHaveBeenCalled();
            Reflect.deleteProperty(TA, "_isDeclaredUnthemeable");
        });

        it("calls _setLayerVisibilityAndStyle when layer exists in state", async () => {
            mockLayersMap.set("layer-a", { config: {} });
            const setLayerSpy = vi
                .spyOn(TA, "_setLayerVisibilityAndStyle")
                .mockResolvedValue(undefined);
            await TA._applyLayerConfig({ id: "layer-a", visible: true, style: "default" });
            expect(setLayerSpy).toHaveBeenCalledWith("layer-a", true, "default");
            setLayerSpy.mockRestore();
        });

        it("hides a layer that lands after a theme that does not show it was applied", async () => {
            mockLoadLayerFromProfile.mockResolvedValueOnce({ id: "late" });
            const setLayerSpy = vi
                .spyOn(TA, "_setLayerVisibilityAndStyle")
                .mockResolvedValue(undefined);
            TA._wantedLayerIds = new Set(["late"]);
            const landing = TA._applyLayerConfig({ id: "late", visible: true, style: "default" });
            TA._wantedLayerIds = new Set(["other"]);
            await landing;
            expect(setLayerSpy).toHaveBeenCalledWith("late", false, "default");
            delete TA._wantedLayerIds;
            setLayerSpy.mockRestore();
        });

        it("calls _loadLayerFromProfile then _scheduleLayerConfig when layer not in state", async () => {
            mockLoadLayerFromProfile.mockResolvedValue(null);
            await TA._applyLayerConfig({ id: "missing-layer", visible: false });
            expect(mockLoadLayerFromProfile).toHaveBeenCalledWith("missing-layer");
            expect(mockScheduleLayerConfig).toHaveBeenCalledWith("missing-layer", false, undefined);
        });

        it("calls _setLayerVisibilityAndStyle when _loadLayerFromProfile returns a layer", async () => {
            mockLoadLayerFromProfile.mockResolvedValueOnce({});
            const setLayerSpy = vi
                .spyOn(TA, "_setLayerVisibilityAndStyle")
                .mockResolvedValue(undefined);
            await TA._applyLayerConfig({ id: "loaded-layer", visible: true });
            expect(setLayerSpy).toHaveBeenCalledWith("loaded-layer", true, undefined);
            setLayerSpy.mockRestore();
        });
    });

    describe("_setLayerVisibilityAndStyle", () => {
        it("resolves when layerData is missing", async () => {
            await TA._setLayerVisibilityAndStyle("nonexistent", true, "s1");
            expect(mockSetVisibility).not.toHaveBeenCalled();
        });

        it("sets visibility false and disables labels when visible is false", async () => {
            mockLayersMap.set("layer-hide", { config: { styles: { available: [] } } });
            await TA._setLayerVisibilityAndStyle("layer-hide", false, undefined);
            expect(mockSetVisibility).toHaveBeenCalledWith("layer-hide", false, "theme");
            expect(labelsMocks.Labels.disableLabels).toHaveBeenCalledWith("layer-hide");
            expect(labelsMocks.LabelButtonManager.syncImmediate).toHaveBeenCalledWith("layer-hide");
        });

        it("applies style when visible true and styleId exists", async () => {
            const cfg = {
                config: {
                    styles: {
                        available: [{ id: "default", file: "style.json" }],
                    },
                },
                _layerDirectory: "dir",
            };
            mockLayersMap.set("layer-style", cfg);
            // temporarily restore StyleLoader mock to a function
            StyleLoader.loadAndValidateStyle = vi
                .fn()
                .mockResolvedValue({ styleData: { id: "s" } });
            await TA._setLayerVisibilityAndStyle("layer-style", true, "default");
            expect(LayerManagerStyle.setLayerStyle).toHaveBeenCalled();
        });

        it("confronts the theme's style with the layer's data — its rules may test new fields", async () => {
            mockLayersMap.set("layer-style", {
                config: { styles: { available: [{ id: "default", file: "style.json" }] } },
                _layerDirectory: "dir",
            });
            const styleData = { id: "s", styleRules: [{ when: { field: "statut" } }] };
            StyleLoader.loadAndValidateStyle = vi.fn().mockResolvedValue({ styleData });
            await TA._setLayerVisibilityAndStyle("layer-style", true, "default");
            expect(mockReconcileStyleFields).toHaveBeenCalledWith("layer-style", styleData);
        });

        it("re-pushes the native zoom range of the restyled layer, from the theme's style document", async () => {
            mockLayersMap.set("layer-style", {
                config: { styles: { available: [{ id: "default", file: "style.json" }] } },
                _layerDirectory: "dir",
                currentStyle: { scaleConfig: { minScale: 17_500_000, maxScale: null } },
            });
            const scaleConfig = { minScale: 60_000_000, maxScale: null };
            StyleLoader.loadAndValidateStyle = vi
                .fn()
                .mockResolvedValue({ styleData: { id: "s", style: {}, scaleConfig } });
            zoomRangeSeen.length = 0;
            await TA._setLayerVisibilityAndStyle("layer-style", true, "default");
            expect(zoomRangeSeen).toEqual([["layer-style", scaleConfig]]);
        });
    });
});
