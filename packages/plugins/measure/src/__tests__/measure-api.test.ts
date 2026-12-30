/**
 * Tests for measure-api.ts — the plugin lifecycle behind `GeoLeaf.Measure.*`.
 *
 * Collaborators are mocked so the subject is measure-api's OWN logic: the lazy bootstrap
 * (`_ensureReady`), the no-core guards, the tool dispatch, and the boot restoration.
 */
import { createFakeInterface } from "@geoleaf/build-config/vitest/fake-interface.mjs";
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    // internal
    _warnNoCore: vi.fn(() => false),
    _getNativeMap: vi.fn<() => unknown>(() => null),
    // config
    getMeasureConfig: vi.fn(() => ({ maxFeatures: 10 })),
    // options
    bindOptions: vi.fn(),
    resetOptions: vi.fn(),
    openOptions: vi.fn(),
    closeOptions: vi.fn(),
    firstTool: vi.fn(() => "distance"),
    setActiveTool: vi.fn(),
    // Mimics the REAL selectTool: it notifies onToolSelect (that is the whole point of
    // the distinction). Without this the mock would hide the defect being tested.
    selectTool: vi.fn(),
    setCurrentUnits: vi.fn(),
    getCurrentUnits: vi.fn(() => ({ distance: "m", area: "m2" })),
    // engine
    initEngine: vi.fn(),
    setOnFeatureAdded: vi.fn(),
    addSurfaceFeature: vi.fn(),
    clearEngineCollection: vi.fn(),
    getEngineCollection: vi.fn<() => { type: string; features: unknown[] }>(() => ({
        type: "FeatureCollection",
        features: [],
    })),
    loadCollection: vi.fn(),
    removeFeatureById: vi.fn(),
    rerenderLabels: vi.fn(),
    // layers
    initLayers: vi.fn(),
    releaseLayers: vi.fn(),
    // tools
    activateDistance: vi.fn(),
    deactivateDistance: vi.fn(),
    activateRect: vi.fn(),
    deactivateRect: vi.fn(),
    activateCircle: vi.fn(),
    deactivateCircle: vi.fn(),
    activatePolygon: vi.fn(),
    deactivatePolygon: vi.fn(),
    activateGps: vi.fn(),
    deactivateGps: vi.fn(),
    activateAnnotationTooltip: vi.fn(),
    deactivateAnnotation: vi.fn(),
    activateCustom: vi.fn(),
    deactivateCustom: vi.fn(),
    // overlays
    initAnnotationOverlays: vi.fn(),
    destroyAnnotationOverlays: vi.fn(),
    createOverlayFromFeature: vi.fn(),
    clearAllOverlays: vi.fn(),
    getPrintableAnnotations: vi.fn(() => [{ id: "a" }]),
    // persistence
    initPersistence: vi.fn<() => unknown[] | null>(() => null),
    scheduleSave: vi.fn(),
    clearStorage: vi.fn(),
    flushPendingSave: vi.fn(),
    // export
    exportGeoJSON: vi.fn(async () => new Blob()),
    // host-runtime
    confirmDialog: vi.fn(async () => true),
    warning: vi.fn(),
}));

vi.mock("@geoleaf/host-runtime", async (importActual) => ({
    ...(await importActual<Record<string, unknown>>()),
    confirmDialog: mocks.confirmDialog,
    getUINotifications: () => ({ warning: mocks.warning }),
}));

