/**
 * The legend of proportional symbols: round values, each drawn at the radius the map gives it
 * (the AREA follows the value), nested on one baseline, with their values read out to a screen
 * reader. The legend reads the style DOCUMENT: it must draw the scale the layer was resolved on.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Legend } from "../../../src/capabilities/legend/legend.js";
import { LegendGenerator } from "../../../src/capabilities/legend/legend-generator.js";
import { proportionalLegendSection } from "../../../src/capabilities/legend/legend-proportional.js";
import { _LegendSymbols } from "../../../src/kernel/ui/legend-symbols.js";
import { recordResolvedProportional } from "../../../src/kernel/shared/proportional-slot.js";

const SCALE = { field: "pop", maxRadius: 30, maxValue: 2_611_000 };

interface Circle {
    value: number;
    radius: number;
    label: string;
}

function circlesOf(scale: typeof SCALE & { minRadius?: number }): Circle[] {
    return proportionalLegendSection(scale)?.items[0]?.symbol.circles as Circle[];
}

describe("proportionalLegendSection", () => {
    it.each([
        [2_611_000, [2_000_000, 500_000, 100_000]],
        [400, [200, 100, 20]],
        [100, [100, 20, 5]],
        [0.37, [0.2, 0.05, 0.02]],
    ])("rounds the values of a scale up to %d down to 1, 2 or 5 × 10ⁿ", (maxValue, values) => {
        const got = circlesOf({ ...SCALE, maxValue }).map((c) => c.value);
        got.forEach((v, i) => expect(v).toBeCloseTo(values[i] as number));
    });

    it("draws each value at the radius the map gives it", () => {
        for (const c of circlesOf(SCALE)) {
            expect(c.radius).toBeCloseTo(30 * Math.sqrt(c.value / 2_611_000));
        }
    });

    it("never draws under minRadius", () => {
        expect(circlesOf({ ...SCALE, maxValue: 1, minRadius: 12 })[2]?.radius).toBe(12);
    });

    it("lists the values in the item's text, for a screen reader", () => {
        const section = proportionalLegendSection(SCALE);
        expect(section?.title).toContain("pop");
        expect(section?.items[0]?.label.split(" · ")).toHaveLength(3);
        expect(section?.items[0]?.symbol.type).toBe("proportional");
    });
});

describe("the legend generator", () => {
    it("adds a section beside the fill's for a resolved scale, none for lines", () => {
        const doc = {
            id: "s",
            style: { fillColor: "#eee" },
            legend: { label: "Départements" },
            proportional: SCALE,
        };
        const polygons = LegendGenerator.generateLegendFromStyle(doc, "polygon", null);
        expect(polygons?.sections.map((s) => s.items[0]?.symbol.type)).toEqual([
            "polygon",
            "proportional",
        ]);
        const lines = LegendGenerator.generateLegendFromStyle(doc, "line", null);
        expect(lines?.sections).toHaveLength(1);
    });

    // One label for a layer drawn by its measure: it titles the circles, and stood again beside a
    // plain area, which measures nothing.
    it.each(["polygon", "point"])(
        "🛑 does not name a plain %s after the measure its circles say",
        (geometry) => {
            const doc = {
                id: "s",
                style: { fillColor: "#eee" },
                legend: { label: "Population en 2025" },
                legendProportionalLabel: "Population en 2025",
                proportional: SCALE,
            };
            const titles = (more: object): (string | undefined)[] | undefined =>
                LegendGenerator.generateLegendFromStyle(
                    { ...doc, ...more },
                    geometry,
                    null
                )?.sections.map((s) => `${s.title}|${s.items.map((i) => i.symbol.type).join()}`);
            expect(titles({})).toEqual([expect.stringMatching(/2025.*\|proportional$/)]);
            expect(titles({ isProportionalMissing: true })).toEqual([
                expect.stringMatching(/2025.*\|$/),
            ]);
            // Without circles, the label is all there is to say of the layer.
            expect(titles({ proportional: undefined })).toHaveLength(1);
        }
    );

    it("draws no circle for a block whose scale is not known", () => {
        const doc = { id: "s", style: {}, proportional: { field: "pop", maxRadius: 30 } };
        const legend = LegendGenerator.generateLegendFromStyle(doc, "polygon", null);
        expect(legend?.sections.some((s) => s.items[0]?.symbol.type === "proportional")).toBe(
            false
        );
    });
});

describe("the nested circles", () => {
    it("stand on one baseline, largest first, and hide the item's text from the eye", () => {
        const item = document.createElement("div");
        const symbol = document.createElement("div");
        item.appendChild(symbol);
        const section = proportionalLegendSection(SCALE);
        _LegendSymbols.renderSymbol(symbol, section?.items[0] as never);
        const circles = [...symbol.querySelectorAll("circle")];
        expect(circles).toHaveLength(3);
        const bottoms = circles.map(
            (c) => Number(c.getAttribute("cy")) + Number(c.getAttribute("r"))
        );
        expect(new Set(bottoms.map((b) => b.toFixed(6))).size).toBe(1);
        expect(symbol.querySelectorAll("text")).toHaveLength(3);
        expect(item.classList.contains("gl-legend__item--proportional")).toBe(true);
    });

    it("leaves room above the largest circle for its value, written level with its top", () => {
        const symbol = document.createElement("div");
        document.createElement("div").appendChild(symbol);
        _LegendSymbols.renderSymbol(symbol, proportionalLegendSection(SCALE)?.items[0] as never);
        const tops = [...symbol.querySelectorAll("circle")].map(
            (c) => Number(c.getAttribute("cy")) - Number(c.getAttribute("r"))
        );
        // A value's glyphs rise about 8 px above its baseline, drawn 4 px under the line.
        expect(Math.min(...tops)).toBeGreaterThanOrEqual(5);
    });

    it("keeps the values of near circles apart, each leader still starting at its circle's top", () => {
        const symbol = document.createElement("div");
        document.createElement("div").appendChild(symbol);
        // The two small circles' tops are 2 px apart: their values would print over each other.
        const circles = [
            { value: 100_000, radius: 30, label: "100 000" },
            { value: 20_000, radius: 4, label: "20 000" },
            { value: 10_000, radius: 3, label: "10 000" },
        ];
        _LegendSymbols.renderSymbol(symbol, { symbol: { type: "proportional", circles } } as never);
        const ys = [...symbol.querySelectorAll("text")].map((t) => Number(t.getAttribute("y")));
        const sorted = [...ys].sort((a, b) => a - b);
        for (let i = 1; i < sorted.length; i++) {
            expect(sorted[i]! - sorted[i - 1]!).toBeGreaterThanOrEqual(11);
        }
        const height = Number(symbol.querySelector("svg")?.getAttribute("height"));
        expect(Math.max(...ys)).toBeLessThanOrEqual(height);
        const tops = [...symbol.querySelectorAll("circle")].map(
            (c) => Number(c.getAttribute("cy")) - Number(c.getAttribute("r"))
        );
        const starts = [...symbol.querySelectorAll("polyline")].map((p) =>
            Number(p.getAttribute("points")?.split(" ")[0]?.split(",")[1])
        );
        expect(starts).toEqual(tops);
    });
});

describe("the legend reading a style document", () => {
    let generate: ReturnType<typeof vi.fn>;
    let originalFetch: typeof globalThis.fetch;
    const DOC = {
        id: "count",
        style: { fillColor: "#eee" },
        proportional: { field: "pop", maxRadius: 30 },
    };

    beforeEach(() => {
        originalFetch = globalThis.fetch;
        Legend._reset();
        const g = globalThis as unknown as { GeoLeaf?: Record<string, unknown> };
        g.GeoLeaf ??= {};
        generate = vi.fn(() => null);
        g.GeoLeaf._LegendGenerator = { generateLegendFromStyle: generate };
    });

    afterEach(() => {
        globalThis.fetch = originalFetch;
        Legend._reset();
        vi.restoreAllMocks();
    });

    async function legendOf(layerId: string): Promise<Record<string, unknown>> {
        globalThis.fetch = vi.fn(async () => ({ ok: true, json: async () => DOC })) as never;
        Legend.init({ getContainer: () => document.body, addControl: () => {} } as never);
        Legend.getAllLayers().set(layerId, {
            label: layerId,
            visible: true,
            geometryType: "polygon",
            order: 1,
        } as never);
        Legend.loadLayerLegend(layerId, "count", {
            id: layerId,
            styles: { directory: "styles", default: "count.json" },
        } as never);
        await vi.waitFor(() => expect(generate).toHaveBeenCalled());
        return generate.mock.calls[0]?.[0] as Record<string, unknown>;
    }

    it("draws the scale the layer was resolved on", async () => {
        recordResolvedProportional(
            "resolved",
            { ...DOC.proportional },
            {
                ...DOC.proportional,
                maxValue: 900,
            }
        );
        const drawn = await legendOf("resolved");
        expect(drawn.proportional).toEqual({ ...DOC.proportional, maxValue: 900 });
    });

    it("leaves the block out until the layer resolved it", async () => {
        const drawn = await legendOf("unresolved");
        expect(drawn).not.toHaveProperty("proportional");
    });
});
