/**
 * Tests for src/kernel/layer-manager/attach-toggle.ts
 * Branch coverage: attachToggleHandler, all toggle/lazy paths
 *
 * ⚠️ Named `-sprint2` at the mirror realignment: arriving from
 * `__tests__/layers/`, it collided as a FILE with
 * `layer-manager/attach-toggle.test.ts` — two branch-coverage suites on the
 * same module, under two folders of which one named nothing (`layers/`).
 * Unlike the two strict duplicates of that pass, these two cover really
 * distinct axes: nothing to merge here, only a name to disambiguate. The
 * name's suffix is historical, not a counter — same pattern as
 * `basemaps/registry-sprint2.test.ts`.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";
const mockGeoJSONCore = vi.hoisted(() => ({
    hideLayer: vi.fn(),
    showLayer: vi.fn(),
    getLayerById: vi.fn(),
}));
const mockThemeApplierCore = vi.hoisted(() => ({}) as { _loadLayerFromProfile?: unknown });
const mockLog = vi.hoisted(() => ({
    warn: vi.fn(),
    info: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
}));

vi.mock("../../src/kernel/geojson/core.js", () => ({ GeoJSONCore: mockGeoJSONCore }));
vi.mock("../../src/kernel/themes/theme-applier/core.js", () => ({
    ThemeApplierCore: mockThemeApplierCore,
}));
vi.mock("../../src/utils/log/index.js", () => ({ Log: mockLog }));

import { attachToggleHandler } from "../../src/kernel/layer-manager/attach-toggle.js";

// ─── helpers ────────────────────────────────────────────────────────────────

type ClickHandler = (e: Event) => void;
/** The Leaflet global some environments expose — only the `DomEvent.on` spy is read. */
type LeafletGlobal = {
    DomEvent?: { on: Mock<(el: unknown, ev: string, handler: ClickHandler) => void> };
};
/** Reads `window.L` without widening `Window` for the whole test project. */
const leafletGlobal = () => (window as Window & { L?: LeafletGlobal }).L;

function makeToggleBtn(overrides: { _toggleHandlerAttached?: boolean } = {}) {
    return {
        closest: vi.fn(() => null),
        querySelector: vi.fn(() => null),
        parentElement: null as { querySelector: Mock<(q: string) => unknown> } | null,
        getAttribute: vi.fn((attr: string) => (attr === "aria-pressed" ? "true" : null)),
        setAttribute: vi.fn(),
        removeAttribute: vi.fn(),
        removeEventListener: vi.fn(),
        addEventListener: vi.fn<(type: string, listener: ClickHandler) => void>(),
        classList: { add: vi.fn(), remove: vi.fn(), contains: vi.fn() },
        disabled: false,
        _toggleHandlerAttached: false,
        _isToggling: false,
        ...overrides,
    };
}

/**
 * After calling attachToggleHandler(btn, ...), retrieve the registered click handler.
 * The source uses L.DomEvent.on when available (from global mock), so we check there first.
 */
function getClickHandler(btn: ReturnType<typeof makeToggleBtn>): ClickHandler | null {
    const L = leafletGlobal();
    if (L && L.DomEvent && L.DomEvent.on && L.DomEvent.on.mock) {
        const call = [...L.DomEvent.on.mock.calls]
            .reverse()
            .find(([el, ev]) => el === btn && ev === "click");
        if (call) return call[2];
    }
    // Fallback: addEventListener
    const call = btn.addEventListener.mock.calls.find(([ev]) => ev === "click");
    return call ? call[1] : null;
}

// ─── tests ──────────────────────────────────────────────────────────────────