vi.mock("../internal.js", async (importActual) => ({
    ...(await importActual<Record<string, unknown>>()),
    _warnNoCore: mocks._warnNoCore,
    _getNativeMap: mocks._getNativeMap,
    _getLabel: (key: string) => key,
}));
vi.mock("../config.js", async (importActual) => ({
    ...(await importActual<Record<string, unknown>>()),
    getMeasureConfig: mocks.getMeasureConfig,
}));
vi.mock("../tool-options.js", () => ({
    bindOptions: mocks.bindOptions,
    resetOptions: mocks.resetOptions,
    openOptions: mocks.openOptions,
    closeOptions: mocks.closeOptions,
    firstTool: mocks.firstTool,
    getCurrentTool: () => null,
    setActiveTool: mocks.setActiveTool,
    selectTool: mocks.selectTool,
    setCurrentUnits: mocks.setCurrentUnits,
    getCurrentUnits: mocks.getCurrentUnits,
}));
vi.mock("../measure-engine.js", () => ({
    initEngine: mocks.initEngine,
    setOnFeatureAdded: mocks.setOnFeatureAdded,
    addSurfaceFeature: mocks.addSurfaceFeature,
    clearEngineCollection: mocks.clearEngineCollection,
    getEngineCollection: mocks.getEngineCollection,
    loadCollection: mocks.loadCollection,
    removeFeatureById: mocks.removeFeatureById,
    rerenderLabels: mocks.rerenderLabels,
}));
vi.mock("../draw-layers.js", () => ({
    initLayers: mocks.initLayers,
    releaseLayers: mocks.releaseLayers,
}));
vi.mock("../tools/tool-distance.js", () => ({
    activateDistance: mocks.activateDistance,
    deactivateDistance: mocks.deactivateDistance,
}));
vi.mock("../tools/tool-rect.js", () => ({
    activateRect: mocks.activateRect,
    deactivateRect: mocks.deactivateRect,
}));
vi.mock("../tools/tool-circle.js", () => ({
    activateCircle: mocks.activateCircle,
    deactivateCircle: mocks.deactivateCircle,
}));
vi.mock("../tools/tool-polygon.js", () => ({
    activatePolygon: mocks.activatePolygon,
    deactivatePolygon: mocks.deactivatePolygon,
}));
vi.mock("../tools/tool-gps.js", () => ({
    activateGps: mocks.activateGps,
    deactivateGps: mocks.deactivateGps,
}));
vi.mock("../tools/tool-annotation.js", () => ({
    activateAnnotationTooltip: mocks.activateAnnotationTooltip,
    deactivateAnnotation: mocks.deactivateAnnotation,
}));
vi.mock("../tools/tool-custom.js", () => ({
    activateCustom: mocks.activateCustom,
    deactivateCustom: mocks.deactivateCustom,
}));
vi.mock("../annotation-overlays.js", () => ({
    initAnnotationOverlays: mocks.initAnnotationOverlays,
    destroyAnnotationOverlays: mocks.destroyAnnotationOverlays,
    createOverlayFromFeature: mocks.createOverlayFromFeature,
    clearAllOverlays: mocks.clearAllOverlays,
    getPrintableAnnotations: mocks.getPrintableAnnotations,
}));
vi.mock("../persistence.js", () => ({
    initPersistence: mocks.initPersistence,
    scheduleSave: mocks.scheduleSave,
    clearStorage: mocks.clearStorage,
    flushPendingSave: mocks.flushPendingSave,
}));
vi.mock("../geojson-export.js", () => ({ exportGeoJSON: mocks.exportGeoJSON }));

type Api = typeof import("../measure-api.js");

function makeMap(): { getContainer: () => HTMLElement } {
    const el = document.createElement("div");
    return { getContainer: () => el };
}

/** Fresh module per test — `_isReady` is module state. */
async function load(): Promise<Api> {
    vi.resetModules();
    return import("../measure-api.js");
}

