import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
    handleHover,
    destroyTooltip,
} from "../../../src/capabilities/feature-info/surfaces/tooltip.js";

type HoverDetail = Parameters<typeof handleHover>[0];
const g = globalThis as Record<string, unknown>;
/**
 * Default declaration for the cases testing the tooltip's MECHANICS —
 * creation, position, stacking, escaping — and not field resolution.
 *
 * ⚠️ These cases called `stubGeoLeaf()` with no argument and leaned on a
 * fallback showing an undeclared layer's FIRST property: a third spelling of
 * the same implicit rule, which the popup and the panel each wrote
 * differently. The decision removes it.
 */
const DEFAULT_TOOLTIP = { tooltip: [{ field: "name" }] };

function stubGeoLeaf(binding: unknown = DEFAULT_TOOLTIP) {
    g.GeoLeaf = {
        GeoJSON: {
            getLayerConfig: (id: string) =>
                id === "l1" && binding ? { capabilities: { "feature-info": binding } } : null,
        },
        Core: {
            getMap: () => ({ getNativeMap: () => ({ getContainer: () => document.body }) }),
        },
    };
}
const MOVE: HoverDetail = {
    layerId: "l1",
    properties: { name: "Vall\xE9e verte" },
    point: { x: 50, y: 80 },
    zIndex: 0,
    phase: "move",
};
const LEAVE: HoverDetail = { ...MOVE, properties: {}, phase: "leave" };
function tt() {
    return document.querySelector(".gl-fi-tooltip") as HTMLElement;
}
describe("handleHover()", () => {
    beforeEach(() => stubGeoLeaf());
    afterEach(() => {
        destroyTooltip();
        delete g.GeoLeaf;
    });
    it("creates the tooltip element on move", () => {
        handleHover(MOVE);
        expect(tt()).not.toBeNull();
    });
    it("positions the tooltip at the pointer", () => {
        handleHover(MOVE);
        const el = tt();
        expect(el.style.left).toBe("50px");
        expect(el.style.top).toBe("80px");
    });
    // 🛑 Centred on the pointer, a tooltip near an edge ran off the screen — "ur Nord" for
    // "Secteur Nord" at a phone's left edge. Its box is kept inside the map's container.
    describe("kept inside the map", () => {
        let restore: () => void;
        beforeEach(() => {
            Object.defineProperty(document.body, "clientWidth", { value: 400, configurable: true });
            Object.defineProperty(document.body, "clientHeight", {
                value: 800,
                configurable: true,
            });
            const real = HTMLElement.prototype.getBoundingClientRect;
            HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
                return this.classList?.contains("gl-fi-tooltip")
                    ? ({
                          width: 120,
                          height: 30,
                          left: 0,
                          top: 0,
                          right: 120,
                          bottom: 30,
                      } as DOMRect)
                    : real.call(this);
            };
            restore = () => {
                HTMLElement.prototype.getBoundingClientRect = real;
                delete (document.body as { clientWidth?: number }).clientWidth;
                delete (document.body as { clientHeight?: number }).clientHeight;
            };
        });
        afterEach(() => restore());

        it("near the left edge, its centre is moved in so the box stays on screen", () => {
            handleHover({ ...MOVE, point: { x: 10, y: 300 } });
            expect(parseFloat(tt().style.left)).toBeGreaterThanOrEqual(64);
        });

        it("near the right edge, the same from the other side", () => {
            handleHover({ ...MOVE, point: { x: 395, y: 300 } });
            expect(parseFloat(tt().style.left)).toBeLessThanOrEqual(336);
        });

        it("away from the edges, it stays on the pointer", () => {
            handleHover({ ...MOVE, point: { x: 200, y: 300 } });
            expect(tt().style.left).toBe("200px");
        });
    });

    it("shows the property value as plain text (no detail table)", () => {
        handleHover(MOVE);
        const el = tt();
        expect(el.querySelector("table")).toBeNull();
        expect(el.textContent).toContain("Vall\xE9e verte");
    });
    it("joins multiple fields with ' | '", () => {
        stubGeoLeaf({ tooltip: [{ field: "name" }, { field: "area" }] });
        handleHover({ ...MOVE, properties: { name: "Lac", area: 42 } });
        expect(tt().textContent).toBe("Lac | 42");
    });
    it("hides the tooltip shortly after leave — time to reach it (WCAG 1.4.13)", () => {
        vi.useFakeTimers();
        try {
            handleHover(MOVE);
            handleHover(LEAVE);
            expect(tt().style.display).not.toBe("none");
            vi.runAllTimers();
            expect(tt().style.display).toBe("none");
        } finally {
            vi.useRealTimers();
        }
    });
    it("🛑 hoverable — the pointer on the tooltip keeps it, leaving it hides it", () => {
        vi.useFakeTimers();
        try {
            handleHover(MOVE);
            handleHover(LEAVE);
            tt().dispatchEvent(new Event("mouseenter"));
            vi.runAllTimers();
            expect(tt().style.display).not.toBe("none");
            tt().dispatchEvent(new Event("mouseleave"));
            expect(tt().style.display).toBe("none");
        } finally {
            vi.useRealTimers();
        }
    });
    it("🛑 dismissible — Escape hides it, and it stays hidden until this hover ends", () => {
        handleHover(MOVE);
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
        expect(tt().style.display).toBe("none");
        handleHover(MOVE);
        expect(tt().style.display).toBe("none");
        handleHover(LEAVE);
        handleHover(MOVE);
        expect(tt().style.display).not.toBe("none");
    });
    it("suppresses the tooltip when binding.tooltip === false", () => {
        stubGeoLeaf({ tooltip: false });
        handleHover(MOVE);
        expect(tt()).toBeNull();
    });
    it("keeps only the highest-zIndex layer when layers overlap", () => {
        handleHover({ ...MOVE, zIndex: 0, properties: { name: "Basse" } });
        handleHover({ ...MOVE, zIndex: 5, properties: { name: "Haute" } });
        expect(tt().textContent).toContain("Haute");
    });
    it("skips image and action fields (degraded, not rendered)", () => {
        stubGeoLeaf({
            tooltip: [
                { field: "photo", type: "image" },
                { field: "cta", type: "action", actionId: "x", label: "Ouvrir" },
                { field: "name" },
            ],
        });
        handleHover({
            ...MOVE,
            properties: { photo: "https://e.com/a.jpg", cta: "y", name: "Lac" },
        });
        const el = tt();
        expect(el.querySelector("img")).toBeNull();
        expect(el.textContent).toBe("Lac");
    });
    it("renders a url field as escaped text \u2014 no <a>", () => {
        stubGeoLeaf({ tooltip: [{ field: "site", type: "url" }] });
        handleHover({ ...MOVE, properties: { site: "https://example.com" } });
        const el = tt();
        expect(el.querySelector("a")).toBeNull();
        expect(el.textContent).toContain("https://example.com");
    });
    it("HTML-escapes field values", () => {
        stubGeoLeaf({ tooltip: [{ field: "name" }] });
        handleHover({ ...MOVE, properties: { name: "<b>x</b>" } });
        const el = tt();
        expect(el.querySelector("b")).toBeNull();
        expect(el.textContent).toContain("<b>x</b>");
    });
    it("does not show the tooltip when nothing is displayable", () => {
        stubGeoLeaf({ tooltip: [{ field: "missing" }] });
        handleHover({ ...MOVE, properties: {} });
        expect(tt()).toBeNull();
    });
    // ⚠️ FLIPPED on 02/08/2026. This case asserted "no binding ⟹ show the
    // first property". The implicit fallback in its third spelling, the
    // tooltip's. It now asserts the opposite.
    it("ne montre RIEN quand la couche ne déclare aucune infobulle", () => {
        stubGeoLeaf(null);
        handleHover({ ...MOVE, properties: { title: "Sans déclaration" } });
        expect(tt()).toBeNull();
    });
});
describe("destroyTooltip()", () => {
    beforeEach(() => stubGeoLeaf());
    afterEach(() => {
        delete g.GeoLeaf;
    });
    it("removes the tooltip element from the DOM", () => {
        handleHover(MOVE);
        destroyTooltip();
        expect(tt()).toBeNull();
    });
});
