/**
 * The legend draws a layer's icons from the taxonomy the profile binds to THAT layer
 * (`modules.taxonomy.layers.<id>.use`), whatever its name.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Legend } from "../../../src/capabilities/legend/legend.js";
import { LegendGenerator } from "../../../src/capabilities/legend/legend-generator.js";
import { buildPublicApi } from "../../../src/capabilities/taxonomy/public-api.js";
import { Config as CoreConfig } from "../../../src/kernel/config/config-primitives.js";
import type { LegendData } from "../../../src/capabilities/legend/legend-generator.js";

const NAMED = (svgId: string) => ({
    categoryField: "category",
    categories: { site: { label: "Site", svgId } },
    fieldMappings: { fclass: { ruin: { categoryId: "site", subCategoryId: null } } },
});
const TAXONOMY = {
    icons: { symbolPrefix: "ic-" },
    taxonomies: { places: NAMED("temple"), "poi-cat": NAMED("pin") },
    layers: { bound: { use: "places" }, broken: { use: "missing" } },
};
const rule = (field: string, value: string, operator = "==") => ({
    when: { field, operator, value },
    style: { radius: 8 },
    legend: { label: `${field} ${value}`, order: 1 },
});
const DOC = {
    id: "s",
    style: { fillColor: "#123456" },
    legend: { label: "Default", order: 9 },
    styleRules: [rule("category", "site"), rule("fclass", "ruin")],
};

const g = globalThis as { GeoLeaf?: unknown };
let doc: object;
let originalFetch: typeof globalThis.fetch;

/** The icons the legend resolved for the layer's rules. */
async function icons(
    layerId: string,
    taxonomy: object = TAXONOMY,
    layer: object = {}
): Promise<unknown[]> {
    const Config = {
        get: (key: string) =>
            key === "modules.taxonomy" ? taxonomy : key === "ui.legend" ? {} : undefined,
        getAll: () => ({}),
        getActiveProfile: () => ({ id: "p", layers: [] }),
    };
    // The façade is assembled at boot: before it, the taxonomy reads its defaults.
    Object.assign(CoreConfig, { get: Config.get });
    g.GeoLeaf = { Config, _LegendGenerator: LegendGenerator };
    (g.GeoLeaf as { Taxonomy: unknown }).Taxonomy = buildPublicApi();
    Legend.init({ getContainer: () => document.body, addControl: () => {} } as never);
    Legend.getAllLayers().set(layerId, {
        label: layerId,
        visible: true,
        geometryType: "point",
        order: 1,
    } as never);
    Legend.loadLayerLegend(layerId, "s", {
        id: layerId,
        ...layer,
        styles: { directory: "styles", default: "s.json" },
    } as never);
    const data = () =>
        (Legend.getAllLayers().get(layerId) as { legendData?: LegendData } | undefined)?.legendData;
    await vi.waitFor(() => expect(data()).toBeTruthy());
    return (data()?.sections[0]?.items ?? []).map(
        (item) => (item.symbol as { icon?: unknown }).icon
    );
}

beforeEach(() => {
    doc = DOC;
    originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => ({ ok: true, json: async () => doc })) as never;
    document.body.innerHTML = '<svg><symbol id="sprite"></symbol></svg>';
});
afterEach(() => {
    Reflect.deleteProperty(CoreConfig, "get");
    Legend._reset();
    globalThis.fetch = originalFetch;
    delete g.GeoLeaf;
});

describe("the legend's taxonomy is the layer's own", () => {
    it("resolves the bound taxonomy's icons and field mappings", async () => {
        expect(await icons("bound")).toEqual(["ic-temple", "ic-temple"]);
    });
    it("keeps `poi-cat` for a layer bound to nothing, or to a name that does not exist", async () => {
        expect(await icons("free")).toEqual(["ic-pin", "ic-pin"]);
        expect(await icons("broken")).toEqual(["ic-pin", "ic-pin"]);
    });
    it("draws no icon when the capability is off", async () => {
        const off = await icons("bound", { ...TAXONOMY, enabled: false });
        expect(off.filter(Boolean)).toEqual([]);
    });
});

describe("the columns the binding declares", () => {
    const binding = (layer: object) => ({
        ...TAXONOMY,
        taxonomies: {
            kinds: {
                categoryField: "kind",
                subCategoryField: "variant",
                categories: {
                    camp: {
                        label: "Camp",
                        svgId: "tent",
                        subcategories: { farm: { label: "Farm", svgId: "barn" } },
                    },
                },
            },
        },
        layers: { bound: { use: "kinds", ...layer } },
    });
    const onMap = { showIconsOnMap: true };
    const documentOf = (...styleRules: object[]) => ({ ...DOC, styleRules });

    it("name a category and a sub-category, bare or under `properties.`", async () => {
        doc = documentOf(
            rule("kind", "camp"),
            rule("properties.kind", "camp"),
            rule("variant", "farm")
        );
        expect(await icons("bound", binding({}), onMap)).toEqual(["ic-tent", "ic-tent", "ic-barn"]);
    });
    it("are the layer's own when it overrides the taxonomy's", async () => {
        doc = documentOf(rule("type", "camp"), rule("kind", "camp"));
        const drawn = await icons("bound", binding({ categoryField: "type" }), onMap);
        expect(drawn).toEqual(["ic-tent", undefined]);
    });
    it("name nothing under a test that is not an equality", async () => {
        doc = documentOf(rule("kind", "camp", "!="));
        expect(await icons("bound", binding({}), onMap)).toEqual([undefined]);
    });
    it("give no icon to a layer the map draws without any", async () => {
        doc = documentOf(rule("kind", "camp"));
        expect(await icons("bound", binding({}), { showIconsOnMap: false })).toEqual([undefined]);
    });
});
