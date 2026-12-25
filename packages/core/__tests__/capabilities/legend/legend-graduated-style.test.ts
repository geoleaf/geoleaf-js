/**
 * A graduated style in the legend — the legend reads the style DOCUMENT, which carries a
 * `classes` block and not the rules computed from it on the layer's values. It must draw the
 * resolution the kernel kept, with a section title that names the method.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Legend } from "../../../src/capabilities/legend/legend.js";
import { LegendGenerator } from "../../../src/capabilities/legend/legend-generator.js";
import { recordMissingValues } from "../../../src/kernel/shared/missing-values.js";
import { recordResolvedClasses } from "../../../src/kernel/shared/style-classes-slot.js";
import { recordResolvedProportional } from "../../../src/kernel/shared/proportional-slot.js";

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

describe("legend of a layer whose joined table is missing", () => {
    it("shows the « no data » rule the map got", async () => {
        const { recordMissingValues } =
            await import("../../../src/kernel/shared/missing-values.js");
        recordMissingValues("tableless", ["rate"]);
        const [, first] = RULES;
        globalThis.fetch = vi.fn(async () => ({
            ok: true,
            json: async () => ({ id: "ruled", style: DOC.style, styleRules: [first] }),
        })) as never;
        prime("tableless");
        Legend.loadLayerLegend("tableless", "ruled", { ...LAYER_CONFIG, id: "tableless" } as never);
        await vi.waitFor(() => expect(generate).toHaveBeenCalled());
        expect(generate.mock.calls[0]?.[0]).toMatchObject({
            styleRules: [{ legend: { label: "Sans donnée" } }, first],
        });
        recordMissingValues("tableless", []);
    });

    it("names no method when nothing was classified: the indicator stands alone", async () => {
        recordResolvedClasses("unclassed", CLASSES, { rules: RULES.slice(0, 1), title: "" });
        expect((await legendOf("unclassed")).legendSectionTitle).toBe("");
    });
});

describe("legend of circles whose measure could not be read", () => {
    const CIRCLES = {
        style: { fillColor: "#eeeeee" },
        legend: { label: "Population" },
        proportional: { field: "pop", maxRadius: 20, maxValue: 100 },
    };

    async function sectionsOf(layerId: string) {
        globalThis.fetch = vi.fn(async () => ({ ok: true, json: async () => CIRCLES })) as never;
        generate.mockImplementation(LegendGenerator.generateLegendFromStyle as never);
        prime(layerId);
        Legend.loadLayerLegend(layerId, "graduated", { ...LAYER_CONFIG, id: layerId } as never);
        await vi.waitFor(() => expect(generate).toHaveBeenCalled());
        const data = generate.mock.results[0]?.value as {
            sections: { title: string; items: { symbol: { type?: string } }[] }[];
        };
        return data.sections;
    }

    it("draws none, and says so: the map draws none either", async () => {
        recordMissingValues("unread", ["pop"]);
        const last = (await sectionsOf("unread")).at(-1);
        expect(last?.title).toBe("Cercles proportionnels : Population — Sans donnée");
        expect(last?.items).toEqual([]);
    });

    it("draws them when the measure is there", async () => {
        recordMissingValues("read", ["other"]);
        recordResolvedProportional("read", CIRCLES.proportional, CIRCLES.proportional);
        const last = (await sectionsOf("read")).at(-1);
        expect(last?.title).toBe("Cercles proportionnels : Population");
        expect(last?.items[0]?.symbol.type).toBe("proportional");
    });
});
