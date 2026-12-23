/**
 * A legend section names the INDICATOR it draws, as a reader says it: the label the style
 * declares, else the label the layer declares for the field — never the raw field name when a
 * label exists, and never the method alone.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Legend } from "../../../src/capabilities/legend/legend.js";
import { LegendGenerator } from "../../../src/capabilities/legend/legend-generator.js";
import {
    fieldLabelsOf,
    legendIndicators,
} from "../../../src/capabilities/legend/legend-indicator.js";
import { recordResolvedClasses } from "../../../src/kernel/shared/style-classes-slot.js";
import { recordResolvedProportional } from "../../../src/kernel/shared/proportional-slot.js";

const CLASSES = { field: "rate", method: "quantile", count: 2, colors: ["#fff", "#000"] };
const SCALE = { field: "pop_2025", maxRadius: 30, maxValue: 400 };
const RULES = [
    {
        when: { field: "rate", operator: "between", value: [1, 2] },
        style: { fillColor: "#ffffff" },
        legend: { label: "1 – 2", order: 1 },
    },
];
const FIELDS = [
    { field: "properties.rate", label: "Taux (%)" },
    { field: "properties.pop_2025", label: "Population en 2025" },
    { field: "properties.pop_2025", label: "Go" },
    { field: "properties.empty", label: " " },
];

describe("fieldLabelsOf", () => {
    it("keys the labels by bare field name, first declaration kept, blanks left out", () => {
        expect(fieldLabelsOf({ attributes: { fields: FIELDS } })).toEqual({
            rate: "Taux (%)",
            pop_2025: "Population en 2025",
        });
        expect(fieldLabelsOf({})).toEqual({});
    });

    it("never takes a prototype key for a field, nor an inherited member for a label", () => {
        const labels = fieldLabelsOf({
            attributes: { fields: [{ field: "__proto__", label: "polluted" }] },
        });
        expect(Object.keys(labels)).toEqual([]);
        expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
        expect(
            legendIndicators({ classes: { field: "constructor", classes: [] } }, labels).classes
        ).toBeUndefined();
    });
});

describe("legendIndicators", () => {
    const labels = fieldLabelsOf({ attributes: { fields: FIELDS } });

    it("prefers the label the style declares", () => {
        const doc = { classes: CLASSES, legend: { label: "Taux de marche" } };
        expect(legendIndicators(doc, labels)).toEqual({ classes: "Taux de marche" });
        const circles = { proportional: SCALE, legend: { label: "Habitants" } };
        expect(legendIndicators(circles, labels)).toEqual({ proportional: "Habitants" });
    });

    it("falls back on the label of the field", () => {
        expect(legendIndicators({ classes: CLASSES, proportional: SCALE }, labels)).toEqual({
            classes: "Taux (%)",
            proportional: "Population en 2025",
        });
    });

    it("gives the style's one label to the classes, and names the circles by their field", () => {
        const doc = { classes: CLASSES, proportional: SCALE, legend: { label: "Taux de marche" } };
        expect(legendIndicators(doc, labels)).toEqual({
            classes: "Taux de marche",
            proportional: "Population en 2025",
        });
    });

    it("names nothing when neither the style nor the layer does", () => {
        expect(legendIndicators({ classes: CLASSES, proportional: SCALE }, {})).toEqual({});
    });
});

describe("the legend of a layer", () => {
    let generate: ReturnType<typeof vi.fn>;
    let originalFetch: typeof globalThis.fetch;

    async function drawn(
        layerId: string,
        doc: Record<string, unknown>,
        layerConfig: Record<string, unknown> = {}
    ): Promise<Record<string, unknown>> {
        globalThis.fetch = vi.fn(async () => ({ ok: true, json: async () => doc })) as never;
        Legend.init({ getContainer: () => document.body, addControl: () => {} } as never);
        Legend.getAllLayers().set(layerId, {
            label: layerId,
            visible: true,
            geometryType: "polygon",
            order: 1,
        } as never);
        Legend.loadLayerLegend(layerId, "s", {
            id: layerId,
            styles: { directory: "styles", default: "s.json" },
            ...layerConfig,
        } as never);
        await vi.waitFor(() => expect(generate).toHaveBeenCalled());
        return generate.mock.calls[0]?.[0] as Record<string, unknown>;
    }

    beforeEach(() => {
        originalFetch = globalThis.fetch;
        document.body.innerHTML = "";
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

    it("🛑 titles a graduated section with the indicator, then the method", async () => {
        recordResolvedClasses("ind-a", CLASSES, { rules: RULES, title: "Quantiles, 2 classes" });
        const doc = { id: "s", style: {}, classes: CLASSES, legend: { label: "Taux de marche" } };
        const data = await drawn("ind-a", doc);
        expect(data["legendSectionTitle"]).toBe("Taux de marche — Quantiles, 2 classes");
    });

    it("🛑 names the indicator by the field's label when the style declares none", async () => {
        recordResolvedClasses("ind-b", CLASSES, { rules: RULES, title: "Quantiles, 2 classes" });
        const doc = { id: "s", style: {}, classes: CLASSES };
        const data = await drawn("ind-b", doc, { attributes: { fields: FIELDS } });
        expect(data["legendSectionTitle"]).toBe("Taux (%) — Quantiles, 2 classes");
    });

    it("🛑 hands the generator the name of the circles' indicator", async () => {
        recordResolvedProportional("ind-c", SCALE, SCALE);
        const doc = { id: "s", style: {}, proportional: SCALE };
        const data = await drawn("ind-c", doc, { attributes: { fields: FIELDS } });
        expect(data["legendProportionalLabel"]).toBe("Population en 2025");
    });
});

describe("the legend generator", () => {
    it("🛑 titles the circles with the indicator's name, not the field's", () => {
        const doc = { id: "s", style: {}, proportional: SCALE };
        const named = LegendGenerator.generateLegendFromStyle(
            { ...doc, legendProportionalLabel: "Population en 2025" } as never,
            "point",
            null
        );
        const title = named?.sections.at(-1)?.title ?? "";
        expect(title).toContain("Population en 2025");
        expect(title).not.toContain("pop_2025");
    });

    it("keeps the field's name when nothing names the indicator", () => {
        const raw = LegendGenerator.generateLegendFromStyle(
            { id: "s", style: {}, proportional: SCALE } as never,
            "point",
            null
        );
        expect(raw?.sections.at(-1)?.title).toContain("pop_2025");
    });
});
