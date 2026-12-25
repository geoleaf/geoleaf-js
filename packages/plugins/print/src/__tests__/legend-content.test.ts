/*!
 * @geoleaf-plugins/print — Printed legend: what it says
 */
import { afterEach, describe, it, expect } from "vitest";
import { readLegend } from "../overlays/legend-content.js";

interface Stored {
    geometryType?: string;
    isVectorTile?: boolean;
    isRaster?: boolean;
    count?: number;
    isHidden?: boolean;
}
type LegendInfo = Record<string, unknown>;

const host = globalThis as { GeoLeaf?: unknown };

/** Installs a host whose legend and layer store hold what is given. */
function install(legend: Record<string, LegendInfo>, stored: Record<string, Stored> = {}): void {
    host.GeoLeaf = {
        Legend: { getAllLayers: () => new Map(Object.entries(legend)) },
        Layers: {
            isVisible: (id: string) => !stored[id]?.isHidden,
            getFeatureCount: (id: string) => stored[id]?.count ?? 0,
        },
        GeoJSON: { getLayerById: (id: string) => stored[id] ?? null },
    };
}

/** A layer of the legend with one untitled section. */
const layerOf = (label: string, items: unknown, more: LegendInfo = {}): LegendInfo => ({
    label,
    order: 1,
    visible: false,
    legendData: { sections: [{ title: "", items }] },
    ...more,
});
const circle = { type: "circle", radius: 6, fillColor: "#e63946", color: "#ffffff", weight: 2 };

