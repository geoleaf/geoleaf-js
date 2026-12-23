/**
 * Tests pour src/capabilities/filter/panel/proximity/
 * Tests the proximity orchestrator — delegates to sub-modules.
 * Sub-module behavior (GPS circle creation, marker drag, etc.) is tested in their own files.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Mock } from "vitest";
import type { FilterPanelProximity } from "../../../src/capabilities/filter/panel/proximity/proximity.js";

/** The global the suite installs in `beforeEach` (read bare, as a page script would). */
declare const GeoLeaf: { _UIFilterPanelProximity: typeof FilterPanelProximity };

/** Loose shape of the mocked `ProximityState` — the suite stores fakes in it. */
interface MockProximityState {
    mode: boolean;
    circle: unknown;
    marker: unknown;
    map: unknown;
    clickHandler: unknown;
    pendingRadius: number | null;
    eventCleanups: unknown[];
}

/** Last element of `arr`, throwing when empty (keeps the original assertion's failure mode). */
function last<T>(arr: readonly T[]): T {
    const v = arr.at(-1);
    if (v === undefined) throw new TypeError("empty array");
    return v;
}

// ProximityState is a plain mutable object — use a hoisted ref so vi.mock factory can access it
const {
    mockProximityState,
    mockActivateGPS,
    mockHasRecentGPS,
    mockActivateManual,
    mockDeactivatePanel,
    mockResetProximity,
    mockRemoveCircleAndMarker,
    mockCleanupMapElements,
    mockLog,
} = vi.hoisted(() => ({
    mockProximityState: {
        mode: false,
        circle: null,
        marker: null,
        map: null,
        clickHandler: null,
        pendingRadius: null,
        eventCleanups: [],
    } as MockProximityState,
    mockActivateGPS: vi.fn(),
    mockHasRecentGPS: vi.fn(() => false),
    mockActivateManual: vi.fn(),
    mockDeactivatePanel: vi.fn(),
    mockResetProximity: vi.fn(),
    mockRemoveCircleAndMarker: vi.fn(),
    mockCleanupMapElements: vi.fn(),
    mockLog: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock("../../../src/utils/general/utils-base.js", () => ({
    getDistance: vi.fn(),
}));

// `getLog` moved to di-accessors.js at KERNEL S10 — it must be stubbed at its
// own module or the subject resolves the real logger and this mock goes silent.
vi.mock("../../../src/utils/general/di-accessors.js", () => ({
    getLog: vi.fn(() => mockLog),
}));
vi.mock("../../../src/utils/i18n/i18n.js", () => ({
    getLabel: vi.fn((key: string) => {
        const labels: Record<string, string> = {
            "ui.filter.disable": "Disable",
            "ui.filter.enable": "Enable",
        };
        return labels[key] ?? key;
    }),
}));
vi.mock("../../../src/utils/general/event-listener-manager.js", () => ({
    events: {
        on: vi.fn(
            (
                el: EventTarget,
                evt: string,
                cb: EventListener,
                _capture?: unknown,
                _id?: unknown
            ) => {
                el.addEventListener(evt, cb);
                return () => el.removeEventListener(evt, cb);
            }
        ),
    },
}));
vi.mock("../../../src/capabilities/filter/panel/proximity/proximity-state.js", () => ({
    ProximityState: mockProximityState,
}));
vi.mock("../../../src/capabilities/filter/panel/proximity/proximity-circle.js", () => ({
    removeCircleAndMarker: mockRemoveCircleAndMarker,
}));
vi.mock("../../../src/capabilities/filter/panel/proximity/proximity-gps-mode.js", () => ({
    activateGPSMode: mockActivateGPS,
    hasRecentGPS: mockHasRecentGPS,
}));
vi.mock("../../../src/capabilities/filter/panel/proximity/proximity-manual-mode.js", () => ({
    activateManualMode: mockActivateManual,
}));
// Partial: the wrapper helpers and their constants stay real — they only touch the DOM.
vi.mock(
    "../../../src/capabilities/filter/panel/proximity/proximity-deactivation.js",
    async (importOriginal) => ({
        ...(await importOriginal<Record<string, unknown>>()),
        cleanupMapElements: mockCleanupMapElements,
        deactivatePanel: mockDeactivatePanel,
        resetProximity: mockResetProximity,
    })
);

describe("GeoLeaf.UI.FilterPanel.Proximity", () => {
    // An opaque fake map: the subject only forwards it to the mocked sub-modules.
    let mockMap: never;
    let mockCircle: { setRadius: Mock; setLatLng: Mock };
    const G = global as { GeoLeaf?: Record<string, unknown> };

    beforeEach(async () => {
        vi.clearAllMocks();

        // Reset ProximityState to initial values
        Object.assign(mockProximityState, {
            mode: false,
            circle: null,
            marker: null,
            map: null,
            clickHandler: null,
            pendingRadius: null,
            eventCleanups: [],
        });

        // Restore default mock behaviors after clearAllMocks
        mockHasRecentGPS.mockReturnValue(false);
        const genUtils = await import("../../../src/utils/general/di-accessors.js");
        vi.mocked(genUtils.getLog).mockReturnValue(mockLog as never);

        mockCircle = { setRadius: vi.fn(), setLatLng: vi.fn() };

        mockMap = {
            removeLayer: vi.fn(),
            setView: vi.fn(),
            getZoom: vi.fn(() => 12),
            on: vi.fn(),
            off: vi.fn(),
            getContainer: vi.fn(() => {
                const div = document.createElement("div");
                div.style.cursor = "default";
                return div;
            }),
        } as never;

        G.GeoLeaf = {
            Log: mockLog,
            Config: { get: vi.fn(() => false) },
            UI: {},
            _UIFilterPanelProximity: {},
        };

        vi.resetModules();
        const m = await import("../../../src/capabilities/filter/panel/proximity/proximity.js");
        (G.GeoLeaf as Record<string, unknown>)._UIFilterPanelProximity = m.FilterPanelProximity;
    });

    afterEach(() => {
        // Remove any document-level event listeners added during tests
        mockProximityState.eventCleanups.forEach((c) => typeof c === "function" && c());
        mockProximityState.eventCleanups = [];
        delete G.GeoLeaf;
        document.body.innerHTML = "";
        vi.clearAllMocks();
    });

    describe("initProximityFilter()", () => {
        test("should initialize ProximityState and log info", () => {
            GeoLeaf._UIFilterPanelProximity.initProximityFilter(mockMap);

            expect(mockProximityState.mode).toBe(false);
            expect(mockProximityState.circle).toBe(null);
            expect(mockProximityState.marker).toBe(null);
            expect(mockProximityState.map).toBe(mockMap);
            expect(mockLog.info).toHaveBeenCalledWith(
                expect.stringContaining("Proximity filter initialized")
            );
        });

        test("should warn and return when map not provided", () => {
            GeoLeaf._UIFilterPanelProximity.initProximityFilter(null as never);

            expect(mockLog.warn).toHaveBeenCalledWith(expect.stringContaining("Map not available"));
            expect(mockProximityState.map).toBe(null);
        });

        test("should wire document input listener for radius slider", () => {
            document.body.innerHTML = `
                <div data-gl-filter-id="proximity">
                    <div class="gl-filter-panel__proximity">
                        <input type="range" data-filter-proximity-radius value="10" />
                    </div>
                </div>
            `;

            GeoLeaf._UIFilterPanelProximity.initProximityFilter(mockMap);
            // Set circle on ProximityState so setRadius is called
            mockProximityState.circle = mockCircle;

            const slider = document.querySelector(
                "[data-filter-proximity-radius]"
            ) as HTMLInputElement;
            slider.value = "15";
            slider.dispatchEvent(new Event("input", { bubbles: true }));

            const wrapper = document.querySelector('[data-gl-filter-id="proximity"]') as Element;
            expect(wrapper.getAttribute("data-proximity-radius")).toBe("15");
            expect(mockCircle.setRadius).toHaveBeenCalledWith(15000);
        });

        test("should wire document click listener for proximity button", () => {
            document.body.innerHTML = `
                <div data-gl-filter-id="proximity">
                    <div class="gl-filter-panel__proximity">
                        <button data-filter-proximity-btn>Activer</button>
                        <div class="gl-filter-panel__proximity-range" style="display:none"></div>
                        <div class="gl-filter-panel__proximity-instruction" style="display:none"></div>
                    </div>
                </div>
            `;

            GeoLeaf._UIFilterPanelProximity.initProximityFilter(mockMap);

            const btn = document.querySelector("[data-filter-proximity-btn]") as HTMLElement;
            btn.click();

            // Click toggles mode ON → delegates to activateManualMode (hasRecentGPS = false)
            expect(mockProximityState.mode).toBe(true);
            expect(mockActivateManual).toHaveBeenCalled();
        });
    });

    describe("destroy()", () => {
        test("should call removeCircleAndMarker and reset state", () => {
            mockProximityState.map = mockMap;
            mockProximityState.mode = true;

            GeoLeaf._UIFilterPanelProximity.destroy();

            expect(mockRemoveCircleAndMarker).toHaveBeenCalledWith(mockMap);
            expect(mockProximityState.map).toBe(null);
            expect(mockProximityState.mode).toBe(false);
        });

        test("should call cleanup functions from eventCleanups", () => {
            const cleanup1 = vi.fn();
            const cleanup2 = vi.fn();
            mockProximityState.eventCleanups = [cleanup1, cleanup2];

            GeoLeaf._UIFilterPanelProximity.destroy();

            expect(cleanup1).toHaveBeenCalled();
            expect(cleanup2).toHaveBeenCalled();
            expect(mockProximityState.eventCleanups).toEqual([]);
        });

        test("should not throw when map is null", () => {
            mockProximityState.map = null;
            expect(() => GeoLeaf._UIFilterPanelProximity.destroy()).not.toThrow();
            expect(mockRemoveCircleAndMarker).not.toHaveBeenCalled();
        });
    });

    describe("toggleProximityMode()", () => {
        test("should toggle ProximityState.mode and call activateGPSMode when GPS recent", () => {
            document.body.innerHTML = `
                <div data-gl-filter-id="proximity">
                    <div class="gl-filter-panel__proximity">
                        <button data-filter-proximity-btn>Activer</button>
                        <input type="range" data-filter-proximity-radius value="10" />
                        <div class="gl-filter-panel__proximity-range" style="display:none"></div>
                        <div class="gl-filter-panel__proximity-instruction" style="display:none"></div>
                    </div>
                </div>
            `;

            mockHasRecentGPS.mockReturnValue(true);
            const btn = document.querySelector("[data-filter-proximity-btn]") as HTMLElement;

            GeoLeaf._UIFilterPanelProximity.toggleProximityMode(btn, mockMap);

            expect(mockProximityState.mode).toBe(true);
            expect(mockActivateGPS).toHaveBeenCalled();
            expect(btn.classList.contains("gl-is-active")).toBe(true);
        });

        test("should call activateManualMode when no recent GPS", () => {
            document.body.innerHTML = `
                <div data-gl-filter-id="proximity">
                    <div class="gl-filter-panel__proximity">
                        <button data-filter-proximity-btn>Activer</button>
                        <input type="range" data-filter-proximity-radius value="10" />
                        <div class="gl-filter-panel__proximity-range" style="display:none"></div>
                        <div class="gl-filter-panel__proximity-instruction" style="display:none"></div>
                    </div>
                </div>
            `;

            mockHasRecentGPS.mockReturnValue(false);
            const btn = document.querySelector("[data-filter-proximity-btn]") as HTMLElement;

            GeoLeaf._UIFilterPanelProximity.toggleProximityMode(btn, mockMap);

            expect(mockProximityState.mode).toBe(true);
            expect(mockActivateManual).toHaveBeenCalled();
        });

        test("should call deactivatePanel when toggling OFF", () => {
            document.body.innerHTML = `
                <div class="gl-filter-panel__proximity">
                    <button data-filter-proximity-btn class="gl-is-active">Disable</button>
                    <div class="gl-filter-panel__proximity-range"></div>
                    <div class="gl-filter-panel__proximity-instruction"></div>
                </div>
            `;

            mockProximityState.mode = true; // Start in active state
            const btn = document.querySelector("[data-filter-proximity-btn]") as HTMLElement;
            const container = document.querySelector(".gl-filter-panel__proximity") as HTMLElement;

            GeoLeaf._UIFilterPanelProximity.toggleProximityMode(btn, mockMap);

            expect(mockProximityState.mode).toBe(false);
            expect(mockDeactivatePanel).toHaveBeenCalledWith(btn, container, mockMap);
        });
    });

    describe("activateGPSMode() — orchestrator delegation", () => {
        test("should delegate to sub-module activateGPSMode with wrapper", () => {
            document.body.innerHTML = `
                <div data-gl-filter-id="proximity">
                    <div class="gl-filter-panel__proximity">
                        <input type="range" data-filter-proximity-radius value="5" />
                    </div>
                </div>
            `;

            const container = document.querySelector(".gl-filter-panel__proximity") as HTMLElement;
            GeoLeaf._UIFilterPanelProximity.activateGPSMode(container, mockMap);

            const wrapper = document.querySelector('[data-gl-filter-id="proximity"]') as Element;
            expect(mockActivateGPS).toHaveBeenCalledWith(mockMap, wrapper, 5);
        });

        test("should return early when wrapper not found", () => {
            document.body.innerHTML = `<div class="gl-filter-panel__proximity"></div>`;
            const container = document.querySelector(".gl-filter-panel__proximity") as HTMLElement;

            GeoLeaf._UIFilterPanelProximity.activateGPSMode(container, mockMap);

            expect(mockActivateGPS).not.toHaveBeenCalled();
        });
    });

    describe("activateManualMode() — orchestrator delegation", () => {
        test("should delegate to sub-module activateManualMode with wrapper", () => {
            document.body.innerHTML = `
                <div data-gl-filter-id="proximity">
                    <div class="gl-filter-panel__proximity">
                        <input type="range" data-filter-proximity-radius value="8" />
                    </div>
                </div>
            `;

            const container = document.querySelector(".gl-filter-panel__proximity") as HTMLElement;
            GeoLeaf._UIFilterPanelProximity.activateManualMode(container, mockMap);

            const wrapper = document.querySelector('[data-gl-filter-id="proximity"]') as Element;
            expect(mockActivateManual).toHaveBeenCalledWith(mockMap, wrapper, expect.any(Function));
        });
    });

    describe("deactivateProximityMode()", () => {
        test("should delegate to deactivatePanel sub-module", () => {
            const btn = document.createElement("button");
            const container = document.createElement("div");

            GeoLeaf._UIFilterPanelProximity.deactivateProximityMode(btn, container, mockMap);

            expect(mockDeactivatePanel).toHaveBeenCalledWith(btn, container, mockMap);
        });
    });

    describe("resetProximity", () => {
        test("should be the resetProximity function from the deactivation sub-module", () => {
            expect(GeoLeaf._UIFilterPanelProximity.resetProximity).toBe(mockResetProximity);
        });
    });

    describe("setProximityRadius()", () => {
        test("should update pendingRadius and wrapper attribute", () => {
            document.body.innerHTML = `<div id="gl-proximity-toolbar-wrapper" data-gl-filter-id="proximity"></div>`;

            GeoLeaf._UIFilterPanelProximity.setProximityRadius(15);

            expect(mockProximityState.pendingRadius).toBe(15);
            const wrapper = document.getElementById("gl-proximity-toolbar-wrapper") as HTMLElement;
            expect(wrapper.getAttribute("data-proximity-radius")).toBe("15");
        });

        test("should update circle radius when mode is active and circle exists", () => {
            mockProximityState.mode = true;
            mockProximityState.circle = mockCircle;

            GeoLeaf._UIFilterPanelProximity.setProximityRadius(20);

            expect(mockCircle.setRadius).toHaveBeenCalledWith(20000);
        });

        test("should not call setRadius when mode is inactive", () => {
            mockProximityState.mode = false;
            mockProximityState.circle = mockCircle;

            GeoLeaf._UIFilterPanelProximity.setProximityRadius(10);

            expect(mockCircle.setRadius).not.toHaveBeenCalled();
        });

        // A profile is free to declare a fractional radius; the mobile bar used to truncate
        // it before it ever got here, so 0,5 km reached the circle as a radius of zero.
        // The products below are exact in IEEE-754 — no toBeCloseTo needed.
        test.each([
            [0.1, 100],
            [0.5, 500],
            [1.4, 1400],
        ])("should carry %s km to the circle as %s m", (km, metres) => {
            mockProximityState.mode = true;
            mockProximityState.circle = mockCircle;

            GeoLeaf._UIFilterPanelProximity.setProximityRadius(km);

            expect(mockCircle.setRadius).toHaveBeenCalledWith(metres);
        });

        test("should keep a fractional radius on the wrapper the engine reads", () => {
            document.body.innerHTML = `<div id="gl-proximity-toolbar-wrapper" data-gl-filter-id="proximity"></div>`;

            GeoLeaf._UIFilterPanelProximity.setProximityRadius(0.5);

            expect(mockProximityState.pendingRadius).toBe(0.5);
            const wrapper = document.getElementById("gl-proximity-toolbar-wrapper") as HTMLElement;
            expect(wrapper.getAttribute("data-proximity-radius")).toBe("0.5");
        });
    });

    describe("toggleProximityToolbar()", () => {
        test("should toggle mode ON and call activateManualMode when no GPS", () => {
            mockHasRecentGPS.mockReturnValue(false);

            const result = GeoLeaf._UIFilterPanelProximity.toggleProximityToolbar(mockMap, 10);

            expect(mockProximityState.mode).toBe(true);
            expect(result).toBe(true);
            expect(mockActivateManual).toHaveBeenCalled();
        });

        test("should toggle mode ON and call activateGPSMode when GPS recent", () => {
            mockHasRecentGPS.mockReturnValue(true);

            GeoLeaf._UIFilterPanelProximity.toggleProximityToolbar(mockMap, 5);

            expect(mockActivateGPS).toHaveBeenCalled();
        });

        test("should toggle mode OFF and call cleanupMapElements", () => {
            mockProximityState.mode = true;

            const result = GeoLeaf._UIFilterPanelProximity.toggleProximityToolbar(mockMap, 10);

            expect(mockProximityState.mode).toBe(false);
            expect(result).toBe(false);
            expect(mockCleanupMapElements).toHaveBeenCalledWith(mockMap);
        });

        test("should create and reuse gl-proximity-toolbar-wrapper in DOM", () => {
            GeoLeaf._UIFilterPanelProximity.toggleProximityToolbar(mockMap, 10);

            const wrapper = document.getElementById("gl-proximity-toolbar-wrapper") as HTMLElement;
            expect(wrapper).not.toBeNull();
            expect(wrapper.getAttribute("data-gl-filter-id")).toBe("proximity");
        });

        test("should carry a fractional default radius through to placement", () => {
            mockHasRecentGPS.mockReturnValue(false);

            GeoLeaf._UIFilterPanelProximity.toggleProximityToolbar(mockMap, 0.5);

            const wrapper = document.getElementById("gl-proximity-toolbar-wrapper") as HTMLElement;
            expect(wrapper.getAttribute("data-proximity-radius")).toBe("0.5");
            // Third argument is the getter the manual mode reads at click time.
            const getRadiusKm = last(mockActivateManual.mock.calls)[2];
            expect(getRadiusKm()).toBe(0.5);
        });

        // `?? 10` only caught null/undefined, so a zero handed in by a caller travelled
        // intact and painted a circle of radius zero — invisible, and filtering nothing.
        test.each([[0], [-1], [Number.NaN]])(
            "should fall back to 10 km rather than accept %s",
            (bad) => {
                mockHasRecentGPS.mockReturnValue(false);

                GeoLeaf._UIFilterPanelProximity.toggleProximityToolbar(mockMap, bad);

                const wrapper = document.getElementById(
                    "gl-proximity-toolbar-wrapper"
                ) as HTMLElement;
                expect(wrapper.getAttribute("data-proximity-radius")).toBe("10");
                expect(last(mockActivateManual.mock.calls)[2]()).toBe(10);
            }
        );

        test("should still default to 10 km when no radius is given", () => {
            mockHasRecentGPS.mockReturnValue(false);

            GeoLeaf._UIFilterPanelProximity.toggleProximityToolbar(mockMap);

            const wrapper = document.getElementById("gl-proximity-toolbar-wrapper") as HTMLElement;
            expect(wrapper.getAttribute("data-proximity-radius")).toBe("10");
        });
    });

    describe("_eventCleanups proxy", () => {
        test("should proxy to ProximityState.eventCleanups", () => {
            mockProximityState.eventCleanups = [];
            GeoLeaf._UIFilterPanelProximity._eventCleanups = ["fn1"] as never;
            expect(mockProximityState.eventCleanups).toEqual(["fn1"]);
            expect(GeoLeaf._UIFilterPanelProximity._eventCleanups).toEqual(["fn1"]);
        });
    });
});
