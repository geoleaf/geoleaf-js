/**
 * Deep branch-coverage tests for layer-manager-api.ts
 * Covers: init, _loadConfigSections, _autoPopulateBasemap, _autoPopulateSections,
 * _registerGeoJsonLayer, _updateContent, refresh (immediate/debounced),
 * _mergeOptions.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("../../src/utils/log/index.js", () => ({
    Log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock("../../src/kernel/layer-manager/layer-manager-helpers.js", () => ({
    _applyLayerManagerConfig: vi.fn(),
    _resolveBasemapDefs: vi.fn(() => ({})),
    _buildAutoBasemapSections: vi.fn(() => []),
    _createLayerEntry: vi.fn((id: string, opts: { label?: string }) => ({
        id,
        label: opts.label || id,
        type: "toggle",
    })),
    _resolveMap: vi.fn(() => null),
}));

import { LayerManager } from "../../src/kernel/layer-manager/layer-manager-api.js";
import * as helpers from "../../src/kernel/layer-manager/layer-manager-helpers.js";
import type { LMSection } from "../../src/kernel/layer-manager/layer-manager-helpers.js";

const _g = (typeof globalThis !== "undefined" ? globalThis : window) as typeof globalThis & {
    GeoLeaf: Record<string, unknown>;
};

describe("layer-manager-api — branch coverage", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        _g.GeoLeaf = _g.GeoLeaf || {};
        _g.GeoLeaf._LayerManagerControl = undefined;
        _g.GeoLeaf.Config = undefined;
        // Reset LayerManager state
        LayerManager._map = null;
        LayerManager._control = null;
        LayerManager._refreshTimeout = null;
        LayerManager._options = {
            position: "bottomright",
            title: "Gestionnaire de layers",
            collapsible: true,
            collapsed: false,
            sections: [],
        };
    });

    // ── init ──────────────────────────────────────────────────────────────
    it("init returns null when no map", () => {
        vi.mocked(helpers._resolveMap).mockReturnValue(null);
        expect(LayerManager.init()).toBeNull();
    });

    it("init returns null when no _LayerManagerControl module", () => {
        vi.mocked(helpers._resolveMap).mockReturnValue({});
        _g.GeoLeaf._LayerManagerControl = undefined;
        expect(LayerManager.init()).toBeNull();
    });

    it("init returns null when control creation fails", () => {
        vi.mocked(helpers._resolveMap).mockReturnValue({});
        _g.GeoLeaf._LayerManagerControl = { create: vi.fn(() => null) };
        expect(LayerManager.init()).toBeNull();
    });

    it("init returns control when all ok", () => {
        const mockControl = { addTo: vi.fn(), updateSections: vi.fn(), refresh: vi.fn() };
        vi.mocked(helpers._resolveMap).mockReturnValue({});
        _g.GeoLeaf._LayerManagerControl = { create: vi.fn(() => mockControl) };
        const result = LayerManager.init();
        expect(result).toBe(mockControl);
        expect(mockControl.addTo).toHaveBeenCalled();
    });

    // ── _loadConfigSections ──────────────────────────────────────────────
    it("_loadConfigSections skips when no Config", () => {
        _g.GeoLeaf.Config = undefined;
        LayerManager._loadConfigSections();
        expect(helpers._applyLayerManagerConfig).not.toHaveBeenCalled();
    });

    it("_loadConfigSections applies config when available", () => {
        _g.GeoLeaf.Config = { get: vi.fn(() => ({ title: "Custom" })) };
        _g.GeoLeaf.Log = { debug: vi.fn() };
        LayerManager._loadConfigSections();
        expect(helpers._applyLayerManagerConfig).toHaveBeenCalled();
    });

    it("_loadConfigSections skips when Config.get returns null", () => {
        _g.GeoLeaf.Config = { get: vi.fn(() => null) };
        LayerManager._loadConfigSections();
        expect(helpers._applyLayerManagerConfig).not.toHaveBeenCalled();
    });

    // ── _autoPopulateBasemap ─────────────────────────────────────────────
    it("_autoPopulateBasemap fills empty basemap section", () => {
        LayerManager._options.sections = [{ id: "basemap", items: [] }];
        vi.mocked(helpers._resolveBasemapDefs).mockReturnValue({
            osm: { id: "osm", label: "OpenStreetMap" },
        });
        LayerManager._autoPopulateBasemap();
        expect((LayerManager._options.sections[0] as LMSection).items.length).toBe(1);
    });

    it("_autoPopulateBasemap skips when basemap has items", () => {
        LayerManager._options.sections = [{ id: "basemap", items: [{ id: "existing" }] }];
        LayerManager._autoPopulateBasemap();
        expect((LayerManager._options.sections[0] as LMSection).items.length).toBe(1);
    });

    it("_autoPopulateBasemap skips when no basemap section", () => {
        LayerManager._options.sections = [{ id: "other", items: [] }];
        LayerManager._autoPopulateBasemap();
    });

    it("_autoPopulateBasemap skips when sections not array", () => {
        LayerManager._options.sections = null as never;
        LayerManager._autoPopulateBasemap();
    });

    it("_autoPopulateBasemap handles error in _resolveBasemapDefs", () => {
        LayerManager._options.sections = [{ id: "basemap", items: [] }];
        vi.mocked(helpers._resolveBasemapDefs).mockImplementation(() => {
            throw new Error("fail");
        });
        LayerManager._autoPopulateBasemap(); // Should not throw
    });

    // ── _autoPopulateSections ────────────────────────────────────────────
    it("_autoPopulateSections skips when sections exist", () => {
        LayerManager._options.sections = [{ id: "x" }] as never;
        LayerManager._autoPopulateSections();
        expect(helpers._buildAutoBasemapSections).not.toHaveBeenCalled();
    });

    it("_autoPopulateSections auto-populates from Baselayers", () => {
        LayerManager._options.sections = [];
        vi.mocked(helpers._buildAutoBasemapSections).mockReturnValue([{ id: "auto", items: [] }]);
        LayerManager._autoPopulateSections();
        expect(LayerManager._options.sections.length).toBe(1);
    });

    it("_autoPopulateSections warns when no auto-sections", () => {
        LayerManager._options.sections = [];
        vi.mocked(helpers._buildAutoBasemapSections).mockReturnValue([]);
        LayerManager._autoPopulateSections();
    });

    it("_autoPopulateSections handles exception in _buildAutoBasemapSections", () => {
        LayerManager._options.sections = [];
        vi.mocked(helpers._buildAutoBasemapSections).mockImplementation(() => {
            throw new Error("boom");
        });
        LayerManager._autoPopulateSections(); // Should not throw
    });

    // ── _registerGeoJsonLayer ────────────────────────────────────────────
    it("_registerGeoJsonLayer creates new section", () => {
        LayerManager._options.sections = [];
        LayerManager._control = { updateSections: vi.fn() } as never;
        LayerManager._registerGeoJsonLayer("lyr1", { label: "Layer 1" });
        expect(LayerManager._options.sections.length).toBe(1);
        expect((LayerManager._options.sections[0] as LMSection).id).toBe("geojson-default");
    });

    it("🛑 _registerGeoJsonLayer keeps the section sorted by descending zIndex", () => {
        // Each batch of layers was sorted before registration, but the section only appended:
        // batches, and a layer created later, landed out of order in the Layers panel.
        LayerManager._options.sections = [];
        LayerManager._control = { updateSections: vi.fn() } as never;
        LayerManager._registerGeoJsonLayer("bas", { layerManagerId: "s", zIndex: 40 });
        LayerManager._registerGeoJsonLayer("haut", { layerManagerId: "s", zIndex: 97 });
        LayerManager._registerGeoJsonLayer("milieu", { layerManagerId: "s", zIndex: 75 });
        LayerManager._registerGeoJsonLayer("sans", { layerManagerId: "s" });
        expect((LayerManager._options.sections[0] as LMSection).items.map((i) => i.id)).toEqual([
            "haut",
            "milieu",
            "bas",
            "sans",
        ]);
    });

    it("🛑 a later registration that knows the zIndex updates the entry and re-sorts", () => {
        // A layer listed from the profile before its config file was read entered at rank 0;
        // registered again once loaded, with its real rank, it was left where it was.
        LayerManager._options.sections = [];
        LayerManager._control = { updateSections: vi.fn() } as never;
        LayerManager._registerGeoJsonLayer("a", { layerManagerId: "s", zIndex: 50 });
        LayerManager._registerGeoJsonLayer("tard", { layerManagerId: "s" });
        LayerManager._registerGeoJsonLayer("tard", { layerManagerId: "s", zIndex: 97 });
        expect((LayerManager._options.sections[0] as LMSection).items.map((i) => i.id)).toEqual([
            "tard",
            "a",
        ]);
    });

    it("_registerGeoJsonLayer uses layerManagerId option", () => {
        LayerManager._options.sections = [];
        LayerManager._control = { updateSections: vi.fn() } as never;
        LayerManager._registerGeoJsonLayer("lyr1", { layerManagerId: "custom" });
        expect((LayerManager._options.sections[0] as LMSection).id).toBe("custom");
    });

    it("_registerGeoJsonLayer uses legendSection fallback", () => {
        LayerManager._options.sections = [];
        LayerManager._control = { updateSections: vi.fn() } as never;
        LayerManager._registerGeoJsonLayer("lyr1", { legendSection: "legSec" });
        expect((LayerManager._options.sections[0] as LMSection).id).toBe("legSec");
    });

    it("_registerGeoJsonLayer does not add duplicate item", () => {
        LayerManager._options.sections = [{ id: "geojson-default", items: [{ id: "lyr1" }] }];
        LayerManager._control = { updateSections: vi.fn() } as never;
        LayerManager._registerGeoJsonLayer("lyr1", {});
        expect((LayerManager._options.sections[0] as LMSection).items.length).toBe(1);
    });

    it("_registerGeoJsonLayer initialises sections array if null", () => {
        LayerManager._options.sections = null as never;
        LayerManager._control = { updateSections: vi.fn() } as never;
        LayerManager._registerGeoJsonLayer("lyr1", {});
        expect(Array.isArray(LayerManager._options.sections)).toBe(true);
    });

    // ── _unregisterGeoJsonLayer ──────────────────────────────────────────
    it("_updateContent delegates to control.updateSections", () => {
        const updateFn = vi.fn();
        LayerManager._control = { updateSections: updateFn } as never;
        LayerManager._options.sections = [{ id: "x" }] as never;
        LayerManager._updateContent();
        expect(updateFn).toHaveBeenCalledWith([{ id: "x" }]);
    });

    it("_updateContent does nothing when no control", () => {
        LayerManager._control = null;
        LayerManager._updateContent(); // Should not throw
    });

    // ── refresh ──────────────────────────────────────────────────────────
    it("refresh immediate mode calls control.refresh", () => {
        const refreshFn = vi.fn();
        LayerManager._control = { refresh: refreshFn } as never;
        LayerManager.refresh(true);
        expect(refreshFn).toHaveBeenCalled();
    });

    it("refresh debounced mode schedules timeout", () => {
        const refreshFn = vi.fn();
        LayerManager._control = { refresh: refreshFn } as never;
        LayerManager.refresh();
        // Debounced — not called immediately
        expect(refreshFn).not.toHaveBeenCalled();
        expect(LayerManager._refreshTimeout).not.toBeNull();
        clearTimeout(LayerManager._refreshTimeout as ReturnType<typeof setTimeout>);
        LayerManager._refreshTimeout = null;
    });

    it("refresh does nothing when no control", () => {
        LayerManager._control = null;
        LayerManager.refresh(); // Should not throw
    });

    it("refresh immediate cancels pending debounce", () => {
        const refreshFn = vi.fn();
        LayerManager._control = { refresh: refreshFn } as never;
        LayerManager._refreshTimeout = setTimeout(() => {}, 1000);
        LayerManager.refresh(true);
        expect(refreshFn).toHaveBeenCalledTimes(1);
    });

    // ── _mergeOptions ────────────────────────────────────────────────────
    it("_mergeOptions shallow merges simple values", () => {
        const result = LayerManager._mergeOptions({ a: 1 }, { b: 2 });
        expect(result).toEqual({ a: 1, b: 2 });
    });

    it("_mergeOptions deep merges objects one level", () => {
        const result = LayerManager._mergeOptions(
            { nested: { a: 1, b: 2 } },
            { nested: { b: 3, c: 4 } }
        );
        expect(result.nested).toEqual({ a: 1, b: 3, c: 4 });
    });

    it("_mergeOptions overwrites arrays", () => {
        const result = LayerManager._mergeOptions({ arr: [1, 2] }, { arr: [3] });
        expect(result.arr).toEqual([3]);
    });

    it("_mergeOptions handles null override", () => {
        const result = LayerManager._mergeOptions({ a: 1 }, null as never);
        expect(result).toEqual({ a: 1 });
    });

    it("_mergeOptions handles null base", () => {
        const result = LayerManager._mergeOptions(null as never, { a: 1 });
        expect(result).toEqual({ a: 1 });
    });
});
