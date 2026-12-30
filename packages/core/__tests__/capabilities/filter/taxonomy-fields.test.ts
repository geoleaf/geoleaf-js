/**
 * The taxonomies of a profile are filters without being declared twice.
 */
import { afterEach, describe, expect, it } from "vitest";
import { resolveFilterFields } from "../../../src/capabilities/filter/taxonomy-fields.js";
import { resolveBindings } from "../../../src/capabilities/taxonomy/resolver.js";
import { featurePasses } from "../../../src/capabilities/filter/engine/index.js";
import type { TaxonomyConfig } from "../../../src/capabilities/taxonomy/types.js";

const view = globalThis as { GeoLeaf?: unknown };

const TAXONOMY = {
    enabled: true,
    taxonomies: {
        places: { label: "Lieux", categoryField: "cat", subCategoryField: "sub", categories: {} },
        towns: { categoryField: "type", categories: {} },
    },
    layers: {
        parks: { use: "places" },
        museums: { use: "places" },
        shops: { use: "places", categoryField: "shop" },
        cities: { use: "towns" },
    },
} as unknown as TaxonomyConfig;

function withTaxonomy(config: TaxonomyConfig = TAXONOMY): void {
    view.GeoLeaf = { Taxonomy: { getBindings: () => resolveBindings(config) } };
}

afterEach(() => {
    delete view.GeoLeaf;
});

describe("resolveBindings", () => {
    it("groups the layers read on the same columns, and splits the others", () => {
        expect(resolveBindings(TAXONOMY).map((b) => [b.ref, b.categoryField, b.layers])).toEqual([
            ["places", "cat", ["parks", "museums"]],
            ["places", "shop", ["shops"]],
            ["towns", "type", ["cities"]],
        ]);
    });

    it("gives nothing when the capability is off", () => {
        expect(resolveBindings({ ...TAXONOMY, enabled: false })).toEqual([]);
    });
});

describe("resolveFilterFields", () => {
    it("gives every taxonomy a field, titled by the taxonomy or by the interface", () => {
        withTaxonomy();
        const fields = resolveFilterFields({ enabled: true });
        expect(fields.map(({ id, label, field, layers }) => [id, label, field, layers])).toEqual([
            ["taxonomy-places", "Lieux", "cat", ["parks", "museums"]],
            ["taxonomy-places-2", "Lieux", "shop", ["shops"]],
            ["taxonomy-towns", "Catégories", "type", ["cities"]],
        ]);
        expect(fields[0]!.subField).toBe("sub");
    });

    it("a taxonomy a field names gets no other, and lends the field what it leaves out", () => {
        withTaxonomy();
        const fields = resolveFilterFields({
            enabled: true,
            fields: [{ id: "mine", kind: "taxonomy", taxonomyRef: "places", label: "À moi" }],
        });
        expect(fields.map(({ id }) => id)).toEqual(["mine", "taxonomy-towns"]);
        expect(fields[0]).toMatchObject({
            label: "À moi",
            field: "cat",
            subField: "sub",
            layers: ["parks", "museums"],
        });
    });

    it("leaves what the profile wrote as it is", () => {
        withTaxonomy();
        const mine = {
            id: "mine",
            kind: "taxonomy",
            taxonomyRef: "places",
            label: "À moi",
            field: "properties.cat",
            layers: ["parks"],
        } as const;
        const [field] = resolveFilterFields({
            enabled: true,
            autoTaxonomies: false,
            fields: [{ ...mine, layers: [...mine.layers] }],
        });
        expect(field).toEqual(mine);
    });

    it("`autoTaxonomies: false` keeps the declared fields only; no capability adds none", () => {
        withTaxonomy();
        expect(resolveFilterFields({ enabled: true, autoTaxonomies: false })).toEqual([]);
        delete view.GeoLeaf;
        expect(resolveFilterFields({ enabled: true })).toEqual([]);
    });
});

describe("a category, whatever its case", () => {
    it("🛑 filters the entities the taxonomy recognises", () => {
        const descriptor = { id: "c", kind: "taxonomy", field: "properties.cat" } as const;
        const passes = (cat: string) =>
            featurePasses([{ descriptor, values: ["nature"] }], { properties: { cat } }, "parks");
        expect(passes("Nature")).toBe(true);
        expect(passes("culture")).toBe(false);
    });
});
