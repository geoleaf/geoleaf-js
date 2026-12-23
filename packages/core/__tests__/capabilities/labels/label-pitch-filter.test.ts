/**
 * `label.maxPitch` — labels hidden above a tilt of the map.
 *
 * The condition is `["<=", ["pitch"], maxPitch]`, and the style specification accepts `["pitch"]`
 * ONLY in the filter of a symbol layer. So it goes in the label layer's own filter, built with
 * the layer — never through the registry's per-layer filter owners, which reach the fill, line
 * and circle sub-layers too, where the engine refuses it. These tests validate what the renderer
 * builds against the specification the engine ships.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";

let addedLayer: Record<string, unknown> | undefined;

const nativeMap = {
    getSource: () => ({}),
    getLayer: () => null,
    removeLayer: vi.fn(),
    addLayer: (spec: Record<string, unknown>) => {
        addedLayer = spec;
    },
    setFilter: vi.fn(),
    // A basemap that names no font: the renderer draws no label over a style without one.
    getStyle: () => ({ layers: [{ id: "__basemap__", type: "raster" }] }),
};
const mapAdapter = {
    getNativeMap: () => nativeMap,
    followLayerFilter: vi.fn(),
    getLayerRegistry: () => ({
        getSourceId: (id: string) => `gl-src-${id}`,
        get: () => undefined,
    }),
};

vi.mock("../../../src/utils/log/index.js", () => ({
    Log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock("../../../src/api/geoleaf.core.js", () => ({
    Core: { getMap: vi.fn(() => mapAdapter) },
}));

import { LabelRenderer } from "../../../src/capabilities/labels/label-renderer.js";

function labelLayerFor(style: Record<string, unknown>): Record<string, unknown> {
    addedLayer = undefined;
    LabelRenderer.createSymbolLayerForMapLibre("ly1", { labelId: "name" }, style, new Map());
    if (!addedLayer) throw new Error("no label layer was added");
    return addedLayer;
}

/** The specification's verdict on a style holding these layers over one GeoJSON source. */
function specErrors(layers: Record<string, unknown>[]): string[] {
    const style = {
        version: 8,
        glyphs: "https://glyphs.example/{fontstack}/{range}.pbf",
        sources: {
            "gl-src-ly1": { type: "geojson", data: { type: "FeatureCollection", features: [] } },
        },
        layers,
    };
    return validateStyleMin(style as never).map((e) => e.message);
}

beforeEach(() => {
    vi.clearAllMocks();
});

describe("label.maxPitch — the label layer's own filter", () => {
    it("builds the symbol layer with ['<=', ['pitch'], maxPitch]", () => {
        expect(labelLayerFor({ maxPitch: 45 }).filter).toEqual(["<=", ["pitch"], 45]);
    });

    it("keeps a tilt of 0, which hides the labels as soon as the map tilts", () => {
        expect(labelLayerFor({ maxPitch: 0 }).filter).toEqual(["<=", ["pitch"], 0]);
    });

    it("builds no filter when no tilt is declared, as before", () => {
        expect("filter" in labelLayerFor({})).toBe(false);
    });

    it("builds no filter from a value no schema checked", () => {
        expect("filter" in labelLayerFor({ maxPitch: "45" })).toBe(false);
        expect("filter" in labelLayerFor({ maxPitch: -1 })).toBe(false);
        expect("filter" in labelLayerFor({ maxPitch: Number.NaN })).toBe(false);
    });

    it("sets it at construction, never through a filter written afterwards", () => {
        labelLayerFor({ maxPitch: 45 });
        expect(nativeMap.setFilter).not.toHaveBeenCalled();
    });
});

describe("the label layer follows its layer's filters", () => {
    // A feature filtered out on the GPU path kept its label: the label layer is none of the
    // registry's sub-layers, so the filter never reached it.
    it("asks the adapter to compose them with the filter it was built with", () => {
        labelLayerFor({ maxPitch: 45 });
        expect(mapAdapter.followLayerFilter).toHaveBeenCalledWith("ly1", "gl-ly1-label-text");
    });

    it("leaves a composition of the tilt bound and a panel filter valid for the engine", () => {
        const built = labelLayerFor({ maxPitch: 45 });
        const panel = ["in", ["id"], ["literal", [1, 3]]];
        const composed = { ...built, filter: ["all", built.filter, panel] };
        expect(specErrors([composed])).toEqual([]);
    });
});

describe("label.maxPitch — against the style specification", () => {
    it("is a filter the specification accepts on the label layer", () => {
        expect(specErrors([labelLayerFor({ maxPitch: 45 })])).toEqual([]);
    });

    it("would be refused on any other sub-layer — why it lives in the label layer alone", () => {
        const filter = labelLayerFor({ maxPitch: 45 }).filter;
        const errors = specErrors([
            { id: "gl-ly1-fill", type: "fill", source: "gl-src-ly1", filter },
        ]);
        expect(errors.join(" ")).toMatch(/pitch/);
    });
});
