/**
 * The pill's two scroll arrows stay out of the Tab order.
 *
 * ## The defect
 *
 * The arrows are pointer affordances that fade in and out with the scroll position (opacity,
 * visibility and pointer events, over a 0.25 s transition). They were in the Tab order: a
 * keyboard user tabbing past the toolbar landed on « scroll down » while it was fading out, and
 * the focus stayed on a button no one could see (WCAG 2.4.11).
 *
 * ## What the gate demands
 *
 * Both arrows carry `tabIndex = -1`. The keyboard needs neither: it moves through the toolbar
 * with the arrow keys (roving tabindex), and each focused button scrolls itself into view.
 */
import { describe, it, expect, vi, afterEach } from "vitest";

vi.mock("../../src/utils/i18n/i18n.js", () => ({
    getLabel: (k: string) => k,
}));

const globalView = globalThis as unknown as { GeoLeaf?: unknown };

afterEach(() => {
    delete globalView.GeoLeaf;
    document.body.innerHTML = "";
    vi.resetModules();
});

describe("mobile-toolbar-pill — scroll arrows", () => {
    it("both arrows are out of the Tab order, and still buttons with a name", async () => {
        globalView.GeoLeaf = {
            registry: { getAll: () => [] },
            plugins: { getLazyUISlots: () => [] },
        };
        const { domState } = await import("../../src/kernel/ui/mobile/mobile-toolbar-state.js");
        domState.options = { glMain: document.createElement("div") };
        const { createToolbarDom } =
            await import("../../src/kernel/ui/mobile/mobile-toolbar-pill.js");
        const wrapper = createToolbarDom();

        const arrows = [...wrapper.querySelectorAll<HTMLButtonElement>(".gl-map-toolbar__nav")];
        expect(arrows.map((a) => a.getAttribute("aria-label"))).toEqual([
            "aria.toolbar.scroll_up",
            "aria.toolbar.scroll_down",
        ]);
        expect(arrows.map((a) => a.tabIndex)).toEqual([-1, -1]);
    });
});
