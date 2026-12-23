import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// config.ts reads the typed core Config (`modules.feature-info` gate) — mock it.
const { configGet } = vi.hoisted(() => ({ configGet: vi.fn() }));
vi.mock("../../../src/kernel/config/config-primitives.js", () => ({
    Config: { get: (...a: unknown[]) => configGet(...a) },
}));

import { FeatureInfoLifecycle } from "../../../src/capabilities/feature-info/lifecycle.js";
const g = globalThis as Record<string, unknown>;
class FakePopup {
    node: HTMLElement | null = null;
    setLngLat() {
        return this;
    }
    setDOMContent(n: HTMLElement) {
        this.node = n;
        return this;
    }
    addTo() {
        if (this.node) document.body.appendChild(this.node);
        return this;
    }
    remove() {
        this.node?.remove?.();
        return this;
    }
    on() {
        return this;
    }
}
function dispatchFeatureClick(layerId = "l1") {
    document.dispatchEvent(
        new CustomEvent("geoleaf:feature:click", {
            detail: {
                layerId,
                featureId: "f1",
                properties: { name: "Test" },
                geometry: null,
                lngLat: { lat: 0, lng: 0 },
                point: { x: 10, y: 20 },
            },
        })
    );
}
function dispatchFeatureHover(phase = "move", layerId = "l1") {
    document.dispatchEvent(
        new CustomEvent("geoleaf:feature:hover", {
            detail: {
                layerId,
                featureId: "f1",
                properties: { name: "Test" },
                lngLat: { lat: 0, lng: 0 },
                point: { x: 10, y: 20 },
                zIndex: 0,
                phase,
            },
        })
    );
}
describe("FeatureInfoLifecycle", () => {
    beforeEach(() => {
        FeatureInfoLifecycle._reset();
        // Default: capability enabled (absent config → getFeatureInfoConfig default enabled:true).
        configGet.mockImplementation((_k: unknown, d: unknown) => d);
        g.maplibregl = { Popup: FakePopup };
        g.GeoLeaf = {
            Core: {
                getMap: () => ({ getNativeMap: () => ({ getContainer: () => document.body }) }),
            },
            // ⚠️ The layer declares its reading. This stub had NO `GeoJSON`
            // seam and both render cases leaned on the implicit fallback,
            // since removed — what is tested here is the WIRING of the
            // kernel's two signals, not field resolution.
            GeoJSON: {
                getLayerConfig: (id: string) =>
                    id === "l1"
                        ? {
                              capabilities: {
                                  "feature-info": {
                                      tooltip: [{ field: "name" }],
                                      popup: [{ field: "name" }],
                                  },
                              },
                          }
                        : null,
            },
        };
    });
    afterEach(() => {
        FeatureInfoLifecycle._reset();
        configGet.mockReset();
        delete g.GeoLeaf;
        delete g.maplibregl;
    });
    it("init() is idempotent \u2014 calling twice does not double-register", () => {
        FeatureInfoLifecycle.init();
        FeatureInfoLifecycle.init();
        dispatchFeatureClick();
        const popups = document.querySelectorAll(".gl-poi-popup");
        expect(popups.length).toBeLessThanOrEqual(1);
    });
    it("does NOT handle events before init()", () => {
        dispatchFeatureClick();
        expect(document.querySelectorAll(".gl-poi-popup").length).toBe(0);
    });
    it("handles geoleaf:feature:click after init() \u2014 popup appears", () => {
        FeatureInfoLifecycle.init();
        dispatchFeatureClick();
        expect(document.querySelector(".gl-poi-popup")).not.toBeNull();
    });
    it("handles geoleaf:feature:hover move \u2014 tooltip appears", () => {
        FeatureInfoLifecycle.init();
        dispatchFeatureHover("move");
        expect(document.querySelector(".gl-fi-tooltip")).not.toBeNull();
    });
    it("handles geoleaf:feature:hover leave \u2014 tooltip hidden after the hover delay", () => {
        vi.useFakeTimers();
        try {
            FeatureInfoLifecycle.init();
            dispatchFeatureHover("move");
            dispatchFeatureHover("leave");
            vi.runAllTimers();
            const tt = document.querySelector<HTMLElement>(".gl-fi-tooltip");
            if (tt) expect(tt.style.display).toBe("none");
        } finally {
            vi.useRealTimers();
        }
    });
    it("_reset() removes event listeners \u2014 no popup after reset", () => {
        FeatureInfoLifecycle.init();
        FeatureInfoLifecycle._reset();
        dispatchFeatureClick();
        expect(document.querySelectorAll(".gl-poi-popup").length).toBe(0);
    });
    // 🛑 Turned off while a tooltip was on screen: the next hover — its `leave` — was ignored
    // like any other event, and the tooltip stayed stuck over the map.
    it("turned off while a tooltip is shown: the next hover takes it down", () => {
        FeatureInfoLifecycle.init();
        dispatchFeatureHover("move");
        expect(document.querySelector<HTMLElement>(".gl-fi-tooltip")?.style.display).not.toBe(
            "none"
        );
        configGet.mockImplementation((k: unknown) =>
            k === "modules.feature-info" ? { enabled: false } : undefined
        );
        dispatchFeatureHover("leave");
        const tt = document.querySelector<HTMLElement>(".gl-fi-tooltip");
        expect(!tt || tt.style.display === "none").toBe(true);
    });
    it("respects capability disabled state (enabled: false)", () => {
        configGet.mockImplementation((k: unknown) =>
            k === "modules.feature-info" ? { enabled: false } : undefined
        );
        FeatureInfoLifecycle.init();
        dispatchFeatureClick();
        expect(document.querySelectorAll(".gl-poi-popup").length).toBe(0);
    });
});
