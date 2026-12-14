/**
 * The legend of a layer whose style rounds its polygons (`cornerRadius`) draws its swatches
 * with rounded corners — and only where the map does: the map takes ONE radius per layer, the
 * default style's, so a style rule's own radius is drawn nowhere.
 */
import { describe, expect, it } from "vitest";

import { LegendGenerator } from "../../../src/capabilities/legend/legend-generator.js";
import { _LegendSymbols } from "../../../src/kernel/ui/legend-symbols.js";

type Symbol = Record<string, unknown>;

/** The symbols of a style's legend — never empty, so no assertion passes on nothing. */
function symbolsOf(styleData: Record<string, unknown>): Symbol[] {
    const withLegend = { legend: { label: "Couche" }, ...styleData };
    const legend = LegendGenerator.generateLegendFromStyle(withLegend as never, "polygon", null);
    const symbols = (legend?.sections[0]?.items ?? []).map((item) => item.symbol as Symbol);
    expect(symbols.length).toBeGreaterThan(0);
    return symbols;
}

function render(symbol: Symbol): HTMLElement | SVGElement {
    const container = document.createElement("div");
    return _LegendSymbols.renderSymbol(container, symbol as never);
}

const RULE = { when: { field: "type", operator: "==", value: "park" } };

describe("the polygon symbol of a rounded style", () => {
    it("is marked rounded when the style declares a radius", () => {
        const [symbol] = symbolsOf({ style: { fillColor: "#336699", cornerRadius: 25 } });
        expect(symbol?.rounded).toBe(true);
    });

    it("is not marked for an absent or zero radius", () => {
        expect(symbolsOf({ style: { fillColor: "#336699" } })[0]?.rounded).toBeUndefined();
        expect(
            symbolsOf({ style: { fillColor: "#336699", cornerRadius: 0 } })[0]?.rounded
        ).toBeUndefined();
    });

    it("gives every rule entry the default style's radius, as the map does", () => {
        const symbols = symbolsOf({
            style: { fillColor: "#336699", cornerRadius: 25 },
            styleRules: [{ ...RULE, style: { fillColor: "#00ff00" }, legend: { label: "Parc" } }],
        });
        expect(symbols.every((s) => s.rounded === true)).toBe(true);
    });

    it("draws no rounding from a rule's own radius, which the map ignores", () => {
        const symbols = symbolsOf({
            style: { fillColor: "#336699" },
            styleRules: [{ ...RULE, style: { cornerRadius: 80 }, legend: { label: "Parc" } }],
        });
        expect(symbols.some((s) => s.rounded === true)).toBe(false);
    });
});

describe("the rendered swatch", () => {
    it("rounds the plain swatch", () => {
        const el = render({ type: "polygon", fillColor: "#336699", rounded: true }) as HTMLElement;
        expect(el.style.borderRadius).toBe("4px");
    });

    it("rounds the SVG swatch drawn for a hatched fill", () => {
        const svg = render({
            type: "polygon",
            fillColor: "#336699",
            rounded: true,
            hatch: { enabled: true, type: "diagonal" },
        });
        const rect = svg.querySelector("rect");
        expect(rect?.getAttribute("rx")).toBe("4");
        expect(rect?.getAttribute("ry")).toBe("4");
    });

    it("keeps square corners without the mark", () => {
        const el = render({ type: "polygon", fillColor: "#336699" }) as HTMLElement;
        expect(el.style.borderRadius).toBe("");
    });
});
