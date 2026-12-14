/**
 * The cluster counts ask for a font the basemap's glyph server serves.
 *
 * They asked for `Noto Sans Bold` whatever the basemap: over the IGN plan, whose glyph server
 * serves only its own family, every glyph range of the counts was a 404. The font is now read
 * from the style's own symbol layers — at construction, and again when a style switch carries
 * the counts into another style.
 */
import { describe, expect, it, vi } from "vitest";

import { boldFontStack } from "../../src/adapters/maplibre/maplibre-font-stack.js";
import { addClusterSubLayers } from "../../src/adapters/maplibre/maplibre-cluster-builders.js";
import { buildGeoLeafStyleTransform } from "../../src/adapters/maplibre/maplibre-style-transform.js";

const ROAD = {
    id: "road-label",
    type: "symbol",
    layout: { "text-font": ["Source Sans Pro Regular"] },
};
const IGN = {
    layers: [
        { id: "water", type: "fill", layout: {} },
        ROAD,
        { id: "city-label", type: "symbol", layout: { "text-font": ["Source Sans Pro Bold"] } },
    ],
};

describe("boldFontStack", () => {
    it("prend la pile grasse du style", () => {
        expect(boldFontStack(IGN)).toEqual(["Source Sans Pro Bold"]);
    });

    it("prend la première pile quand aucune n'est grasse", () => {
        expect(boldFontStack({ layers: [ROAD] })).toEqual(["Source Sans Pro Regular"]);
    });

    it("ignore une expression, qu'il faudrait évaluer pour la lire", () => {
        const expr = {
            type: "symbol",
            layout: { "text-font": ["step", ["zoom"], ["literal", ["A Bold"]], 10, ["literal"]] },
        };
        expect(boldFontStack({ layers: [expr] })).toEqual(["Noto Sans Bold"]);
    });

    it("rend le repli sans style ou sans texte", () => {
        expect(boldFontStack(undefined)).toEqual(["Noto Sans Bold"]);
        expect(boldFontStack({ layers: [] })).toEqual(["Noto Sans Bold"]);
    });
});

describe("le compte des agrégats", () => {
    function countLayerOver(style: unknown): Record<string, unknown> {
        const map = {
            addLayer: vi.fn(),
            getLayer: vi.fn(() => undefined),
            getStyle: vi.fn(() => style),
        };
        addClusterSubLayers(map as never, "poi", "src-poi", {}, undefined);
        return map.addLayer.mock.calls[1]?.[0] as Record<string, unknown>;
    }

    it("🔴 se construit dans la police que sert le fond", () => {
        const layout = countLayerOver(IGN).layout as Record<string, unknown>;
        expect(layout["text-font"]).toEqual(["Source Sans Pro Bold"]);
    });

    it("🔴 prend la police du style d'arrivée quand une bascule le porte", () => {
        const transform = buildGeoLeafStyleTransform(() => ({
            layerIds: new Set(["gl-poi-cluster-count", "gl-poi-circle"]),
            sourceIds: new Set(["src-poi"]),
        }));
        const previous = {
            sources: { "src-poi": { type: "geojson" } },
            layers: [
                {
                    id: "gl-poi-cluster-count",
                    type: "symbol",
                    source: "src-poi",
                    layout: { "text-field": "x", "text-font": ["Noto Sans Bold"] },
                },
                { id: "gl-poi-circle", type: "circle", source: "src-poi" },
            ],
        };
        const out = transform(previous, { sources: {}, layers: IGN.layers as never });
        const count = out.layers?.find((l) => l.id === "gl-poi-cluster-count");
        const circle = out.layers?.find((l) => l.id === "gl-poi-circle");
        expect(count?.layout).toEqual({ "text-field": "x", "text-font": ["Source Sans Pro Bold"] });
        expect(circle).toEqual(previous.layers[1]);
    });
});
