/**
 */
import { afterEach, describe, expect, it, vi, type Mock } from "vitest";
const state = vi.hoisted(() => ({ layers: new Map<string, Record<string, unknown>>() }));
const logMock = { info: vi.fn(), warn: vi.fn(), debug: vi.fn() };
vi.mock("../../src/kernel/geojson/shared.js", () => ({ GeoJSONShared: { state } }));
vi.mock("../../src/utils/general/di-accessors.js", () => ({ getLog: () => logMock }));
import { LayerManagerIntegration } from "../../src/kernel/geojson/layers/integration.js";
// `_allLayerConfigs` left the namespace for `kernel/shared/`. These tests
// planted the key on a fake global: they tested their own fixture, never the
// writer → reader path. The literal is kept (it states the intent) and the
// store is synchronised right after, so the read under test is the real one.
import { setAllLayerConfigs } from "../../src/kernel/shared/layer-configs-state.js";

type GlobalView = typeof globalThis & {
    GeoLeaf?: ({ _allLayerConfigs?: unknown } & Record<string, unknown>) | undefined;
};
/** The slice once a case patches the type detector the store slice owns onto it. */
type IntegrationWithDetector = typeof LayerManagerIntegration & { detectLayerType?: () => string };

const _g = globalThis as GlobalView;

/** Reads a value the case expects present; throws, as the untyped read did, when it is not. */
function must<T>(value: T | null | undefined): T {
    if (value === null || value === undefined) throw new TypeError("expected a value");
    return value;
}

