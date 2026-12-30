/**
 * What the panel offers is what can act on the map as it stands.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FilterFieldDescriptor } from "../../../src/capabilities/filter/types.js";

const { store } = vi.hoisted(() => ({ store: { layers: null as unknown } }));
interface Layer {
    id: string;
    features: { properties: object }[];
    _visibility?: { logicalState?: boolean };
}
vi.mock("../../../src/kernel/geojson/index.js", () => ({
    GeoJSONCore: {
        getAllLayers: () => store.layers,
        getLayerById: (id: string) => (store.layers as Layer[]).find((l) => l.id === id),
    },
}));

const { resolveShownFields, isLayerShown } =
    await import("../../../src/capabilities/filter/shown-fields.js");

const TREE = {
    nature: { label: "Nature", subcategories: { fall: {}, park: {} } },
    culture: { label: "Culture" },
};
const layer = (id: string, isShown: boolean, ...rows: object[]): Layer => ({
    id,
    features: rows.map((properties) => ({ properties })),
    _visibility: { logicalState: isShown },
});
const show = (...fields: FilterFieldDescriptor[]) => resolveShownFields({ enabled: true, fields });
const TAXONOMY: FilterFieldDescriptor = {
    id: "cat",
    kind: "taxonomy",
    taxonomyRef: "t",
    field: "cat",
    subField: "sub",
    layers: ["a"],
};

beforeEach(() => {
    (globalThis as { GeoLeaf?: unknown }).GeoLeaf = {
        Taxonomy: { isEnabled: () => true, getCategories: () => TREE },
    };
});

describe("resolveShownFields", () => {
    it("🛑 offers only the categories and sub-categories the entities bear, whatever their case", () => {
        store.layers = [layer("a", true, { cat: "Nature", sub: "PARK" }, { cat: "culture" })];
        expect(show(TAXONOMY)[0]!.options.categories).toEqual({
            nature: { label: "Nature", subcategories: { park: {} } },
            culture: { label: "Culture", subcategories: {} },
        });
    });

    it("a tree with a single choice sorts nothing, and is not offered", () => {
        store.layers = [layer("a", true, { cat: "culture" })];
        expect(show(TAXONOMY)).toEqual([]);
    });

    it("🛑 a field whose layers are hidden is not offered", () => {
        store.layers = [layer("a", false, { cat: "nature", sub: "park" }, { cat: "culture" })];
        expect(show(TAXONOMY)).toEqual([]);
    });

    it("the zoom does not count: a layer the user keeps on is shown", () => {
        store.layers = [layer("a", true)];
        expect(isLayerShown("a")).toBe(true);
        store.layers = [layer("a", false)];
        expect(isLayerShown("a")).toBe(false);
    });

    it("tags: the values borne, or those of the declared list that are", () => {
        store.layers = [layer("a", true, { k: "x" }, { k: "y" })];
        const tag = { id: "k", kind: "tag", field: "properties.k" } as const;
        expect(show(tag)[0]!.options.values).toEqual([{ value: "x" }, { value: "y" }]);
        expect(show({ ...tag, options: ["y", "z"] })[0]!.options.values).toEqual([{ value: "y" }]);
        expect(show({ ...tag, field: "properties.other" })).toEqual([]);
    });

    it("text, range and boolean need an entity that carries what they read", () => {
        store.layers = [layer("a", true, { name: "Pont", size: 0 })];
        const ids = show(
            { id: "text", kind: "text", searchFields: ["properties.title", "properties.name"] },
            { id: "none", kind: "text", searchFields: ["properties.title"] },
            { id: "size", kind: "range", field: "properties.size" },
            { id: "open", kind: "boolean", field: "properties.open" },
            { id: "around", kind: "proximity" }
        ).map(({ field }) => field.id);
        expect(ids).toEqual(["text", "size", "around"]);
    });
});
