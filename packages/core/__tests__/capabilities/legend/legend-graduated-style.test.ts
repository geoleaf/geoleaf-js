/**
 * A graduated style in the legend — the legend reads the style DOCUMENT, which carries a
 * `classes` block and not the rules computed from it on the layer's values. It must draw the
 * resolution the kernel kept, with a section title that names the method.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Legend } from "../../../src/capabilities/legend/legend.js";
import { LegendGenerator } from "../../../src/capabilities/legend/legend-generator.js";
import { recordResolvedClasses } from "../../../src/kernel/shared/style-classes-slot.js";

const CLASSES = { field: "rate", method: "quantile", count: 2, colors: ["#fff", "#000"] };
const RULES = [
    {
        when: { field: "rate", operator: "==", value: null },
        style: { fillColor: "#cccccc" },
        legend: { label: "Sans donnée", order: 3 },
    },
    {
        when: { field: "rate", operator: "between", value: [1, 2] },
        style: { fillColor: "#ffffff" },
        legend: { label: "1 – 2", order: 1 },
    },
    {
        when: { field: "rate", operator: "between", value: [2, 9] },
        style: { fillColor: "#000000" },
        legend: { label: "2 – 9", order: 2 },
    },
];
const DOC = { id: "graduated", style: { fillColor: "#123456" }, classes: CLASSES };
const LAYER_CONFIG = {
    id: "graded",
    styles: { directory: "styles", default: "graduated.json" },
};

let generate: ReturnType<typeof vi.fn>;
let originalFetch: typeof globalThis.fetch;

function prime(layerId: string): void {
    Legend.init({ getContainer: () => document.body, addControl: () => {} } as never);
    Legend.getAllLayers().set(layerId, {
        label: layerId,
        visible: true,
        geometryType: "polygon",
        order: 1,
    } as never);
}

async function legendOf(layerId: string): Promise<Record<string, unknown>> {
    globalThis.fetch = vi.fn(async () => ({ ok: true, json: async () => DOC })) as never;
    prime(layerId);
    Legend.loadLayerLegend(layerId, "graduated", { ...LAYER_CONFIG, id: layerId } as never);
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

describe("legend of a graduated style", () => {
    it("🛑 draws the rules the kernel computed, titled with the method", async () => {
        recordResolvedClasses("graded", CLASSES, { rules: RULES, title: "Quantiles, 2 classes" });
        const drawn = await legendOf("graded");
        expect(drawn["styleRules"]).toBe(RULES);
        expect(drawn["legendSectionTitle"]).toBe("Quantiles, 2 classes");
    });

    it("draws the document as it is before the layer resolved it", async () => {
        const drawn = await legendOf("not-yet");
        expect(drawn).toEqual(DOC);
    });
});

describe("LegendGenerator — section title", () => {
    it("titles the section with the graduated style's method, and orders no-data last", () => {
        const data = LegendGenerator.generateLegendFromStyle(
            { ...DOC, styleRules: RULES, legendSectionTitle: "Quantiles, 2 classes" } as never,
            "polygon",
            null
        );
        const section = data?.sections[0];
        expect(section?.title).toBe("Quantiles, 2 classes");
        expect(section?.items.map((i) => i.label)).toEqual(["1 – 2", "2 – 9", "Sans donnée"]);
    });

    it("keeps an untitled section for an ordinary style", () => {
        const data = LegendGenerator.generateLegendFromStyle(
            { style: DOC.style, styleRules: RULES.slice(1) } as never,
            "polygon",
            null
        );
        expect(data?.sections[0]?.title).toBe("");
    });
});