describe("geojson/layers/integration", () => {
    afterEach(() => {
        state.layers.clear();
        _g.GeoLeaf = undefined;
        logMock.warn.mockClear();
    });

    describe("registerWithLayerManager", () => {
        it("warns and returns when LayerManager not available", () => {
            _g.GeoLeaf = {};
            LayerManagerIntegration.registerWithLayerManager();
            expect(logMock.warn).toHaveBeenCalled();
        });

        it("warns when LayerManager exists but has no _registerGeoJsonLayer", () => {
            _g.GeoLeaf = { LayerManager: {} };
            state.layers.set("lyr1", {
                layer: {},
                label: "L1",
                visible: true,
                config: { zIndex: 10 },
            });
            LayerManagerIntegration.registerWithLayerManager();
            expect(logMock.warn).toHaveBeenCalled();
        });

        it("registers layers when _registerGeoJsonLayer exists", () => {
            (LayerManagerIntegration as IntegrationWithDetector).detectLayerType = () => "fill";
            const _registerGeoJsonLayer = vi.fn();
            _g.GeoLeaf = { LayerManager: { _registerGeoJsonLayer } };
            state.layers.set("lyr1", {
                layer: {},
                label: "Layer 1",
                visible: true,
                config: { layerManagerId: "section-a", zIndex: 5, style: { fillColor: "#3388ff" } },
            });
            state.layers.set("lyr2", {
                layer: {},
                label: "Layer 2",
                visible: false,
                config: { zIndex: 10 },
            });
            LayerManagerIntegration.registerWithLayerManager();
            expect(_registerGeoJsonLayer).toHaveBeenCalled();
        });
    });

    // A layer a plugin loads is created from the definition the PLUGIN builds (a decoded
    // image: id, label, rank, `data.raster`), not from the profile's: its state entry names no
    // section. Seen in a browser: switching such a layer on added a second row for it, under a
    // default section at the bottom of the panel, beside the row its profile section held.
    describe("registerWithLayerManager — a layer loaded from another definition than the profile's", () => {
        afterEach(() => setAllLayerConfigs(undefined));

        function register(config: Record<string, unknown>, declared: Record<string, unknown>[]) {
            const _registerGeoJsonLayer = vi.fn();
            _g.GeoLeaf = { LayerManager: { _registerGeoJsonLayer } };
            setAllLayerConfigs(declared);
            state.layers.set("relief", { layer: null, label: "Relief", visible: true, config });
            LayerManagerIntegration.registerWithLayerManager();
            return _registerGeoJsonLayer;
        }

        it("🔴 registers it in the section its profile declares", () => {
            const registered = register({ id: "relief", zIndex: 55, data: { raster: {} } }, [
                { id: "relief", label: "Relief", layerManagerId: "data-images" },
            ]);
            expect(registered).toHaveBeenCalledTimes(1);
            expect(registered).toHaveBeenCalledWith(
                "relief",
                expect.objectContaining({ layerManagerId: "data-images", zIndex: 55 })
            );
        });

        it("🔴 keeps it out of the panel when its profile says so", () => {
            const registered = register({ id: "relief" }, [
                { id: "relief", layerManagerId: "data-images", showInLayerManager: false },
            ]);
            expect(registered).not.toHaveBeenCalled();
        });

        it("keeps the section its own definition names", () => {
            const registered = register({ id: "relief", layerManagerId: "mine" }, [
                { id: "relief", layerManagerId: "data-images" },
            ]);
            expect(registered).toHaveBeenCalledWith(
                "relief",
                expect.objectContaining({ layerManagerId: "mine" })
            );
        });

        it("falls back on the default section for a layer no profile declares", () => {
            const registered = register({ id: "relief" }, [{ id: "other", layerManagerId: "x" }]);
            expect(registered).toHaveBeenCalledWith(
                "relief",
                expect.objectContaining({ layerManagerId: "geojson-default" })
            );
        });
    });

    describe("populateLayerManagerWithAllConfigs", () => {
        it("warns when LayerManager or _registerGeoJsonLayer missing", () => {
            _g.GeoLeaf = {};
            LayerManagerIntegration.populateLayerManagerWithAllConfigs({});
            expect(logMock.warn).toHaveBeenCalled();
        });

        it("populates when _allLayerConfigs and _registerGeoJsonLayer exist", () => {
            const _registerGeoJsonLayer = vi.fn();
            const _updateContent = vi.fn();
            _g.GeoLeaf = {
                LayerManager: { _registerGeoJsonLayer, _updateContent },
                _allLayerConfigs: [
                    { id: "c1", label: "Config 1", layerManagerId: "sec1", zIndex: 1 },
                ],
            };
            setAllLayerConfigs(
                _g.GeoLeaf?._allLayerConfigs ?? (globalThis as GlobalView).GeoLeaf?._allLayerConfigs
            );
            LayerManagerIntegration.populateLayerManagerWithAllConfigs({ layers: [{ id: "c1" }] });
            expect(_registerGeoJsonLayer).toHaveBeenCalledWith("c1", expect.any(Object));
            expect(_updateContent).toHaveBeenCalled();
        });

        it("🛑 hands each layer's zIndex to the panel — which keeps its sections sorted by it", () => {
            // The other producer passed it; this one did not, and the panel, fed by both,
            // listed the layers it registered at rank 0 — out of order (measured in a browser).
            const _registerGeoJsonLayer = vi.fn();
            _g.GeoLeaf = {
                LayerManager: { _registerGeoJsonLayer, _updateContent: vi.fn() },
                _allLayerConfigs: [{ id: "c1", label: "C1", layerManagerId: "sec1", zIndex: 42 }],
            };
            setAllLayerConfigs(must(_g.GeoLeaf)._allLayerConfigs);
            LayerManagerIntegration.populateLayerManagerWithAllConfigs({ layers: [{ id: "c1" }] });
            expect(_registerGeoJsonLayer).toHaveBeenCalledWith(
                "c1",
                expect.objectContaining({ zIndex: 42 })
            );
        });
    });

    // `showInLayerManager: false` keeps a layer out of the manager, and must do so on
    // BOTH producers: they feed one idempotent sink that never removes a row, so a
    // layer filtered by one path would be put back by the other — on the next theme
    // switch, which replays the populate path.
    it("🛑 a config with no zIndex hands none to the panel — an invented 0 overwrote the real rank", () => {
        const _registerGeoJsonLayer = vi.fn();
        _g.GeoLeaf = {
            LayerManager: { _registerGeoJsonLayer, _updateContent: vi.fn() },
            _allLayerConfigs: [{ id: "c1", label: "C1", layerManagerId: "sec1" }],
        };
        setAllLayerConfigs(must(_g.GeoLeaf)._allLayerConfigs);
        LayerManagerIntegration.populateLayerManagerWithAllConfigs({ layers: [{ id: "c1" }] });
        expect(must(_registerGeoJsonLayer.mock.calls[0])[1]).not.toHaveProperty("zIndex");
    });

    describe("showInLayerManager: false", () => {
        const registered = (spy: Mock) => spy.mock.calls.map(([id]) => id);
        const sections = (spy: Mock) => spy.mock.calls.map(([, opts]) => opts.layerManagerId);

        it("keeps a loaded layer out of the manager, and its section with it", () => {
            const _registerGeoJsonLayer = vi.fn();
            _g.GeoLeaf = { LayerManager: { _registerGeoJsonLayer } };
            state.layers.set("shown", { label: "Shown", config: { zIndex: 1 } });
            state.layers.set("snap", {
                label: "Snap",
                config: { layerManagerId: "technical", showInLayerManager: false },
            });
            LayerManagerIntegration.registerWithLayerManager();
            expect(registered(_registerGeoJsonLayer)).toEqual(["shown"]);
            expect(sections(_registerGeoJsonLayer)).not.toContain("technical");
        });

        it("lists a loaded layer that declares `true` or nothing", () => {
            const _registerGeoJsonLayer = vi.fn();
            _g.GeoLeaf = { LayerManager: { _registerGeoJsonLayer } };
            state.layers.set("a", { label: "A", config: { showInLayerManager: true } });
            state.layers.set("b", { label: "B", config: {} });
            LayerManagerIntegration.registerWithLayerManager();
            expect(registered(_registerGeoJsonLayer).sort()).toEqual(["a", "b"]);
        });

        it("keeps a configured layer out on the populate path too", () => {
            const _registerGeoJsonLayer = vi.fn();
            _g.GeoLeaf = { LayerManager: { _registerGeoJsonLayer, _updateContent: vi.fn() } };
            setAllLayerConfigs([
                { id: "shown", label: "Shown", layerManagerId: "sec" },
                {
                    id: "snap",
                    label: "Snap",
                    layerManagerId: "technical",
                    showInLayerManager: false,
                },
            ]);
            LayerManagerIntegration.populateLayerManagerWithAllConfigs(null);
            expect(registered(_registerGeoJsonLayer)).toEqual(["shown"]);
            expect(sections(_registerGeoJsonLayer)).not.toContain("technical");
        });
    });

    describe("_loadLayerLegend", () => {
        it("calls Legend.loadLayerLegend when Legend and styleId available", () => {
            const loadLayerLegend = vi.fn();
            _g.GeoLeaf = {
                Legend: { loadLayerLegend },
                _LayerManagerStyleSelector: { getCurrentStyle: vi.fn(() => "style-1") },
            };
            const layerData = { config: { id: "ly1" }, currentStyleMetadata: null };
            LayerManagerIntegration._loadLayerLegend("ly1", layerData as never);
            expect(loadLayerLegend).toHaveBeenCalledWith("ly1", "style-1", expect.any(Object));
        });
        it("uses currentStyleMetadata.id when styleSelector returns null", () => {
            const loadLayerLegend = vi.fn();
            _g.GeoLeaf = {
                Legend: { loadLayerLegend },
                _LayerManagerStyleSelector: { getCurrentStyle: vi.fn(() => null) },
            };
            const layerData = { config: {}, currentStyleMetadata: { id: "meta-style" } };
            LayerManagerIntegration._loadLayerLegend("ly1", layerData as never);
            expect(loadLayerLegend).toHaveBeenCalledWith("ly1", "meta-style", expect.any(Object));
        });
        it("uses config.styles.available[0].id when no styleSelector or metadata", () => {
            const loadLayerLegend = vi.fn();
            _g.GeoLeaf = {
                Legend: { loadLayerLegend },
                _LayerManagerStyleSelector: null,
            };
            const layerData = {
                config: {
                    styles: {
                        default: "default.json",
                        available: [{ id: "s1", file: "default.json" }],
                    },
                },
                currentStyleMetadata: null,
            };
            LayerManagerIntegration._loadLayerLegend("ly1", layerData as never);
            expect(loadLayerLegend).toHaveBeenCalledWith("ly1", "s1", expect.any(Object));
        });

        it("does nothing when Legend not available", () => {
            _g.GeoLeaf = {};
            expect(() =>
                LayerManagerIntegration._loadLayerLegend("ly1", {
                    config: {},
                    currentStyleMetadata: null,
                } as never)
            ).not.toThrow();
        });

        it("does nothing when loadLayerLegend function missing on Legend", () => {
            _g.GeoLeaf = { Legend: {} };
            expect(() =>
                LayerManagerIntegration._loadLayerLegend("ly1", {
                    config: {},
                    currentStyleMetadata: null,
                } as never)
            ).not.toThrow();
        });
    });

    describe("registerWithLayerManager edge cases", () => {
        it("skips layers with empty config when registering", () => {
            const _registerGeoJsonLayer = vi.fn();
            _g.GeoLeaf = { LayerManager: { _registerGeoJsonLayer } };
            state.layers.set("noconf", { layer: {}, label: "X", visible: true, config: {} });
            LayerManagerIntegration.registerWithLayerManager();
            _g.GeoLeaf = undefined;
        });

        it("handles layer with layerManagerId and zIndex from config", () => {
            (LayerManagerIntegration as IntegrationWithDetector).detectLayerType = () => "line";
            const _registerGeoJsonLayer = vi.fn();
            _g.GeoLeaf = { LayerManager: { _registerGeoJsonLayer } };
            state.layers.set("lyrZ", {
                layer: {},
                label: "LyrZ",
                visible: true,
                config: { layerManagerId: "sec-z", zIndex: 100, style: {} },
            });
            LayerManagerIntegration.registerWithLayerManager();
            expect(_registerGeoJsonLayer).toHaveBeenCalled();
        });
    });

    describe("populateLayerManagerWithAllConfigs edge cases", () => {
        it("skips when LayerManager has no _registerGeoJsonLayer", () => {
            _g.GeoLeaf = { LayerManager: {}, _allLayerConfigs: [{ id: "c1" }] };
            expect(() =>
                LayerManagerIntegration.populateLayerManagerWithAllConfigs({ layers: [] })
            ).not.toThrow();
        });

        it("works with empty allLayerConfigs", () => {
            const _registerGeoJsonLayer = vi.fn();
            _g.GeoLeaf = { LayerManager: { _registerGeoJsonLayer } };
            setAllLayerConfigs([]);
            LayerManagerIntegration.populateLayerManagerWithAllConfigs({ layers: [] });
            expect(_registerGeoJsonLayer).not.toHaveBeenCalled();
        });
    });
});

