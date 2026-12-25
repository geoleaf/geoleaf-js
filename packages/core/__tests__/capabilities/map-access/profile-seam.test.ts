/**
 * An entity's title in the list. Measured on the demonstration profile: every entry read
 * « untitled » because `attributes.titleField` is written from the entity's root
 * (`properties.place`) and was read inside the properties — and a layer declaring no title
 * had no fallback on the fields it already shows (search, table).
 */
import { afterEach, describe, expect, it } from "vitest";
import {
    titleOf,
    layerLabel,
    isListedLayer,
    opensOnActivation,
} from "../../../src/capabilities/map-access/profile-seam.js";

function profile(configs: Record<string, unknown>): void {
    (globalThis as Record<string, unknown>).GeoLeaf = {
        GeoJSON: { getLayerConfig: (id: string) => configs[id] ?? null },
    };
}

afterEach(() => {
    delete (globalThis as Record<string, unknown>).GeoLeaf;
});

describe("titleOf", () => {
    it("reads a title field written from the entity's root", () => {
        profile({ quakes: { attributes: { titleField: "properties.place", fields: [] } } });
        expect(titleOf("quakes", { place: "Valparaíso" })).toBe("Valparaíso");
    });

    it("reads a title field written inside the properties", () => {
        profile({ quakes: { attributes: { titleField: "place", fields: [] } } });
        expect(titleOf("quakes", { place: "Valparaíso" })).toBe("Valparaíso");
    });

    it("falls back on the declared search fields, then the table's columns", () => {
        profile({
            a: { searchable: { fields: ["properties.code"] } },
            b: { table: { columns: [{ field: "properties.NAM" }] } },
        });
        expect(titleOf("a", { code: "X-1" })).toBe("X-1");
        expect(titleOf("b", { NAM: "Mendoza" })).toBe("Mendoza");
    });

    it("ends on name or title, and on null when nothing names the entity", () => {
        profile({});
        expect(titleOf("x", { title: "T" })).toBe("T");
        expect(titleOf("x", { other: 1 })).toBeNull();
    });

    it("skips an empty declared value for the next candidate", () => {
        profile({
            a: {
                attributes: { titleField: "properties.place" },
                table: { columns: [{ field: "properties.alt" }] },
            },
        });
        expect(titleOf("a", { place: "  ", alt: "Alt" })).toBe("Alt");
    });
});

describe("layerLabel", () => {
    it("is the layer's label, else its id", () => {
        profile({ a: { label: "Parcs" } });
        expect(layerLabel("a")).toBe("Parcs");
        expect(layerLabel("b")).toBe("b");
    });

    // A layer drawn by code (a computed zone) has no profile entry: the list titled its group
    // with the technical identifier. Seen red on the seam that read the profile alone.
    it("names a layer no profile declares by the label it was added to the map with", () => {
        const labels: Record<string, string> = { __zone_1: "Zone à 10 min", a: "From the map" };
        (globalThis as Record<string, unknown>).GeoLeaf = {
            GeoJSON: { getLayerConfig: (id: string) => (id === "a" ? { label: "Parcs" } : null) },
            Core: { getMap: () => ({ getLayerLabel: (id: string) => labels[id] ?? null }) },
        };
        expect(layerLabel("__zone_1")).toBe("Zone à 10 min");
        // The profile's label comes first; a layer the map has no label for keeps its id.
        expect(layerLabel("a")).toBe("Parcs");
        expect(layerLabel("__zone_2")).toBe("__zone_2");
    });

    it("keeps the id when the map's adapter predates the label reader", () => {
        (globalThis as Record<string, unknown>).GeoLeaf = { Core: { getMap: () => ({}) } };
        expect(layerLabel("__zone_1")).toBe("__zone_1");
    });
});

// Seen in a browser: the list showed a group titled by a raw identifier, holding « Unnamed
// entity N » entries — the markers the core derives at the ends of a route layer, drawn straight
// on the map with no label. A layer nobody named is a drawing aid, not a layer of the map.
describe("isListedLayer", () => {
    const labels: Record<string, string> = { __zone_1: "Zone à 10 min" };
    function mount(withLabelReader: boolean): void {
        (globalThis as Record<string, unknown>).GeoLeaf = {
            GeoJSON: {
                getLayerConfig: (id: string) => (id === "trails" ? { label: "Sentiers" } : null),
            },
            Core: {
                getMap: () =>
                    withLabelReader ? { getLayerLabel: (id: string) => labels[id] ?? null } : {},
            },
        };
    }

    it("lists a layer of the map: one GeoLeaf holds a definition for", () => {
        mount(true);
        expect(isListedLayer("trails")).toBe(true);
    });

    it("lists a layer drawn by code under a label", () => {
        mount(true);
        expect(isListedLayer("__zone_1")).toBe(true);
    });

    it("leaves out a layer drawn straight on the map that nobody named", () => {
        mount(true);
        expect(isListedLayer("route-trails-endpoints")).toBe(false);
    });

    it("lists every layer when the map cannot say which ones were named", () => {
        mount(false);
        expect(isListedLayer("route-trails-endpoints")).toBe(true);
        delete (globalThis as Record<string, unknown>).GeoLeaf;
        expect(isListedLayer("anything")).toBe(true);
    });
});

describe("opensOnActivation — whether an entity of a layer answers a click", () => {
    it("is false for a layer declared not interactive, as for the pointer", () => {
        profile({ provinces: { interactiveShape: false } });
        expect(opensOnActivation("provinces", {})).toBe(false);
    });

    it("is true for every other layer, declared or not", () => {
        profile({ quakes: { interactiveShape: true }, parks: {} });
        expect(opensOnActivation("quakes", {})).toBe(true);
        expect(opensOnActivation("parks", {})).toBe(true);
        expect(opensOnActivation("drawn-by-code", {})).toBe(true);
    });

    it("is false when the feature-info surface has nothing to show for the entity", () => {
        profile({ quakes: {}, parks: {} });
        const canOpen = (id: string, p: Record<string, unknown>) => id === "quakes" && !!p["mag"];
        Object.assign((globalThis as Record<string, unknown>).GeoLeaf as object, {
            FeatureInfo: { canOpen },
        });
        expect(opensOnActivation("quakes", { mag: 5 })).toBe(true);
        expect(opensOnActivation("quakes", {})).toBe(false);
        expect(opensOnActivation("parks", { mag: 5 })).toBe(false);
    });
});
