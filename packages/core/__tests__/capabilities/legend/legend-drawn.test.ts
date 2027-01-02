/**
 * The legend says what the MAP draws, not only what the style document says: the geometry the
 * features have, the disc and the icon the taxonomy gives them, the features no rule draws, the
 * symbols a capability draws over the layer — and nothing for a layer that holds nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Legend } from "../../../src/capabilities/legend/legend.js";
import { LegendGenerator } from "../../../src/capabilities/legend/legend-generator.js";
import { LegendRenderer } from "../../../src/capabilities/legend/legend-renderer.js";
import { buildPublicApi } from "../../../src/capabilities/taxonomy/public-api.js";
import { Config as CoreConfig } from "../../../src/kernel/config/config-primitives.js";
import { setLayerDecorations } from "../../../src/kernel/shared/index.js";
import { GeoJSONShared } from "../../../src/kernel/shared/geojson-state.js";
import type { LegendData } from "../../../src/capabilities/legend/types.js";

const POINT = { type: "Point", coordinates: [0, 0] };
const LINE = {
    type: "LineString",
    coordinates: [
        [0, 0],
        [1, 1],
    ],
};
const TAXONOMY = {
    icons: { symbolPrefix: "ic-" },
    taxonomies: {
        places: {
            categoryField: "kind",
            subCategoryField: "sub",
            categories: {
                city: {
                    label: "City",
                    svgId: "house",
                    iconColor: "#010101",
                    marker: { fill: "#aa0000", stroke: "#550000", strokeWidth: 3 },
                    subcategories: { port: { label: "Port", svgId: "anchor" } },
                },
                peak: { label: "Peak", svgId: "peak", marker: false },
            },
        },
    },
    layers: { places: { use: "places" } },
};
const STYLE = { fillColor: "#123456", color: "#ffffff", radius: 6, weight: 1 };
const g = globalThis as { GeoLeaf?: unknown };
let originalFetch: typeof globalThis.fetch;

const features = (geometry: object, ...bags: Record<string, unknown>[]) =>
    bags.map((properties) => ({ type: "Feature", geometry, properties }));

/** Loads the legend of a layer holding `list`, drawn by `doc`. */
async function load(
    layerId: string,
    doc: object,
    list: object[] | null,
    config: object = {}
): Promise<() => LegendData | null | undefined> {
    const Config = {
        get: (key: string) => (key === "modules.taxonomy" ? TAXONOMY : undefined),
        getAll: () => ({}),
        getActiveProfile: () => ({ id: "p", layers: [] }),
    };
    Object.assign(CoreConfig, { get: Config.get });
    g.GeoLeaf = { Config, _LegendGenerator: LegendGenerator, Taxonomy: buildPublicApi() };
    if (list) store(layerId, list);
    globalThis.fetch = vi.fn(async () => ({ ok: true, json: async () => doc })) as never;
    Legend.init({ getContainer: () => document.body, addControl: () => {} } as never);
    Legend.getAllLayers().set(layerId, {
        label: "Layer",
        styleId: null,
        legendData: null,
        visible: true,
        geometryType: "",
        order: 1,
    });
    Legend.loadLayerLegend(layerId, "s", {
        label: "Layer",
        ...config,
        styles: { directory: "styles", default: "s.json" },
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    return () => Legend.getAllLayers().get(layerId)?.legendData;
}

function store(layerId: string, list: object[]): void {
    GeoJSONShared.state.layers.set(layerId, { config: {}, features: list } as never);
}

const items = (data: LegendData | null | undefined, section = 0) =>
    data?.sections[section]?.items ?? [];

beforeEach(() => {
    originalFetch = globalThis.fetch;
    Legend._reset();
});

afterEach(() => {
    globalThis.fetch = originalFetch;
    Legend._reset();
    GeoJSONShared.state.layers.clear();
    setLayerDecorations("trails", []);
    g.GeoLeaf = undefined;
    vi.restoreAllMocks();
});

describe("the symbol is the one of the map", () => {
    it("takes the geometry of the features when the layer declares none", async () => {
        const doc = { style: { color: "#c00" }, legend: { label: "Trail" } };
        const data = await load("trails", doc, features(LINE, {}));
        expect(items(data())[0]?.symbol).toMatchObject({ type: "line", color: "#c00" });
    });

    it("a declared geometry still wins over the features", async () => {
        const doc = { style: { color: "#c00" }, legend: { label: "Trail" } };
        const data = await load("trails", doc, features(LINE, {}), { geometry: "polygon" });
        expect(items(data())[0]?.symbol.type).toBe("polygon");
    });

    it("lists the categories a taxonomy draws, with their disc and their icon", async () => {
        const doc = { style: STYLE, legend: { label: "Places" } };
        const list = features(
            POINT,
            { kind: "city" },
            { kind: "CITY", sub: "other" },
            { kind: "city", sub: "port" },
            { kind: "peak" }
        );
        const data = await load("places", doc, list, { showIconsOnMap: true });
        expect(items(data()).map((item) => [item.label, item.symbol.icon])).toEqual([
            ["City", "ic-house"],
            ["Port", "ic-anchor"],
            ["Peak", "ic-peak"],
        ]);
        const [city, , peak] = items(data()).map((item) => item.symbol);
        expect(city).toMatchObject({
            fillColor: "#aa0000",
            color: "#550000",
            weight: 3,
            radius: 6,
            iconColor: "#010101",
        });
        // `marker: false` is a bare icon: no disc, no border.
        expect(peak).toMatchObject({ fillOpacity: 0, weight: 0 });
    });

    it("one look keeps the name the style gives the layer, and no icon the map does not draw", async () => {
        const doc = { style: STYLE, legend: { label: "Cabinets" } };
        const data = await load("places", doc, features(POINT, { kind: "city" }));
        expect(items(data())).toHaveLength(1);
        expect(items(data())[0]).toMatchObject({
            label: "Cabinets",
            symbol: { fillColor: "#aa0000" },
        });
        expect(items(data())[0]?.symbol.icon).toBeUndefined();
    });

    it("a rule's points wear the icon their category gives them, and keep the rule's colour", async () => {
        const doc = {
            style: STYLE,
            styleRules: [
                {
                    when: { field: "type", operator: "==", value: "Harbour" },
                    style: { fillColor: "#00ff00" },
                    legend: { label: "Harbour" },
                },
            ],
        };
        const list = features(POINT, { kind: "city", sub: "port", type: "Harbour" });
        const data = await load("places", doc, list, { showIconsOnMap: true });
        expect(items(data())[0]?.symbol).toMatchObject({ icon: "ic-anchor", fillColor: "#00ff00" });
    });
});

describe("nothing drawn stays unexplained", () => {
    const rule = (field: string, value: unknown, operator = "==") => ({
        when: { field, operator, value },
        style: { fillColor: "#ff0000" },
        legend: { label: `${field}` },
    });

    it("titles the rules with the style's own label, unless it repeats the layer's name", async () => {
        const styleRules = [rule("cat", 5)];
        const list = features(POINT, { cat: 5 });
        const titled = { style: STYLE, legend: { label: "Highest category (2024)" }, styleRules };
        const data = await load("storms", titled, list);
        expect(data()?.sections[0]?.title).toBe("Highest category (2024)");
        const same = await load("storms", { ...titled, legend: { label: "Layer" } }, list);
        expect(same()?.sections[0]?.title).toBe("");
    });

    it("explains the features no rule draws", async () => {
        const doc = { style: STYLE, styleRules: [rule("cat", 3, ">=")] };
        const data = await load("storms", doc, features(POINT, { cat: 4 }, { cat: 1 }));
        expect(items(data()).map((item) => item.label)).toEqual(["cat", "Autres"]);
        expect(items(data())[1]?.symbol.fillColor).toBe("#123456");
    });

    it("says « Sans donnée » when none of them carries a tested value", async () => {
        const doc = { style: STYLE, styleRules: [rule("cat", 3, ">=")] };
        const data = await load("storms", doc, features(POINT, { cat: 4 }, { cat: null }, {}));
        expect(items(data()).map((item) => item.label)).toEqual(["cat", "Sans donnée"]);
    });

    it("adds nothing when the rules draw everything, or when one cannot be judged", async () => {
        const all = { style: STYLE, styleRules: [rule("cat", null, "!=")] };
        expect(items((await load("a", all, features(POINT, { cat: 1 })))())).toHaveLength(1);
        const legacy = { style: STYLE, styleRules: [{ ...rule("cat", 1), when: undefined }] };
        expect(items((await load("b", legacy, features(POINT, {})))())).toHaveLength(1);
        const hidden = { style: { opacity: 0, fillOpacity: 0 }, styleRules: [rule("cat", 1)] };
        expect(items((await load("c", hidden, features(POINT, {})))())).toHaveLength(1);
    });

    it("judges a rule as the engine does: a text is no number, and an order on texts is not judged", async () => {
        const typed = { style: STYLE, styleRules: [rule("cat", 1)] };
        const labels = async (id: string, doc: object, bag: Record<string, unknown>) =>
            items((await load(id, doc, features(POINT, bag)))()).map((item) => item.label);
        expect(await labels("typed", typed, { cat: "1" })).toHaveLength(2);
        const dated = { style: STYLE, styleRules: [rule("day", "2026-01-01", ">")] };
        expect(await labels("dated", dated, { day: "2025-01-01" })).toHaveLength(1);
    });

    it.each(["contains", "startsWith", "endsWith"])(
        "a value that cannot be turned into text leaves the legend its entries (%s)",
        async (operator) => {
            const style = { style: STYLE, styleRules: [rule("name", "x", operator)] };
            const bags = [{ name: "x" }, { name: { toString: 1, valueOf: 1 } }];
            const data = await load("places", style, features(POINT, ...bags));
            expect(items(data()).map((item) => item.label)).toEqual(["name", "Autres"]);
        }
    );

    it("explains the points a proportional scale leaves out", () => {
        const doc = { style: STYLE, proportional: { field: "mm", maxRadius: 20, maxValue: 100 } };
        const at = (...bags: Record<string, unknown>[]) =>
            LegendGenerator.generateLegendFromStyle(doc as never, "point", null, {
                features: features(POINT, ...bags),
                hasIcons: false,
            });
        expect(items(at({ mm: 3 }, {})).map((item) => item.label)[1]).toBe("Sans donnée");
        expect(items(at({ mm: 3 }))).toHaveLength(1);
    });

    it("shows the symbols another capability draws over the layer, and drops them with it", async () => {
        const doc = { style: { color: "#c00" }, legend: { label: "Trail" } };
        const data = await load("trails", doc, features(LINE, {}));
        setLayerDecorations("trails", [{ label: "Start", symbol: { type: "circle" } }]);
        // Marked as such: the printed legend keeps their shape, whatever the layer's geometry.
        expect(items(data(), 1)).toMatchObject([{ label: "Start", isDecoration: true }]);
        setLayerDecorations("trails", []);
        expect(data()?.sections).toHaveLength(1);
    });
});

describe("a layer that holds nothing", () => {
    it("has no entry until it does, then takes its geometry", async () => {
        const doc = { style: { color: "#c00" }, legend: { label: "Trail" } };
        const data = await load("trails", doc, []);
        expect(data()).toBeNull();
        const update = () =>
            document.dispatchEvent(
                new CustomEvent("geoleaf:layer:updated", { detail: { layerId: "trails" } })
            );
        store("trails", features(LINE, {}));
        update();
        expect(items(data())[0]?.symbol.type).toBe("line");
        store("trails", []);
        update();
        expect(data()).toBeNull();
    });

    it("an image that fails to load leaves no title opening on nothing", () => {
        const box = document.createElement("div");
        const image = { label: "Clay", symbol: { type: "image", url: "https://x.test/l.png" } };
        const accordion = (layerId: string, list: object[]) =>
            LegendRenderer.renderAccordion(box, {
                layerId,
                label: layerId,
                sections: [{ title: "", items: list as never }],
            });
        accordion("alone", [image]);
        accordion("with-another", [image, { label: "Rock", symbol: { type: "circle" } }]);
        for (const img of box.querySelectorAll("img")) img.dispatchEvent(new Event("error"));
        expect(box.querySelectorAll(".gl-legend__accordion")).toHaveLength(1);
        expect(box.textContent).toContain("Rock");
    });
});