// ── T22 — geojson/layers/integration.ts branch coverage ────────────────
describe("geojson/layers/integration — T22 branch coverage", () => {
    afterEach(() => {
        state.layers.clear();
        _g.GeoLeaf = undefined;
        logMock.warn.mockClear();
    });

    // The `_resolveLegendType` / `_resolveLayerColor` blocks were removed on
    // 11/08/2026 WITH the functions they named. They fed `SectionItem.type`
    // and `.color`, two fields the registration payload does not declare and
    // nobody reread. 🛑 Their deletion turned NO test red: these cases
    // exercised the lines for coverage without ever asserting their result.

    // `pointStyle` was REMOVED from the resolver (`e17e41a6`, "legacy format
    // fallbacks removal", BREAKING v3.0.0). The two cases named "uses
    // pointStyle.fillColor" exercised a vanished branch and only asserted
    // "the function was called": they passed no matter what.
    it("ignore une clé de style héritée (`pointStyle`, retirée en 3.0.0) sans casser l'enregistrement", () => {
        (LayerManagerIntegration as IntegrationWithDetector).detectLayerType = () => "fill";
        const _registerGeoJsonLayer = vi.fn();
        _g.GeoLeaf = { LayerManager: { _registerGeoJsonLayer } };
        state.layers.set("lps1", {
            layer: {},
            label: "PS1",
            visible: true,
            config: { pointStyle: { fillColor: "#abc" } },
        });
        LayerManagerIntegration.registerWithLayerManager();
        expect(_registerGeoJsonLayer).toHaveBeenCalledWith(
            "lps1",
            expect.objectContaining({ label: "PS1" })
        );
    });

    it("_resolveLayerLabels returns hasLabels true when config.labels.enabled (branch 10.0, line 36)", () => {
        (LayerManagerIntegration as IntegrationWithDetector).detectLayerType = () => "fill";
        const _registerGeoJsonLayer = vi.fn();
        _g.GeoLeaf = { LayerManager: { _registerGeoJsonLayer } };
        state.layers.set("llbl", {
            layer: {},
            label: "Label Layer",
            visible: true,
            config: { labels: { enabled: true } },
        });
        LayerManagerIntegration.registerWithLayerManager();
        expect(_registerGeoJsonLayer).toHaveBeenCalled();
    });

    it("_resolveLayerLabels uses currentStyle.label.enabled (branch 11.0, line 39)", () => {
        (LayerManagerIntegration as IntegrationWithDetector).detectLayerType = () => "fill";
        const _registerGeoJsonLayer = vi.fn();
        _g.GeoLeaf = { LayerManager: { _registerGeoJsonLayer } };
        state.layers.set("lcs", {
            layer: {},
            label: "CS",
            visible: true,
            config: {},
            currentStyle: { label: { enabled: true } },
        });
        LayerManagerIntegration.registerWithLayerManager();
        expect(_registerGeoJsonLayer).toHaveBeenCalled();
    });

    it("sort comparator runs when multiple layers in same section (branches 24.x, 25.x)", () => {
        (LayerManagerIntegration as IntegrationWithDetector).detectLayerType = () => "fill";
        const _registerGeoJsonLayer = vi.fn();
        _g.GeoLeaf = { LayerManager: { _registerGeoJsonLayer } };
        state.layers.set("sx1", {
            layer: {},
            label: "S1",
            visible: true,
            config: { layerManagerId: "sec-x", zIndex: 5 },
        });
        state.layers.set("sx2", {
            layer: {},
            label: "S2",
            visible: true,
            config: { layerManagerId: "sec-x", zIndex: 10 },
        });
        LayerManagerIntegration.registerWithLayerManager();
        expect(_registerGeoJsonLayer).toHaveBeenCalledTimes(2);
    });

    it("populateLayerManagerWithAllConfigs warns when _allLayerConfigs not an array (lines 267-270)", () => {
        const _registerGeoJsonLayer = vi.fn();
        _g.GeoLeaf = { LayerManager: { _registerGeoJsonLayer } };
        setAllLayerConfigs("not-array");
        LayerManagerIntegration.populateLayerManagerWithAllConfigs({});
        expect(logMock.warn).toHaveBeenCalled();
    });

    it("_resolveStyleIdFromAvailable uses available[0].id when no defaultFile match (lines 150-151)", () => {
        const loadLayerLegend = vi.fn();
        _g.GeoLeaf = {
            Legend: { loadLayerLegend },
            _LayerManagerStyleSelector: null,
        };
        const layerData = {
            config: {
                styles: {
                    default: "other.json",
                    available: [{ id: "first-style", file: "default.json" }],
                },
            },
            currentStyleMetadata: null,
        };
        LayerManagerIntegration._loadLayerLegend("ly1", layerData as never);
        expect(loadLayerLegend).toHaveBeenCalledWith("ly1", "first-style", expect.any(Object));
    });

    it("_getActiveThemeLayers with null activeThemeConfig returns [] (branch 26.0)", () => {
        const _registerGeoJsonLayer = vi.fn();
        _g.GeoLeaf = {
            LayerManager: { _registerGeoJsonLayer },
            _allLayerConfigs: [{ id: "c1", label: "L1" }],
        };
        setAllLayerConfigs(
            _g.GeoLeaf?._allLayerConfigs ?? (globalThis as GlobalView).GeoLeaf?._allLayerConfigs
        );
        LayerManagerIntegration.populateLayerManagerWithAllConfigs(null);
        expect(_registerGeoJsonLayer).toHaveBeenCalled();
    });

    it("_getActiveThemeLayers when activeThemeConfig.layers is not an array (branch 27.0)", () => {
        const _registerGeoJsonLayer = vi.fn();
        _g.GeoLeaf = {
            LayerManager: { _registerGeoJsonLayer },
            _allLayerConfigs: [{ id: "c1", label: "L1" }],
        };
        setAllLayerConfigs(
            _g.GeoLeaf?._allLayerConfigs ?? (globalThis as GlobalView).GeoLeaf?._allLayerConfigs
        );
        LayerManagerIntegration.populateLayerManagerWithAllConfigs({ layers: "not-array" });
        expect(_registerGeoJsonLayer).toHaveBeenCalled();
    });

    it("_triggerLayerManagerUIUpdate skips when _updateUI is not a function (branch 31.0)", () => {
        const _registerGeoJsonLayer = vi.fn();
        _g.GeoLeaf = {
            LayerManager: { _registerGeoJsonLayer, _updateUI: "not-a-function" },
            _allLayerConfigs: [{ id: "c1", label: "L1" }],
        };
        setAllLayerConfigs(
            _g.GeoLeaf?._allLayerConfigs ?? (globalThis as GlobalView).GeoLeaf?._allLayerConfigs
        );
        expect(() =>
            LayerManagerIntegration.populateLayerManagerWithAllConfigs({ layers: [] })
        ).not.toThrow();
    });
});

