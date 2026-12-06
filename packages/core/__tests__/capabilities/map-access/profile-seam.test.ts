/**
 * An entity's title in the list. Measured on the demonstration profile: every entry read
 * « untitled » because `attributes.titleField` is written from the entity's root
 * (`properties.place`) and was read inside the properties — and a layer declaring no title
 * had no fallback on the fields it already shows (search, table).
 */
import { afterEach, describe, expect, it } from "vitest";
import { titleOf, layerLabel } from "../../../src/capabilities/map-access/profile-seam.js";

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
});
