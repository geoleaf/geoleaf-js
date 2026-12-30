/**
 * Tests for `area-selector.ts` — the rectangle drawn, adjusted and moved on the map, with a mouse
 * and with a finger, and told at each release.
 */
import { installMockGeoLeaf, uninstallMockGeoLeaf } from "./setup.js";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createAreaSelector, type EmpriseResult } from "../area-selector.js";

// ---------------------------------------------------------------------------
// Harness
// ---------------------------------------------------------------------------

const RECT = { left: 0, top: 0, width: 400, height: 300, right: 400, bottom: 300 };

let container: HTMLElement;
let onArea: ReturnType<typeof vi.fn<(area: EmpriseResult) => void>>;

function setup() {
    container = document.createElement("div");
    container.getBoundingClientRect = () => RECT as DOMRect;
    document.body.appendChild(container);
    onArea = vi.fn();
    const sel = createAreaSelector(container, onArea);
    sel.activate();
    return { sel, overlay: container.querySelector(".gl-emprise-overlay") as HTMLElement };
}

/** Reads the rectangle back from the DOM, in the same px frame the handlers use. */
function readRect(): { x: number; y: number; w: number; h: number } {
    const el = container.querySelector(".gl-emprise-rect") as HTMLElement;
    return {
        x: parseFloat(el.style.left || "0"),
        y: parseFloat(el.style.top || "0"),
        w: parseFloat(el.style.width || "0"),
        h: parseFloat(el.style.height || "0"),
    };
}

function mouse(type: string, target: EventTarget, clientX: number, clientY: number, button = 0) {
    target.dispatchEvent(new MouseEvent(type, { clientX, clientY, button, bubbles: true }));
}

/** Draws a rectangle with the mouse and leaves the selector in the `drawn` phase. */
function drawWithMouse(overlay: HTMLElement) {
    mouse("mousedown", overlay, 50, 50);
    mouse("mousemove", document, 250, 200);
    mouse("mouseup", document, 250, 200);
}

beforeEach(() => {
    vi.restoreAllMocks();
    // One pixel is a hundredth of a degree: an area told can be read back in pixels.
    installMockGeoLeaf({
        nativeMap: { unproject: ([x, y]: [number, number]) => ({ lng: x / 100, lat: -y / 100 }) },
    });
});

afterEach(() => {
    container.remove();
    uninstallMockGeoLeaf();
});

// ---------------------------------------------------------------------------
// Mouse — the behaviour the refactor must not move
// ---------------------------------------------------------------------------

describe("area selector — mouse (non-regression net)", () => {
    it("draws a rectangle, reveals the handles and tells the area", () => {
        const { overlay } = setup();
        drawWithMouse(overlay);

        expect(readRect()).toEqual({ x: 50, y: 50, w: 200, h: 150 });
        expect(onArea).toHaveBeenCalledTimes(1);
        expect(onArea.mock.calls[0]![0]).toMatchObject({
            bbox: { minLng: 0.5, maxLng: 2.5, minLat: -2, maxLat: -0.5 },
            orientation: "landscape",
        });
        const handle = container.querySelector(".gl-emprise-handle--br") as HTMLElement;
        expect(handle.style.display).toBe("block");
    });

    it("discards a rectangle smaller than the minimum instead of keeping a sliver", () => {
        const { overlay } = setup();
        mouse("mousedown", overlay, 50, 50);
        mouse("mousemove", document, 53, 52);
        mouse("mouseup", document, 53, 52);

        expect(onArea).not.toHaveBeenCalled();
    });

    it("a right button does not start a drawing", () => {
        const { overlay } = setup();
        mouse("mousedown", overlay, 50, 50, 2);
        mouse("mousemove", document, 250, 200);
        mouse("mouseup", document, 250, 200);

        expect(onArea).not.toHaveBeenCalled();
    });

    it("resizes from a corner handle once drawn", () => {
        const { overlay } = setup();
        drawWithMouse(overlay);
        const br = container.querySelector(".gl-emprise-handle--br") as HTMLElement;

        mouse("mousedown", br, 250, 200);
        mouse("mousemove", document, 300, 250);
        mouse("mouseup", document, 300, 250);

        // The bottom-right corner follows the pointer; the origin does not move.
        expect(readRect()).toEqual({ x: 50, y: 50, w: 250, h: 200 });
    });

    it("moves the whole rectangle when dragging its interior", () => {
        const { overlay } = setup();
        drawWithMouse(overlay);
        const rect = container.querySelector(".gl-emprise-rect") as HTMLElement;

        mouse("mousedown", rect, 100, 100);
        mouse("mousemove", document, 130, 120);
        mouse("mouseup", document, 130, 120);

        // Translated by (+30, +20), same size.
        expect(readRect()).toEqual({ x: 80, y: 70, w: 200, h: 150 });
    });

    it("tells the area again once adjusted, and says nothing of a plain press", () => {
        const { overlay } = setup();
        drawWithMouse(overlay);
        onArea.mockClear();
        const br = container.querySelector(".gl-emprise-handle--br") as HTMLElement;
        mouse("mousedown", br, 250, 200);
        mouse("mousemove", document, 300, 250);
        expect(onArea).not.toHaveBeenCalled();
        mouse("mouseup", document, 300, 250);
        expect(onArea.mock.calls[0]![0].bbox).toMatchObject({ minLng: 0.5, maxLng: 3 });
        mouse("mouseup", document, 300, 250);
        expect(onArea).toHaveBeenCalledTimes(1);
    });
});