describe("measure-api", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks._warnNoCore.mockReturnValue(false);
        mocks._getNativeMap.mockReturnValue(makeMap());
        mocks.getMeasureConfig.mockReturnValue({ maxFeatures: 10 });
        mocks.initPersistence.mockReturnValue(null);
        mocks.getEngineCollection.mockReturnValue({ type: "FeatureCollection", features: [] });
        // Replay the real contract of the options: selectTool() notifies onToolSelect,
        // setActiveTool() does not. This is exactly the distinction finding #1 turned on.
        // The callbacks are those of the LATEST bindOptions(), as in the real module: one
        // reset and bound again answers with the closures of its last build.
        mocks.selectTool.mockImplementation((type: unknown) => {
            const cbs = mocks.bindOptions.mock.calls.at(-1)?.[1] as
                { onToolSelect?: (t: unknown) => void } | undefined;
            cbs?.onToolSelect?.(type);
        });
    });

    // ── guards ───────────────────────────────────────────────────────────────
    describe("no-core guards", () => {
        it.each([
            ["toggleMeasure", (a: Api) => a.toggleMeasure()],
            ["startMeasure", (a: Api) => a.startMeasure("distance")],
            ["stopMeasure", (a: Api) => a.stopMeasure()],
            ["clearAll", (a: Api) => a.clearAll()],
            ["setUnits", (a: Api) => a.setUnits({ distance: "km" })],
        ])("%s does nothing when the core is absent", async (_name, call) => {
            mocks._warnNoCore.mockReturnValue(true);
            const api = await load();
            call(api);
            expect(mocks.initEngine).not.toHaveBeenCalled();
            expect(mocks.setActiveTool).not.toHaveBeenCalled();
            expect(mocks.setCurrentUnits).not.toHaveBeenCalled();
        });
    });

    // ── lazy bootstrap ───────────────────────────────────────────────────────
    describe("_ensureReady (lazy bootstrap)", () => {
        it("wires engine, layers, overlays and options on first use", async () => {
            const api = await load();
            api.startMeasure("distance");
            expect(mocks.initEngine).toHaveBeenCalledTimes(1);
            expect(mocks.initLayers).toHaveBeenCalledTimes(1);
            expect(mocks.initAnnotationOverlays).toHaveBeenCalledTimes(1);
            expect(mocks.bindOptions).toHaveBeenCalledTimes(1);
        });

        it("bootstraps ONCE across repeated calls", async () => {
            const api = await load();
            api.startMeasure("distance");
            api.startMeasure("rect");
            api.startMeasure("circle");
            expect(mocks.initEngine).toHaveBeenCalledTimes(1);
        });

        it("does not bootstrap while the map is unavailable, and retries once it is", async () => {
            mocks._getNativeMap.mockReturnValue(null);
            const api = await load();
            api.startMeasure("distance");
            expect(mocks.initEngine).not.toHaveBeenCalled();
            // Discriminating: an early return that LATCHED would never boot the plugin.
            mocks._getNativeMap.mockReturnValue(makeMap());
            api.startMeasure("distance");
            expect(mocks.initEngine).toHaveBeenCalledTimes(1);
        });

        // A call that comes before the map — an integrator calling `startMeasure()` early, a
        // key reaching the toolbar under the loader — got no menu and not a word.
        it("says so when it is called before the map exists", async () => {
            const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
            mocks._getNativeMap.mockReturnValue(null);
            const api = await load();
            api.startMeasure("distance");
            expect(warn).toHaveBeenCalledWith(expect.stringContaining("[GeoLeaf.Measure]"));
            warn.mockRestore();
        });

        // The map exists but its style is still loading: `addSource` throws "Style is not done
        // loading". The caller is a toolbar listener, where that is an uncaught error on the
        // page — it must be said, not thrown, and the next call must boot.
        it("a map whose style is still loading is reported, not thrown, and the next call boots", async () => {
            const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
            const api = await load();
            mocks.initLayers.mockImplementationOnce(() => {
                throw new Error("Style is not done loading");
            });
            expect(() => api.startMeasure("distance")).not.toThrow();
            expect(mocks.bindOptions).not.toHaveBeenCalled();
            expect(warn).toHaveBeenCalledWith(
                expect.stringContaining("[GeoLeaf.Measure]"),
                expect.any(Error)
            );

            api.startMeasure("distance");
            expect(mocks.bindOptions).toHaveBeenCalledTimes(1);
            warn.mockRestore();
        });

        it("restores only annotation features from storage at boot", async () => {
            mocks.initPersistence.mockReturnValue([
                { properties: { annotationKind: "label" } },
                { properties: { annotationKind: "tooltip" } },
                { properties: { annotationKind: "other" } },
                { properties: {} },
            ]);
            const api = await load();
            api.startMeasure("distance");
            expect(mocks.loadCollection).toHaveBeenCalledTimes(1);
            // The whole collection is loaded, but only label/tooltip get an overlay.
            expect(mocks.createOverlayFromFeature).toHaveBeenCalledTimes(2);
        });

        it("skips restoration when storage is empty", async () => {
            mocks.initPersistence.mockReturnValue([]);
            const api = await load();
            api.startMeasure("distance");
            expect(mocks.loadCollection).not.toHaveBeenCalled();
        });
    });

    // ── overlay callbacks ────────────────────────────────────────────────────
    describe("annotation overlay callbacks", () => {
        async function bootAndGetCallbacks(): Promise<{
            onCreated: (f: unknown) => void;
            onMutated: () => void;
            onRemoved: (id: string) => void;
        }> {
            const api = await load();
            api.startMeasure("distance");
            return mocks.initAnnotationOverlays.mock.calls[0][2];
        }

        it("adds a created annotation and schedules a save", async () => {
            const cbs = await bootAndGetCallbacks();
            cbs.onCreated({ type: "Feature" });
            expect(mocks.addSurfaceFeature).toHaveBeenCalledTimes(1);
            expect(mocks.scheduleSave).toHaveBeenCalled();
        });

        it("refuses a created annotation once maxFeatures is reached", async () => {
            mocks.getMeasureConfig.mockReturnValue({ maxFeatures: 2 });
            mocks.getEngineCollection.mockReturnValue({
                type: "FeatureCollection",
                features: [{}, {}],
            });
            const cbs = await bootAndGetCallbacks();
            cbs.onCreated({ type: "Feature" });
            expect(mocks.addSurfaceFeature).not.toHaveBeenCalled();
            // The user is told: nothing appears where they have just clicked.
            expect(mocks.warning).toHaveBeenCalledWith("measure.error.maxFeatures");
        });

        it("schedules a save on mutation and removes by id on removal", async () => {
            const cbs = await bootAndGetCallbacks();
            cbs.onMutated();
            expect(mocks.scheduleSave).toHaveBeenCalled();
            cbs.onRemoved("feat-1");
            expect(mocks.removeFeatureById).toHaveBeenCalledWith("feat-1");
        });
    });

    // ── callbacks of the options ───────────────────────────────────────────────────────
    describe("callbacks of the options", () => {
        async function bootAndGetCallbacks(): Promise<Record<string, (a?: unknown) => void>> {
            const api = await load();
            api.startMeasure("distance");
            return mocks.bindOptions.mock.calls[0][1];
        }

        it.each([
            ["distance", "activateDistance"],
            ["rect", "activateRect"],
            ["circle", "activateCircle"],
            ["polygon", "activatePolygon"],
            ["gps", "activateGps"],
            ["annotation-tooltip", "activateAnnotationTooltip"],
        ])("onToolSelect(%s) deactivates all then arms %s", async (tool, activator) => {
            const cbs = await bootAndGetCallbacks();
            vi.clearAllMocks();
            cbs.onToolSelect(tool);
            expect(mocks.deactivateDistance).toHaveBeenCalled();
            expect(mocks.deactivateGps).toHaveBeenCalled();
            expect(mocks[activator as keyof typeof mocks]).toHaveBeenCalled();
        });

        it("onToolSelect with an unknown tool only deactivates", async () => {
            const cbs = await bootAndGetCallbacks();
            vi.clearAllMocks();
            cbs.onToolSelect("nope");
            expect(mocks.deactivateDistance).toHaveBeenCalled();
            expect(mocks.activateDistance).not.toHaveBeenCalled();
        });

        it("onUnitsChange re-renders the labels in the units the options have just set", async () => {
            const cbs = await bootAndGetCallbacks();
            cbs.onUnitsChange({ distance: "km" });
            expect(mocks.rerenderLabels).toHaveBeenCalledWith({ distance: "m", area: "m2" });
        });

        it("onClearAll clears overlays, collection and storage", async () => {
            const cbs = await bootAndGetCallbacks();
            vi.clearAllMocks();
            cbs.onClearAll();
            expect(mocks.clearAllOverlays).toHaveBeenCalled();
            expect(mocks.clearEngineCollection).toHaveBeenCalled();
            expect(mocks.clearStorage).toHaveBeenCalled();
        });

        // 🛑 One press erased every measure, without a word. With something to erase, the menu
        // button asks first; the public `clearAll()` stays immediate (a program's call).
        it("onClearAll asks before erasing measures, and erases nothing when declined", async () => {
            const cbs = await bootAndGetCallbacks();
            vi.clearAllMocks();
            mocks.getEngineCollection.mockReturnValue({
                type: "FeatureCollection",
                features: [{ id: 1 }],
            });
            mocks.confirmDialog.mockResolvedValueOnce(false);
            cbs.onClearAll();
            await new Promise((r) => setTimeout(r, 0));
            expect(mocks.confirmDialog).toHaveBeenCalledTimes(1);
            expect(mocks.clearEngineCollection).not.toHaveBeenCalled();

            mocks.confirmDialog.mockResolvedValueOnce(true);
            cbs.onClearAll();
            await new Promise((r) => setTimeout(r, 0));
            expect(mocks.clearEngineCollection).toHaveBeenCalledTimes(1);
            mocks.getEngineCollection.mockReturnValue({ type: "FeatureCollection", features: [] });
        });

        it("onExport swallows an export rejection instead of leaving it unhandled", async () => {
            mocks.exportGeoJSON.mockRejectedValueOnce(new Error("boom"));
            const err = vi.spyOn(console, "error").mockImplementation(() => {});
            const cbs = await bootAndGetCallbacks();
            cbs.onExport();
            await new Promise((r) => setTimeout(r, 0));
            expect(err).toHaveBeenCalledWith(
                expect.stringContaining("export error"),
                expect.any(Error)
            );
            err.mockRestore();
        });
    });

    // ── the interface ────────────────────────────────────────────────────────
    describe("as a tool of the interface", () => {
        let page: ReturnType<typeof createFakeInterface>;

        async function loadWithInterface(): Promise<Api> {
            page = createFakeInterface();
            vi.stubGlobal("GeoLeaf", { UI: page.UI });
            const api = await load();
            api.registerMeasureTool();
            return api;
        }
        afterEach(() => {
            page.holder.remove();
            vi.unstubAllGlobals();
        });

        it("the button starts it on the first kind offered, and stops it", async () => {
            const api = await loadWithInterface();
            api.toggleMeasure();
            expect(page.UI.getOpenMapTool()).toBe("measure.tool");
            expect(mocks.openOptions).toHaveBeenCalledTimes(1);
            expect(mocks.activateDistance).toHaveBeenCalledTimes(1);

            vi.clearAllMocks();
            api.toggleMeasure();
            expect(page.UI.getOpenMapTool()).toBeNull();
            expect(mocks.closeOptions).toHaveBeenCalledTimes(1);
            expect(mocks.deactivateDistance).toHaveBeenCalledTimes(1);
            expect(mocks.setActiveTool).toHaveBeenCalledWith(null);
        });

        it("🛑 startMeasure shows the options and arms the kind asked for, once", async () => {
            const api = await loadWithInterface();
            api.startMeasure("circle");
            expect(page.UI.getOpenMapTool()).toBe("measure.tool");
            expect(mocks.activateCircle).toHaveBeenCalledTimes(1);
            expect(mocks.activateDistance).not.toHaveBeenCalled();

            // The kind asked for does not stick to the next start.
            api.toggleMeasure();
            api.toggleMeasure();
            expect(mocks.activateDistance).toHaveBeenCalledTimes(1);
        });

        it("an unknown kind opens nothing", async () => {
            const api = await loadWithInterface();
            api.startMeasure("nope" as never);
            expect(page.UI.getOpenMapTool()).toBeNull();
        });

        it("stopMeasure closes the options too", async () => {
            const api = await loadWithInterface();
            api.startMeasure("rect");
            api.stopMeasure();
            expect(page.UI.getOpenMapTool()).toBeNull();
        });

        it("says that the map is not ready, among the options", async () => {
            const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
            mocks._getNativeMap.mockReturnValue(null);
            const api = await loadWithInterface();
            api.toggleMeasure();
            expect(page.options()).toEqual([{ text: "measure.error.notReady" }]);
            warn.mockRestore();
        });
    });

    // ── operations ───────────────────────────────────────────────────────────
    describe("operations", () => {
        // Non-regression, CDC finding #1 (MAJEUR): the facade used to call setActiveTool,
        // which only lights the button up — the tool LOOKED armed and no drawing handler
        // was ever wired, so clicking the map did nothing. Asserting "setActiveTool was
        // called" would have passed throughout the defect; what discriminates is that the
        // TOOL ITSELF gets activated.
        it("startMeasure actually activates the drawing tool, not just its button", async () => {
            const api = await load();
            api.startMeasure("circle");
            expect(mocks.activateCircle).toHaveBeenCalledTimes(1);
        });

        // One fresh module per tool rather than clearAllMocks() in a loop: clearing wipes
        // `bindOptions.mock.calls`, which the selectTool replay reads to find onToolSelect —
        // the test would then pass for the wrong reason on every iteration but the first.
        it.each([
            ["distance", "activateDistance"],
            ["rect", "activateRect"],
            ["circle", "activateCircle"],
            ["polygon", "activatePolygon"],
            ["gps", "activateGps"],
        ])("startMeasure(%s) activates %s", async (tool, activator) => {
            const api = await load();
            api.startMeasure(tool as never);
            expect(mocks[activator as keyof typeof mocks]).toHaveBeenCalled();
        });

        it("stopMeasure deactivates everything and disarms", async () => {
            const api = await load();
            api.stopMeasure();
            expect(mocks.deactivateDistance).toHaveBeenCalled();
            expect(mocks.deactivateAnnotation).toHaveBeenCalled();
            expect(mocks.setActiveTool).toHaveBeenCalledWith(null);
        });

        it("clearAll disarms, clears overlays, collection and storage", async () => {
            const api = await load();
            api.clearAll();
            expect(mocks.setActiveTool).toHaveBeenCalledWith(null);
            expect(mocks.clearAllOverlays).toHaveBeenCalled();
            expect(mocks.clearEngineCollection).toHaveBeenCalled();
            expect(mocks.clearStorage).toHaveBeenCalled();
        });

        it("getCollection and getUnits forward to their modules", async () => {
            const api = await load();
            expect(api.getCollection()).toEqual({ type: "FeatureCollection", features: [] });
            expect(api.getUnits()).toEqual({ distance: "m", area: "m2" });
        });

        it("setUnits applies the units then re-renders labels", async () => {
            const api = await load();
            api.setUnits({ distance: "km" });
            expect(mocks.setCurrentUnits).toHaveBeenCalledWith({ distance: "km" });
            expect(mocks.rerenderLabels).toHaveBeenCalled();
        });

        it("exportGeoJSON passes the live collection and the config", async () => {
            const api = await load();
            await api.exportGeoJSON({ download: false });
            expect(mocks.exportGeoJSON).toHaveBeenCalledWith(
                { type: "FeatureCollection", features: [] },
                { download: false },
                { maxFeatures: 10 }
            );
        });

        it("getPrintableAnnotations forwards to the overlay module", async () => {
            const api = await load();
            expect(api.getPrintableAnnotations()).toEqual([{ id: "a" }]);
        });

        it("registerMeasureType accepts a custom tool without touching the core", async () => {
            const api = await load();
            expect(() =>
                api.registerMeasureType("heat", { cursor: "crosshair" } as never)
            ).not.toThrow();
        });
    });

    // ── Registered tools ────────────────────────────────────────────
    //
    // ⚠️ The test above asserts a NON-THROW and nothing else — it passed unchanged while
    // `registerMeasureType()` wrote to a registry no code ever read. It is kept as the
    // signature check it always was; what follows asserts the effect it never did.

    describe("registered tools", () => {
        /**
         * Registers on the SAME module instance that is then booted.
         *
         * `load()` calls `vi.resetModules()`, so registering before it drops the registry on
         * the floor — the first draft of these tests did exactly that and failed for a reason
         * that had nothing to do with the subject.
         */
        async function bootWithRegistry(
            register?: (api: Api) => void
        ): Promise<{ api: Api; cbs: Record<string, (a?: unknown) => void> }> {
            const api = await load();
            register?.(api);
            api.startMeasure("distance"); // drives _ensureReady(), which hands bindOptions its callbacks
            return { api, cbs: mocks.bindOptions.mock.calls[0][1] };
        }

        it("arms a registered tool through the dispatch, definition included", async () => {
            const def = { cursor: "cell", onActivate: vi.fn(), onDeactivate: vi.fn() };
            const { cbs } = await bootWithRegistry((api) =>
                api.registerMeasureType("denivele", def as never)
            );
            vi.clearAllMocks();

            cbs.onToolSelect("denivele");

            expect(mocks.activateCustom).toHaveBeenCalledWith(expect.anything(), "denivele", def);
        });

        it("still only deactivates for an id that was never registered", async () => {
            const { cbs } = await bootWithRegistry();
            vi.clearAllMocks();
            cbs.onToolSelect("jamais-enregistre");
            expect(mocks.deactivateCustom).toHaveBeenCalled();
            expect(mocks.activateCustom).not.toHaveBeenCalled();
        });

        it("disarms the registered tool on every teardown path", async () => {
            const { api, cbs } = await bootWithRegistry((a) =>
                a.registerMeasureType("denivele", { onActivate: vi.fn() } as never)
            );

            // 1. switching to a built-in
            vi.clearAllMocks();
            cbs.onToolSelect("distance");
            expect(mocks.deactivateCustom).toHaveBeenCalled();

            // 2. disarmed among the options — the options notify with null
            vi.clearAllMocks();
            cbs.onToolSelect(null);
            expect(mocks.deactivateCustom).toHaveBeenCalled();
            expect(mocks.activateCustom).not.toHaveBeenCalled();

            // 3. stopMeasure()
            vi.clearAllMocks();
            api.stopMeasure();
            expect(mocks.deactivateCustom).toHaveBeenCalled();

            // 4. clearAll()
            vi.clearAllMocks();
            api.clearAll();
            expect(mocks.deactivateCustom).toHaveBeenCalled();
        });

        it("re-registering an id replaces the definition that gets armed", async () => {
            const first = { onActivate: vi.fn() };
            const second = { onActivate: vi.fn() };
            const { cbs } = await bootWithRegistry((api) => {
                api.registerMeasureType("dup", first as never);
                api.registerMeasureType("dup", second as never);
            });
            vi.clearAllMocks();

            cbs.onToolSelect("dup");

            expect(mocks.activateCustom).toHaveBeenCalledWith(expect.anything(), "dup", second);
        });
    });
    // ── teardown ─────────────────────────────────────────────────────────────
    //
    // `GeoLeaf.mount()` unmounts the application and boots it again on a NEW map. Everything
    // `_ensureReady()` builds closes over one map, behind a latch that was never released:
    // measured in a real browser, a measure started after a remount created no layer on the new
    // map, and the menu of the previous application was still in the page.
    describe("destroyMeasure — the application is unmounted", () => {
        /** The order in which the teardown called its collaborators. */
        function order(...fns: Array<{ mock: { invocationCallOrder: number[] } }>): number[] {
            return fns.map((fn) => fn.mock.invocationCallOrder[0] ?? -1);
        }

        it("does nothing when the tools were never built", async () => {
            const api = await load();
            api.destroyMeasure();
            expect(mocks.resetOptions).not.toHaveBeenCalled();
            expect(mocks.clearEngineCollection).not.toHaveBeenCalled();
            expect(mocks.flushPendingSave).not.toHaveBeenCalled();
        });

        it("🛑 disarms the tools, removes the overlays and the options, forgets the map", async () => {
            const api = await load();
            api.startMeasure("distance");
            vi.clearAllMocks();

            api.destroyMeasure();

            expect(mocks.deactivateDistance).toHaveBeenCalledTimes(1);
            expect(mocks.deactivateCustom).toHaveBeenCalledTimes(1);
            expect(mocks.destroyAnnotationOverlays).toHaveBeenCalledTimes(1);
            expect(mocks.resetOptions).toHaveBeenCalledTimes(1);
            expect(mocks.releaseLayers).toHaveBeenCalledTimes(1);
        });

        it("🛑 flushes the pending save BEFORE emptying the collection — the measures are kept", async () => {
            const api = await load();
            api.startMeasure("distance");
            vi.clearAllMocks();

            api.destroyMeasure();

            const [flushed, emptied] = order(mocks.flushPendingSave, mocks.clearEngineCollection);
            expect(flushed).toBeGreaterThan(0);
            expect(emptied).toBeGreaterThan(flushed!);
            // Storage is the user's: only `clearAll()` empties it.
            expect(mocks.clearStorage).not.toHaveBeenCalled();
        });

        it("🛑 the next activation builds everything again, on the map alive then", async () => {
            const first = makeMap();
            const second = makeMap();
            mocks._getNativeMap.mockReturnValue(first);
            const api = await load();
            api.startMeasure("distance");
            expect(mocks.initLayers).toHaveBeenLastCalledWith(first);

            api.destroyMeasure();
            mocks._getNativeMap.mockReturnValue(second);
            api.startMeasure("distance");

            expect(mocks.initLayers).toHaveBeenCalledTimes(2);
            expect(mocks.initLayers).toHaveBeenLastCalledWith(second);
            expect(mocks.bindOptions).toHaveBeenCalledTimes(2);
            // The tool is armed on the NEW map, not on the one the first build closed over.
            expect(mocks.activateDistance).toHaveBeenLastCalledWith(second);
        });

        it("🛑 releases the latch even when a step throws — the map already destroyed", async () => {
            const api = await load();
            api.startMeasure("distance");
            mocks.clearEngineCollection.mockImplementationOnce(() => {
                throw new Error("the map is gone");
            });

            expect(() => api.destroyMeasure()).toThrow("the map is gone");
            expect(mocks.resetOptions).toHaveBeenCalledTimes(1);

            // A latch left set is what makes the next application's button arm nothing.
            api.startMeasure("distance");
            expect(mocks.bindOptions).toHaveBeenCalledTimes(2);
        });

        it("is idempotent", async () => {
            const api = await load();
            api.startMeasure("distance");
            api.destroyMeasure();
            api.destroyMeasure();
            expect(mocks.resetOptions).toHaveBeenCalledTimes(1);
        });
    });
});
