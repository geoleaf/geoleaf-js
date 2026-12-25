/**
 * Unit tests for the GeoJSON point-layer symbol injector (S10 F5 — pure taxonomy
 * bridge). The injector delegates entirely to the taxonomy resolver
 * (`GeoLeaf.Taxonomy.resolvePoiIcon`, via the layer's `modules.taxonomy` binding);
 * there is no legacy category fallback and no `Config` argument.
 *
 * Covers:
 *  - taxonomy resolves (useIcon:true) → symbolId injected
 *  - taxonomy declines (useIcon:false) → nothing injected
 *  - resolver absent (Lite bundle) → nothing injected
 *  - no layerId → resolver skipped → nothing injected
 *  - geometry filtering (Point/MultiPoint only)
 *  - the resolver receives a {layerId, properties} shim
 */
import { describe, expect, it, vi } from "vitest";

import { withSymbolIds } from "../../src/kernel/geojson/loader/symbol-injector.js";

type PointFeature = {
    type: string;
    geometry: { type: string; coordinates: number[] };
    properties: Record<string, unknown>;
};

/** One GeoJSON Point feature carrying `categoryId`. */
function pointFeature(props: Record<string, unknown> = { categoryId: "cat" }): PointFeature {
    return { type: "Feature", geometry: { type: "Point", coordinates: [0, 0] }, properties: props };
}

describe("symbol-injector — withSymbolIds (S10 F5 pure taxonomy bridge)", () => {
    it("injects the taxonomy symbolId when the resolver returns useIcon:true", () => {
        const data: { features: [PointFeature] } = { features: [pointFeature()] };
        const taxonomyResolve = vi.fn(() => ({ useIcon: true, symbolId: "tax-icon" }));
        const drawn = withSymbolIds(data, "layer-1", taxonomyResolve);
        expect(drawn.features[0].properties.symbolId).toBe("tax-icon");
        // Written for the engine: the data the store keeps carries nothing of it.
        expect(data.features[0].properties).not.toHaveProperty("symbolId");
        expect(drawn.features[0].geometry).toBe(data.features[0].geometry);
    });

    it("injects nothing when the taxonomy resolver returns useIcon:false", () => {
        const data: { features: [PointFeature] } = { features: [pointFeature()] };
        const taxonomyResolve = vi.fn(() => ({ useIcon: false, symbolId: null }));
        const drawn = withSymbolIds(data, "layer-1", taxonomyResolve);
        expect(drawn.features[0].properties.symbolId).toBeUndefined();
    });

    it("injects nothing when the taxonomy resolver is absent (Lite bundle)", () => {
        const data: { features: [PointFeature] } = { features: [pointFeature()] };
        const drawn = withSymbolIds(data, "layer-1"); // no resolver
        expect(drawn.features[0].properties.symbolId).toBeUndefined();
    });

    it("injects nothing (resolver skipped) when no layerId is provided", () => {
        const data: { features: [PointFeature] } = { features: [pointFeature()] };
        const taxonomyResolve = vi.fn(() => ({ useIcon: true, symbolId: "tax-icon" }));
        const drawn = withSymbolIds(data, undefined, taxonomyResolve);
        expect(taxonomyResolve).not.toHaveBeenCalled();
        expect(drawn.features[0].properties.symbolId).toBeUndefined();
    });

    it("ignores non-point geometries and processes MultiPoint", () => {
        const line: { type: string; geometry: object; properties: Record<string, unknown> } = {
            type: "Feature",
            geometry: { type: "LineString", coordinates: [] },
            properties: { categoryId: "cat" },
        };
        const multi: { type: string; geometry: object; properties: Record<string, unknown> } = {
            type: "Feature",
            geometry: { type: "MultiPoint", coordinates: [[0, 0]] },
            properties: { categoryId: "cat" },
        };
        const data = { features: [line, multi] };
        const taxonomyResolve = vi.fn(() => ({ useIcon: true, symbolId: "tax-icon" }));
        const drawn = withSymbolIds(data, "layer-1", taxonomyResolve);
        expect(drawn.features[0]?.properties.symbolId).toBeUndefined();
        expect(drawn.features[1]?.properties.symbolId).toBe("tax-icon");
    });

    it("passes a {layerId, properties} shim to the taxonomy resolver", () => {
        const props = { categoryId: "cat", subCategoryId: "sub" };
        const data = { features: [pointFeature(props)] };
        const taxonomyResolve = vi.fn(() => ({ useIcon: true, symbolId: "tax-icon" }));
        withSymbolIds(data, "layer-x", taxonomyResolve);
        expect(taxonomyResolve).toHaveBeenCalledWith({ layerId: "layer-x", properties: props });
    });
});