// ---------------------------------------------------------------------------
// Touch — drawing already worked; everything else was INERT
// ---------------------------------------------------------------------------

/** Fires a TouchEvent with a single finger at (cx, cy). */
function touch(type: string, target: EventTarget, cx: number, cy: number) {
    target.dispatchEvent(
        new TouchEvent(type, {
            touches: type === "touchend" ? [] : ([{ clientX: cx, clientY: cy }] as never),
            bubbles: true,
            cancelable: true,
        })
    );
}

/** Draws a rectangle with a finger and leaves the selector in the `drawn` phase. */
function drawWithTouch(overlay: HTMLElement) {
    touch("touchstart", overlay, 50, 50);
    touch("touchmove", overlay, 250, 200);
    touch("touchend", overlay, 250, 200);
}

describe("area selector — touch", () => {
    it("draws a rectangle with a finger (this part already worked)", () => {
        const { overlay } = setup();
        drawWithTouch(overlay);
        expect(readRect()).toEqual({ x: 50, y: 50, w: 200, h: 150 });
        expect(onArea).toHaveBeenCalledTimes(1);
    });

    it("🛑 resizes from a corner handle — the branch that was unreachable with a finger", () => {
        const { overlay } = setup();
        drawWithTouch(overlay);
        const br = container.querySelector(".gl-emprise-handle--br") as HTMLElement;

        // Before the fix, `_onTouchStart` bailed on `phase !== "drawn"` and
        // `_onTouchMove` on `phase === "drawing"`: these two lines did NOTHING.
        touch("touchstart", br, 250, 200);
        touch("touchmove", overlay, 300, 250);
        touch("touchend", overlay, 300, 250);

        expect(readRect()).toEqual({ x: 50, y: 50, w: 250, h: 200 });
    });

    it("🛑 moves the whole rectangle — the other branch that was unreachable", () => {
        const { overlay } = setup();
        drawWithTouch(overlay);
        const rect = container.querySelector(".gl-emprise-rect") as HTMLElement;

        touch("touchstart", rect, 100, 100);
        touch("touchmove", overlay, 130, 120);
        touch("touchend", overlay, 130, 120);

        expect(readRect()).toEqual({ x: 80, y: 70, w: 200, h: 150 });
    });

    it("ignores a two-finger press so the map keeps its pinch", () => {
        const { overlay } = setup();
        overlay.dispatchEvent(
            new TouchEvent("touchstart", {
                touches: [
                    { clientX: 50, clientY: 50 },
                    { clientX: 200, clientY: 200 },
                ] as never,
                bubbles: true,
                cancelable: true,
            })
        );
        touch("touchmove", overlay, 250, 200);
        touch("touchend", overlay, 250, 200);

        expect(onArea).not.toHaveBeenCalled();
    });

    it("🛑 `touchcancel` releases the gesture — otherwise it stayed armed for good", () => {
        const { overlay } = setup();
        drawWithTouch(overlay);
        const br = container.querySelector(".gl-emprise-handle--br") as HTMLElement;

        touch("touchstart", br, 250, 200);
        overlay.dispatchEvent(new TouchEvent("touchcancel", { touches: [], bubbles: true }));

        // The gesture is released: a later movement no longer resizes anything.
        mouse("mousemove", document, 350, 290);
        expect(readRect()).toEqual({ x: 50, y: 50, w: 200, h: 150 });
    });
});

// `deactivate()` only HIDES the overlay: every print flow left one in the map container, and a
// flow still open when the application was unmounted left it displayed, its listeners on
// `document` — measured in a real browser.
describe("destroy — the overlay leaves the map container", () => {
    beforeEach(() => {
        document.body.innerHTML = "";
    });

    it("🛑 removes the overlay, where deactivate() only hides it", () => {
        const { sel } = setup();
        sel.deactivate();
        expect(container.querySelectorAll(".gl-emprise-overlay")).toHaveLength(1);

        sel.destroy();
        expect(container.querySelectorAll(".gl-emprise-overlay")).toHaveLength(0);
    });

    it("🛑 gives the document listeners back when called on an ACTIVE selector", () => {
        const { sel, overlay } = setup();
        mouse("mousedown", overlay, 50, 50);
        sel.destroy();
        mouse("mousemove", document, 250, 200);
        mouse("mouseup", document, 250, 200);
        expect(onArea).not.toHaveBeenCalled();
    });
});