describe("readLegend", () => {
    afterEach(() => {
        delete host.GeoLeaf;
    });

    it("says nothing without a host, without a legend, or over an empty one", () => {
        expect(readLegend()).toEqual([]);
        host.GeoLeaf = {};
        expect(readLegend()).toEqual([]);
        install({});
        expect(readLegend()).toEqual([]);
    });

    // Two layers of classes gave eight labels in a row, without a word of what they were of.
    it("🛑 names each layer, in the order of the screen", () => {
        install({
            roads: layerOf("Routes", [{ symbol: circle, label: "Nationale" }], { order: 7 }),
            towns: layerOf("Communes", [{ symbol: circle, label: "Peuplée" }], { order: 2 }),
        });
        expect(readLegend().map((l) => l.label)).toEqual(["Communes", "Routes"]);
    });

    it("does not say twice the name of a layer that has one entry", () => {
        install({
            a: layerOf("Écoles", [{ symbol: circle, label: "Écoles" }]),
            b: layerOf("Sols", null, {
                legendData: { sections: [{ title: "Sols", items: [{ label: "Argile" }] }] },
            }),
        });
        const [schools, soils] = readLegend();
        expect(schools).toMatchObject({ label: "", groups: [{ entries: [{ label: "Écoles" }] }] });
        expect(soils).toMatchObject({ label: "Sols", groups: [{ title: "" }] });
    });

    it("leaves out a hidden layer, and trusts the store over the legend's own flag", () => {
        install(
            {
                on: layerOf("On", [{ symbol: circle, label: "x" }], { visible: false }),
                off: layerOf("Off", [{ symbol: circle, label: "x" }], { visible: true }),
            },
            { off: { isHidden: true } }
        );
        expect(readLegend().map((l) => l.label)).toEqual(["On"]);
    });

    it("falls back on the legend's flag for a host whose store cannot say", () => {
        install({
            on: layerOf("On", [{ label: "x" }], { visible: true }),
            off: layerOf("Off", [{ label: "x" }]),
        });
        (host.GeoLeaf as { Layers?: unknown }).Layers = undefined;
        expect(readLegend().map((l) => l.label)).toEqual(["On"]);
    });

    // « Itinéraire » was printed on every sheet, with no route on the map.
    it("🛑 leaves out a layer that is loaded and holds nothing", () => {
        const item = [{ symbol: circle, label: "x" }];
        install(
            {
                route: layerOf("Itinéraire", item),
                towns: layerOf("Communes", item),
                tiles: layerOf("Tuiles", item),
                photo: layerOf("Orthophoto", item),
                unknown: layerOf("Inconnue", item),
            },
            {
                route: { geometryType: "line", count: 0 },
                towns: { geometryType: "point", count: 24 },
                tiles: { isVectorTile: true, count: 0 },
                photo: { isRaster: true, count: 0 },
            }
        );
        expect(readLegend().map((l) => l.label)).toEqual([
            "Communes",
            "Tuiles",
            "Orthophoto",
            "Inconnue",
        ]);
    });

    describe("the shape of a symbol follows the layer's geometry", () => {
        const symbolOf = (geometryType: string, symbol: unknown): unknown => {
            install(
                { l: layerOf("L", [{ symbol, label: "x" }]) },
                { l: { geometryType, count: 3 } }
            );
            return readLegend()[0]?.groups[0]?.entries[0]?.symbol;
        };

        it("🛑 a line is not printed as a dot", () => {
            expect(symbolOf("line", circle)).toEqual({
                type: "line",
                color: "#e63946",
                width: 2,
                opacity: undefined,
            });
            expect(symbolOf("MultiLineString", { ...circle, color: "#123456" })).toMatchObject({
                color: "#123456",
            });
        });

        it("🛑 the markers drawn at the ends of a line are printed as they are", () => {
            install(
                {
                    l: layerOf("Sentiers", [
                        { symbol: circle, label: "Facile" },
                        { symbol: circle, label: "Départ", isDecoration: true },
                    ]),
                },
                { l: { geometryType: "line", count: 3 } }
            );
            const [trail, start] = readLegend()[0]?.groups[0]?.entries ?? [];
            expect(trail?.symbol.type).toBe("line");
            expect(start?.symbol).toBe(circle);
        });

        it("🛑 nor an area", () => {
            expect(symbolOf("polygon", circle)).toEqual({ ...circle, type: "polygon" });
        });

        it("a point stays one, and so does a symbol that says what it is", () => {
            expect(symbolOf("point", circle)).toBe(circle);
            const marker = { ...circle, icon: "bus" };
            expect(symbolOf("polygon", marker)).toBe(marker);
            const dashed = { type: "line", dashArray: "4 2" };
            expect(symbolOf("polygon", dashed)).toBe(dashed);
        });
    });

    // What the screen says of circles whose measure could not be read: a title, nothing under it.
    it("prints no title over a section without entries", () => {
        const circles = { title: "Population — Sans donnée", items: [] };
        const rules = { title: "Densité", items: [{ symbol: circle, label: "Forte" }] };
        install({
            towns: layerOf("Communes", null, { legendData: { sections: [rules, circles] } }),
            ports: layerOf("Ports", null, { legendData: { sections: [circles] } }),
        });
        expect(readLegend()).toMatchObject([{ label: "Communes", groups: [{ title: "Densité" }] }]);
        expect(readLegend()[0]?.groups).toHaveLength(1);
    });

    it("drops the label the values of a proportional symbol already say", () => {
        const items = [{ symbol: { type: "proportional" }, label: "100, 1 000, 10 000" }];
        install({ l: layerOf("Population", items) });
        expect(readLegend()).toMatchObject([
            { label: "Population", groups: [{ entries: [{ label: "" }] }] },
        ]);
    });

    it("keeps the name of a layer whose legend is a picture", () => {
        install({ l: layerOf("Pluie", [{ symbol: { type: "image", url: "x" }, label: "Pluie" }]) });
        expect(readLegend()).toMatchObject([
            { label: "Pluie", groups: [{ entries: [{ label: "" }] }] },
        ]);
    });

    it("reads what is readable of a legend whose lists hold holes", () => {
        install({
            none: { legendData: null },
            text: { legendData: { sections: "none" } },
            holed: {
                label: 12,
                legendData: {
                    sections: [
                        null,
                        { title: 12, items: "none" },
                        { items: [null, { symbol: null, label: 7 }] },
                    ],
                },
            },
        });
        expect(readLegend()).toEqual([
            {
                label: "",
                groups: [{ title: "", entries: [{ symbol: {}, label: "", description: "" }] }],
            },
        ]);
    });
});
