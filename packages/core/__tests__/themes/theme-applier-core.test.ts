/**
 */
/* theme-applier/core */

import { describe, it, expect, vi, beforeEach } from "vitest";

const mockShowLoading = vi.hoisted(() => vi.fn());
const mockHideLoading = vi.hoisted(() => vi.fn());
const mockRefresh = vi.hoisted(() => vi.fn());

vi.mock("../../src/kernel/config/config-primitives.js", () => ({
    Config: { Profile: { getActiveProfileConfig: vi.fn(() => ({ performance: {} })) } },
}));
vi.mock("../../src/api/geoleaf.legend.js", () => ({
    Legend: {
        showLoadingOverlay: mockShowLoading,
        hideLoadingOverlay: mockHideLoading,
    },
}));
vi.mock("../../src/api/geoleaf.layer-manager.js", () => ({
    LayerManager: { refresh: mockRefresh },
}));
vi.mock("../../src/kernel/geojson/core.js", () => ({ GeoJSONCore: {} }));

const notify = vi.hoisted(() => vi.fn());
vi.mock("../../src/utils/notify/notify.primitive.js", () => ({ notifyPrimitive: { notify } }));

import { GeoJSONShared } from "../../src/kernel/shared/geojson-state.js";
import { recordLayerLoad } from "../../src/kernel/geojson/loader/load-failures.js";
import { ThemeApplierCore } from "../../src/kernel/themes/theme-applier/core.js";

describe("theme-applier/core", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        ThemeApplierCore._currentThemeId = null;
        ThemeApplierCore._hideAllLayers = vi.fn();
        ThemeApplierCore._applyLayerConfig = vi.fn(() => Promise.resolve());
        ThemeApplierCore._syncLegendVisibility = vi.fn();
    });

    describe("ThemeApplierCore export", () => {
        it("exports applyTheme and getCurrentThemeId", () => {
            expect(ThemeApplierCore.applyTheme).toBeDefined();
            expect(ThemeApplierCore.getCurrentThemeId).toBeDefined();
        });
    });

    describe("getCurrentThemeId", () => {
        it("returns null initially", () => {
            expect(ThemeApplierCore.getCurrentThemeId()).toBeNull();
        });
    });

    describe("applyTheme", () => {
        it("rejects when theme is null or missing id", async () => {
            await expect(ThemeApplierCore.applyTheme(null as never)).rejects.toThrow(
                "Invalid theme"
            );
            await expect(ThemeApplierCore.applyTheme({} as never)).rejects.toThrow("Invalid theme");
            await expect(ThemeApplierCore.applyTheme({ id: "" })).rejects.toThrow("Invalid theme");
        });

        it("calls Legend.showLoadingOverlay and hideLoadingOverlay", async () => {
            const theme = { id: "test-theme", name: "Test", layers: [] };
            await ThemeApplierCore.applyTheme(theme);
            expect(mockShowLoading).toHaveBeenCalled();
            expect(mockHideLoading).toHaveBeenCalled();
        });

        it("calls _hideAllLayers and sets _currentThemeId on success", async () => {
            const theme = { id: "my-theme", name: "My Theme", layers: [] };
            await ThemeApplierCore.applyTheme(theme);
            expect(ThemeApplierCore._hideAllLayers).toHaveBeenCalled();
            expect(ThemeApplierCore.getCurrentThemeId()).toBe("my-theme");
        });

        it("dispatches geoleaf:theme:applying and geoleaf:theme:applied", async () => {
            const applying = vi.fn();
            const applied = vi.fn();
            document.addEventListener("geoleaf:theme:applying", applying);
            document.addEventListener("geoleaf:theme:applied", applied);
            await ThemeApplierCore.applyTheme({ id: "evt", layers: [] });
            expect(applying).toHaveBeenCalled();
            expect(applied).toHaveBeenCalled();
            document.removeEventListener("geoleaf:theme:applying", applying);
            document.removeEventListener("geoleaf:theme:applied", applied);
        });

        it("does not count a layer that holds nothing to draw yet", async () => {
            const applied = vi.fn();
            const listen = (event: Event) => applied((event as CustomEvent).detail);
            document.addEventListener("geoleaf:theme:applied", listen);
            const hold = (id: string, entry: object) =>
                GeoJSONShared.state.layers.set(id, { config: {}, ...entry } as never);
            hold("sites", { features: [{}] });
            hold("computed", { features: [] });
            hold("tiles", { features: [], isVectorTile: true });
            hold("drawn-by-a-plugin", { features: [], config: { plugin: "x" } });
            const layers = [...GeoJSONShared.state.layers.keys()].map((id) => ({ id }));
            await ThemeApplierCore.applyTheme({ id: "t", layers });
            document.removeEventListener("geoleaf:theme:applied", listen);
            GeoJSONShared.state.layers.clear();
            expect(applied.mock.calls[0]?.[0]).toMatchObject({
                layerCount: 3,
                totalLayersInTheme: 4,
            });
        });

        it("counts the layers it shows, and tells when it has just named the others", async () => {
            const applied = vi.fn();
            const listen = (event: Event) => applied((event as CustomEvent).detail);
            document.addEventListener("geoleaf:theme:applied", listen);
            recordLayerLoad("lost", "Lost", false);
            const theme = { id: "t", layers: [{ id: "kept" }, { id: "lost" }] };
            await ThemeApplierCore.applyTheme(theme);
            await ThemeApplierCore.applyTheme(theme, { quiet: true });
            document.removeEventListener("geoleaf:theme:applied", listen);
            recordLayerLoad("lost", "Lost", true);
            expect(notify).toHaveBeenCalledTimes(1);
            expect(applied.mock.calls.map(([detail]) => detail)).toMatchObject([
                { layerCount: 1, failuresSaid: true, quiet: false },
                { layerCount: 1, failuresSaid: false, quiet: true },
            ]);
        });
    });
});