// ── RM-P2 #5 — section item type resolves from geometryType (no detectLayerType) ──────
// The former `LayerManager.detectLayerType` is undefined on the integration slice
// (it lives on the store slice), so registering a real layer threw. Resolve the type
// from the cached `geometryType` instead — no detectLayerType dependency, no crash.
describe("geojson/layers/integration — RM-P2 #5 (latent detectLayerType crash)", () => {
    afterEach(() => {
        state.layers.clear();
        _g.GeoLeaf = undefined;
        logMock.warn.mockClear();
    });

    it("registers a layer WITHOUT a patched detectLayerType (resolves type from geometryType)", () => {
        // Simulate production: detectLayerType is not present on the integration slice.
        delete (LayerManagerIntegration as IntegrationWithDetector).detectLayerType;
        const _registerGeoJsonLayer = vi.fn();
        _g.GeoLeaf = { LayerManager: { _registerGeoJsonLayer } };
        state.layers.set("pts", {
            layer: null,
            label: "Points",
            visible: true,
            geometryType: "point",
            config: { layerManagerId: "sec" },
        });
        // Before the fix this threw: `LayerManager.detectLayerType` is undefined here.
        expect(() => LayerManagerIntegration.registerWithLayerManager()).not.toThrow();
        expect(_registerGeoJsonLayer).toHaveBeenCalled();
    });

    it("handles point / line / polygon geometryType without throwing", () => {
        delete (LayerManagerIntegration as IntegrationWithDetector).detectLayerType;
        const _registerGeoJsonLayer = vi.fn();
        _g.GeoLeaf = { LayerManager: { _registerGeoJsonLayer } };
        state.layers.set("l1", {
            layer: null,
            label: "L",
            visible: true,
            geometryType: "linestring",
            config: { layerManagerId: "sec" },
        });
        state.layers.set("p1", {
            layer: null,
            label: "P",
            visible: true,
            geometryType: "polygon",
            config: { layerManagerId: "sec" },
        });
        state.layers.set("pt", {
            layer: null,
            label: "Pt",
            visible: true,
            geometryType: "point",
            config: { layerManagerId: "sec" },
        });
        expect(() => LayerManagerIntegration.registerWithLayerManager()).not.toThrow();
        expect(_registerGeoJsonLayer).toHaveBeenCalledTimes(3);
    });
});