describe("layer-manager/attach-toggle — branch coverage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        delete mockThemeApplierCore._loadLayerFromProfile;
        // Clear DomEvent mock between tests
        const L = leafletGlobal();
        if (L && L.DomEvent) {
            L.DomEvent.on.mockClear();
        }
    });

    describe("attachToggleHandler — guard", () => {
        it("returns without attaching if handler already attached", () => {
            const btn = makeToggleBtn({ _toggleHandlerAttached: true });
            attachToggleHandler(btn as never, "lyr1", () => true);
            // Handler must NOT be registered — check both paths
            const L = leafletGlobal();
            const domEventCalled =
                L && L.DomEvent && L.DomEvent.on && L.DomEvent.on.mock
                    ? L.DomEvent.on.mock.calls.some(([el]) => el === btn)
                    : false;
            expect(domEventCalled).toBe(false);
            // Also confirm addEventListener wasn't used as fallback
            expect(btn.addEventListener).not.toHaveBeenCalled();
        });

        it("sets _toggleHandlerAttached = true after first attach", () => {
            const btn = makeToggleBtn();
            attachToggleHandler(btn as never, "lyr1", () => true);
            expect(btn._toggleHandlerAttached).toBe(true);
        });
    });

    describe("attachToggleHandler — toggle visible → hide", () => {
        it("calls GeoJSONCore.hideLayer when layer is visible (checkVisibility = true)", () => {
            const btn = makeToggleBtn();
            mockGeoJSONCore.getLayerById.mockReturnValue({ visible: true });

            attachToggleHandler(btn as never, "lyr1", () => true);
            const handler = getClickHandler(btn) as ClickHandler;
            expect(handler).toBeDefined();
            handler(new Event("click"));

            expect(mockGeoJSONCore.hideLayer).toHaveBeenCalledWith("lyr1");
        });

        it("sets aria-pressed to false after hide", () => {
            const btn = makeToggleBtn();
            mockGeoJSONCore.getLayerById.mockReturnValue({ visible: true });

            attachToggleHandler(btn as never, "lyr1", () => true);
            const handler = getClickHandler(btn) as ClickHandler;
            handler(new Event("click"));

            expect(btn.setAttribute).toHaveBeenCalledWith("aria-pressed", "false");
        });
    });

    describe("attachToggleHandler — toggle not visible → show", () => {
        it("calls GeoJSONCore.showLayer when layer is not visible (checkVisibility = false)", () => {
            const btn = makeToggleBtn();
            mockGeoJSONCore.getLayerById.mockReturnValue({ visible: false });

            attachToggleHandler(btn as never, "lyr1", () => false);
            const handler = getClickHandler(btn) as ClickHandler;
            handler(new Event("click"));

            expect(mockGeoJSONCore.showLayer).toHaveBeenCalledWith("lyr1");
        });

        it("sets aria-pressed to true after show", () => {
            const btn = makeToggleBtn();
            mockGeoJSONCore.getLayerById.mockReturnValue({ visible: false });

            attachToggleHandler(btn as never, "lyr1", () => false);
            const handler = getClickHandler(btn) as ClickHandler;
            handler(new Event("click"));

            expect(btn.setAttribute).toHaveBeenCalledWith("aria-pressed", "true");
        });
    });

    describe("attachToggleHandler — _isToggling debounce guard", () => {
        it("blocks a second synchronous click while _isToggling is set", () => {
            const btn = makeToggleBtn();
            mockGeoJSONCore.getLayerById.mockReturnValue({ visible: true });

            attachToggleHandler(btn as never, "lyr1", () => true);
            const handler = getClickHandler(btn) as ClickHandler;

            handler(new Event("click")); // first click sets _isToggling = true
            handler(new Event("click")); // second click blocked

            expect(mockGeoJSONCore.hideLayer).toHaveBeenCalledTimes(1);
        });
    });

    describe("_handleLazyLoad", () => {
        it("warns and returns when ThemeApplierCore._loadLayerFromProfile is null", () => {
            const btn = makeToggleBtn();
            mockGeoJSONCore.getLayerById.mockReturnValue(null); // no layer → lazy load
            mockThemeApplierCore._loadLayerFromProfile = null;

            attachToggleHandler(btn as never, "lyr1", () => false);
            const handler = getClickHandler(btn) as ClickHandler;
            handler(new Event("click"));

            expect(mockLog.warn).toHaveBeenCalled();
            expect(mockGeoJSONCore.showLayer).not.toHaveBeenCalled();
        });

        it("warns and returns when ThemeApplierCore._loadLayerFromProfile is not set", () => {
            const btn = makeToggleBtn();
            mockGeoJSONCore.getLayerById.mockReturnValue(null);
            // _loadLayerFromProfile not set

            attachToggleHandler(btn as never, "lyr1", () => false);
            const handler = getClickHandler(btn) as ClickHandler;
            handler(new Event("click"));

            expect(mockLog.warn).toHaveBeenCalled();
        });

        it("calls _loadLayerFromProfile when available (success path)", async () => {
            const btn = makeToggleBtn();
            mockGeoJSONCore.getLayerById.mockReturnValue(null);
            const fakeLayer = { id: "lyr1" };
            const loaderFn = vi.fn(() => Promise.resolve(fakeLayer));
            mockThemeApplierCore._loadLayerFromProfile = loaderFn;

            attachToggleHandler(btn as never, "lyr1", () => false);
            const handler = getClickHandler(btn) as ClickHandler;
            handler(new Event("click"));

            await Promise.resolve();

            expect(loaderFn).toHaveBeenCalledWith("lyr1");
        });

        it("logs error when _loadLayerFromProfile rejects", async () => {
            const btn = makeToggleBtn();
            mockGeoJSONCore.getLayerById.mockReturnValue(null);
            const loaderFn = vi.fn(() => Promise.reject(new Error("load failed")));
            mockThemeApplierCore._loadLayerFromProfile = loaderFn;

            attachToggleHandler(btn as never, "lyr1", () => false);
            const handler = getClickHandler(btn) as ClickHandler;
            handler(new Event("click"));

            // Flush promise chain: rejection + catch
            await new Promise((resolve) => setTimeout(resolve, 0));

            expect(mockLog.error).toHaveBeenCalled();
        });
    });

    describe("_afterLazyLoadSuccess", () => {
        it("warns and returns early when loadedLayer is null", async () => {
            const btn = makeToggleBtn();
            mockGeoJSONCore.getLayerById.mockReturnValue(null);
            const loaderFn = vi.fn(() => Promise.resolve(null)); // null loaded layer
            mockThemeApplierCore._loadLayerFromProfile = loaderFn;

            attachToggleHandler(btn as never, "lyr1", () => false);
            const handler = getClickHandler(btn) as ClickHandler;
            handler(new Event("click"));

            await new Promise((resolve) => setTimeout(resolve, 0));

            expect(mockLog.warn).toHaveBeenCalled();
        });

        it("shows layer after successful load", async () => {
            const btn = makeToggleBtn();
            mockGeoJSONCore.getLayerById
                .mockReturnValueOnce(null) // first call: no layer → lazy load
                .mockReturnValue({ visible: false }); // second call: in _enableLabelBtnIfApplicable
            const fakeLayer = { id: "lyr1" };
            const loaderFn = vi.fn(() => Promise.resolve(fakeLayer));
            mockThemeApplierCore._loadLayerFromProfile = loaderFn;

            attachToggleHandler(btn as never, "lyr1", () => false);
            const handler = getClickHandler(btn) as ClickHandler;
            handler(new Event("click"));

            await new Promise((resolve) => setTimeout(resolve, 0));

            expect(mockGeoJSONCore.showLayer).toHaveBeenCalledWith("lyr1");
        });
    });

    describe("_findLabelBtn", () => {
        it("finds label toggle button via parentElement.querySelector fallback", () => {
            const labelBtn = { disabled: true, classList: { remove: vi.fn() } };
            const btn = makeToggleBtn();
            // parentElement with label toggle
            btn.parentElement = {
                querySelector: vi.fn((q: string) =>
                    q === ".gl-layer-manager__label-toggle" ? labelBtn : null
                ),
            };

            mockGeoJSONCore.getLayerById.mockReturnValue({ visible: false, currentStyle: null });

            attachToggleHandler(btn as never, "lyr1", () => false);
            const handler = getClickHandler(btn) as ClickHandler;
            handler(new Event("click"));

            expect(btn.parentElement.querySelector).toHaveBeenCalledWith(
                ".gl-layer-manager__label-toggle"
            );
        });

        it("finds label btn via DOM [data-layer-id] element", () => {
            const labelBtn = document.createElement("button");
            labelBtn.className = "gl-layer-manager__label-toggle";
            const layerItem = document.createElement("div");
            layerItem.setAttribute("data-layer-id", "domLyr");
            layerItem.appendChild(labelBtn);
            document.body.appendChild(layerItem);

            const btn = makeToggleBtn();
            mockGeoJSONCore.getLayerById.mockReturnValue({ visible: true });

            attachToggleHandler(btn as never, "domLyr", () => true);
            const handler = getClickHandler(btn) as ClickHandler;
            handler(new Event("click"));

            expect(mockGeoJSONCore.hideLayer).toHaveBeenCalledWith("domLyr");
            document.body.removeChild(layerItem);
        });

        it("warns when label button not found during hide", () => {
            const btn = makeToggleBtn(); // no parentElement
            mockGeoJSONCore.getLayerById.mockReturnValue({ visible: true });

            attachToggleHandler(btn as never, "lyr1", () => true);
            const handler = getClickHandler(btn) as ClickHandler;
            handler(new Event("click"));

            // warn is called for "Label button NOT FOUND"
            expect(mockLog.warn).toHaveBeenCalled();
        });
    });

    describe("L.DomEvent availability", () => {
        it("attaches click handler (via L.DomEvent.on or addEventListener)", () => {
            const btn = makeToggleBtn();
            mockGeoJSONCore.getLayerById.mockReturnValue({ visible: true });

            attachToggleHandler(btn as never, "lyr1", () => true);

            // Handler must be attached via one of the two mechanisms
            const handler = getClickHandler(btn);
            expect(handler).toBeInstanceOf(Function);
        });
    });
});
