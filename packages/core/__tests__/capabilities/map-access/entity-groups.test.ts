/**
 * The entity list's model: grouping by layer, labels, search, cap. Pure — no map.
 */
import { describe, it, expect } from "vitest";
import {
    buildEntityList,
    entityKey,
    foldForSearch,
    type EntityLabelling,
} from "../../../src/capabilities/map-access/panel/entity-groups.js";
import type { GeoLeafRenderedEntity } from "../../../src/contracts/map-adapter.contract.js";

const AT = { lng: 2.35, lat: 48.85 };

function feature(
    layerId: string,
    featureId: string | number | null,
    name?: string
): GeoLeafRenderedEntity {
    return { kind: "feature", layerId, featureId, properties: name ? { name } : {}, lngLat: AT };
}

const LABELLING: EntityLabelling = {
    layerLabel: (id) => ({ churches: "Églises", parks: "Parcs" })[id] ?? id,
    titleOf: (_layer, props) => (typeof props["name"] === "string" ? props["name"] : null),
    untitled: (rank) => `Sans nom ${rank}`,
    cluster: (count) => `Groupe de ${count}`,
    opens: (id) => id !== "provinces",
};

describe("buildEntityList", () => {
    it("groups by layer, sorted by layer label, entries sorted by label", () => {
        const model = buildEntityList(
            [
                feature("parks", 1, "Zoo"),
                feature("churches", 2, "Saint-Paul"),
                feature("parks", 3, "Arène"),
            ],
            LABELLING,
            "",
            200
        );
        expect(model.groups.map((g) => g.layerLabel)).toEqual(["Églises", "Parcs"]);
        expect(model.groups[1]!.entries.map((e) => e.label)).toEqual(["Arène", "Zoo"]);
        expect(model.total).toBe(3);
        expect(model.shown).toBe(3);
    });

    it("numbers the untitled entities of a layer", () => {
        const model = buildEntityList(
            [feature("parks", 1), feature("parks", 2)],
            LABELLING,
            "",
            200
        );
        expect(model.groups[0]!.entries.map((e) => e.label).sort()).toEqual([
            "Sans nom 1",
            "Sans nom 2",
        ]);
    });

    it("gives each of the superposed entities without identifier its own key, the same at each reading", () => {
        const superposed = ["Ligne A", "Ligne B", "Ligne B", "Ligne C"].map((name) =>
            feature("parks", null, name)
        );
        const keys = (list: GeoLeafRenderedEntity[]) =>
            buildEntityList(list, LABELLING, "", 200).groups[0]!.entries.map((e) => [
                e.label,
                e.key,
            ]);
        const read = keys(superposed);
        expect(new Set(read.map(([, key]) => key)).size).toBe(4);
        // The engine draws them in another order at the next reading.
        expect(keys([...superposed].reverse())).toEqual(read);
    });

    it("gives two entities carrying the same identifier their own key", () => {
        const model = buildEntityList(
            [feature("parks", 1, "Zoo"), feature("parks", 1, "Arène")],
            LABELLING,
            "",
            200
        );
        expect(new Set(model.groups[0]!.entries.map((e) => e.key)).size).toBe(2);
    });

    it("puts clusters after the entities and names them by their count", () => {
        const cluster: GeoLeafRenderedEntity = {
            kind: "cluster",
            layerId: "parks",
            clusterId: 7,
            count: 12,
            lngLat: AT,
        };
        const model = buildEntityList([cluster, feature("parks", 1, "Zoo")], LABELLING, "", 200);
        expect(model.groups[0]!.entries.map((e) => e.label)).toEqual(["Zoo", "Groupe de 12"]);
    });

    it("searches without case nor accents, and keeps clusters", () => {
        const cluster: GeoLeafRenderedEntity = {
            kind: "cluster",
            layerId: "churches",
            clusterId: 1,
            count: 3,
            lngLat: AT,
        };
        const model = buildEntityList(
            [
                feature("churches", 1, "Église Saint-Paul"),
                feature("churches", 2, "Temple"),
                cluster,
            ],
            LABELLING,
            "eglise",
            200
        );
        expect(model.groups[0]!.entries.map((e) => e.label)).toEqual([
            "Église Saint-Paul",
            "Groupe de 3",
        ]);
    });

    it("🛑 counts entities, not entries: a cluster weighs its members, and under a search it is said apart", () => {
        const cluster: GeoLeafRenderedEntity = {
            kind: "cluster",
            layerId: "parks",
            clusterId: 7,
            count: 25,
            lngLat: AT,
        };
        const all = [feature("parks", 1, "Zoo"), feature("parks", 2, "Arène"), cluster];
        const plain = buildEntityList(all, LABELLING, "", 200);
        expect(plain.entities).toBe(27);
        expect(plain.clusters).toBe(1);
        const searched = buildEntityList(all, LABELLING, "zoo", 200);
        // The cluster stays listed (its members may match) but is no match itself.
        expect(searched.shown).toBe(2);
        expect(searched.entities).toBe(1);
        expect(searched.clusters).toBe(1);
    });

    it("drops a group left empty by the search", () => {
        const model = buildEntityList(
            [feature("parks", 1, "Zoo"), feature("churches", 2, "Temple")],
            LABELLING,
            "zoo",
            200
        );
        expect(model.groups.map((g) => g.layerId)).toEqual(["parks"]);
    });

    it("caps the entries shown and reports the total", () => {
        const many = Array.from({ length: 5 }, (_, i) => feature("parks", i, `P${i}`));
        const model = buildEntityList(many, LABELLING, "", 3);
        expect(model.shown).toBe(3);
        expect(model.total).toBe(5);
    });
});

describe("entityKey and foldForSearch", () => {
    it("is stable for the same entity and distinct across layers", () => {
        expect(entityKey(feature("a", 1))).toBe(entityKey(feature("a", 1)));
        expect(entityKey(feature("a", 1))).not.toBe(entityKey(feature("b", 1)));
    });

    it("keys an id-less entity by its position", () => {
        expect(entityKey(feature("a", null))).toContain("2.350000,48.850000");
    });

    it("folds case and accents", () => {
        expect(foldForSearch("  ÉGLISE Saint-Éloi ")).toBe("eglise saint-eloi");
    });
});

describe("buildEntityList — an entity whose layer answers no click", () => {
    it("is listed, and marked inert", () => {
        const model = buildEntityList(
            [feature("provinces", 1, "Mendoza"), feature("parks", 2, "Zoo")],
            LABELLING,
            "",
            200
        );
        const byLabel = new Map(model.groups.flatMap((g) => g.entries).map((e) => [e.label, e]));
        expect(byLabel.get("Mendoza")?.inert).toBe(true);
        expect(byLabel.get("Zoo")?.inert).toBe(false);
        expect(model.entities).toBe(2);
    });

    it("leaves a cluster of that layer active: expanding it is a move of the map", () => {
        const model = buildEntityList(
            [{ kind: "cluster", layerId: "provinces", clusterId: 9, count: 3, lngLat: AT }],
            LABELLING,
            "",
            200
        );
        expect(model.groups[0]!.entries[0]!.inert).toBe(false);
    });
});
