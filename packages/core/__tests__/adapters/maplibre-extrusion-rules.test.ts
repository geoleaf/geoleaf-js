/**
 * An extruded layer colours its volumes by its style rules, as a flat polygon colours its fill.
 *
 * Two paths build the fill-extrusion paint, and both must read the rules: the creation
 * (`_addPolygonSubLayers`) and every re-style (`applyLayerStyle`), which rebuilds the paint from
 * scratch. Without the rules, every building of a style keyed on a class (an energy label, a
 * construction period) drew in the base colour.
 */

import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { createExpression } from "@maplibre/maplibre-gl-style-spec";

vi.mock("../../src/kernel/events/event-bus.js", () => ({
    dispatchGeoLeafEvent: vi.fn(),
}));

import { MaplibreAdapter } from "../../src/adapters/maplibre/maplibre-adapter.js";
import { toSubLayerId } from "../../src/adapters/maplibre/maplibre-layer-registry.js";

const HEIGHT_SPEC = {
    type: "number",
    "property-type": "data-driven",
    expression: { interpolated: true, parameters: ["zoom", "feature", "feature-state"] },
} as never;

const COLOR_SPEC = {
    type: "color",
    "property-type": "data-driven",
    expression: { interpolated: true, parameters: ["zoom", "feature", "feature-state"] },
} as never;

interface LayerDef {
    id: string;
    paint?: Record<string, unknown>;
}

const g = globalThis as unknown as { maplibregl?: unknown };
let map: { setPaintProperty: Mock; [member: string]: unknown };
let layers: Record<string, LayerDef>;

const BASE = {
    fillColor: "#bdbdbd",
    fillExtrusionColor: "#bdbdbd",
    fillExtrusionHeight: "hauteur",
};
const rule = (field: string, value: string, color: string) => ({
    when: { field, operator: "==", value },
    style: { fillColor: color, fillExtrusionColor: color },
});
const BY_LABEL = [rule("dpe", "A", "#009c6d"), rule("dpe", "G", "#d7221f")];
const BY_PERIOD = [rule("periode", "avant 1915", "#3f007d")];

/** The value a paint expression gives a building with these properties. */
function valueOf(paint: unknown, spec: unknown, properties: Record<string, unknown>): unknown {
    if (!Array.isArray(paint)) return paint;
    const parsed = createExpression(paint, spec as never);
    if (parsed.result !== "success") throw new Error(JSON.stringify(parsed.value));
    return parsed.value.evaluate({ zoom: 15 }, { type: "Polygon", properties } as never, {});
}
const colourOf = (paint: unknown, properties: Record<string, unknown>) =>
    String(valueOf(paint, COLOR_SPEC, properties));

/** The last value written for a paint key of the extrusion sub-layer: at creation, then restyles. */
function extrusionPaint(prop: string): unknown {
    const id = toSubLayerId("bati", "fill-extrusion");
    const calls = map.setPaintProperty.mock.calls.filter(
        (c: unknown[]) => c[0] === id && c[1] === prop
    );
    return calls.length > 0 ? calls.at(-1)?.[2] : layers[id]?.paint?.[prop];
}
const extrusionColour = () => extrusionPaint("fill-extrusion-color");

beforeEach(() => {
    const sources: Record<string, Record<string, unknown>> = {};
    layers = {};
    map = {
        on: vi.fn(),
        off: vi.fn(),
        once: vi.fn(),
        getContainer: vi.fn(() => document.createElement("div")),
        getCanvas: vi.fn(() => ({ style: { cursor: "" } })),
        addSource: vi.fn((id: string, cfg: Record<string, unknown>) => {
            sources[id] = { id, ...cfg, setData: vi.fn(), updateData: vi.fn() };
        }),
        getSource: vi.fn((id: string) => sources[id] || null),
        removeSource: vi.fn(),
        addLayer: vi.fn((def: LayerDef) => {
            layers[def.id] = def;
        }),
        getLayer: vi.fn((id: string) => layers[id] || null),
        getLayersOrder: vi.fn(() => Object.keys(layers)),
        removeLayer: vi.fn(),
        setLayoutProperty: vi.fn(),
        setPaintProperty: vi.fn(),
        setFilter: vi.fn(),
        setLayerZoomRange: vi.fn(),
        addImage: vi.fn(),
        hasImage: vi.fn(() => false),
        loaded: vi.fn(() => true),
        isStyleLoaded: vi.fn(() => true),
        addControl: vi.fn(),
    };
    g.maplibregl = {
        Map: vi.fn(
            class {
                constructor() {
                    return map;
                }
            }
        ),
    };
});

afterEach(() => {
    delete g.maplibregl;
});

function adapterWithBuildings(styleRules?: unknown[]): MaplibreAdapter {
    const adapter = new MaplibreAdapter();
    adapter.init({ container: "map", center: { lat: 45.76, lng: 4.83 }, zoom: 15 });
    adapter.addGeoJSONLayer(
        "bati",
        {
            type: "FeatureCollection",
            features: [
                {
                    type: "Feature",
                    geometry: {
                        type: "Polygon",
                        coordinates: [
                            [
                                [4.83, 45.76],
                                [4.831, 45.76],
                                [4.831, 45.761],
                                [4.83, 45.76],
                            ],
                        ],
                    },
                    properties: { hauteur: 20, dpe: "A", periode: "avant 1915" },
                },
            ],
        },
        { ...BASE, geometry: "fill-extrusion", ...(styleRules && { styleRules }) } as never
    );
    return adapter;
}

describe("fill-extrusion and style rules", () => {
    it("colours the volumes by the rules at creation", () => {
        adapterWithBuildings(BY_LABEL);
        const paint = extrusionColour();
        expect(colourOf(paint, { dpe: "A" })).toBe("#009c6d");
        expect(colourOf(paint, { dpe: "G" })).toBe("#d7221f");
        expect(colourOf(paint, { dpe: null })).toBe("#bdbdbd");
    });

    it("keeps each building at its height when the rules colour it", () => {
        adapterWithBuildings(BY_LABEL);
        const height = extrusionPaint("fill-extrusion-height");
        expect(valueOf(height, HEIGHT_SPEC, { hauteur: 20, dpe: "A" })).toBe(20);
        expect(valueOf(height, HEIGHT_SPEC, { hauteur: 7.5, dpe: null })).toBe(7.5);
    });

    it("recolours the volumes by the rules of a restyle", () => {
        const adapter = adapterWithBuildings(BY_LABEL);
        adapter.setLayerStyle("bati", { ...BASE, styleRules: BY_PERIOD } as never);
        const paint = extrusionColour();
        expect(colourOf(paint, { periode: "avant 1915" })).toBe("#3f007d");
        expect(colourOf(paint, { dpe: "A" })).toBe("#bdbdbd");
    });

    it("keeps one colour without rules", () => {
        adapterWithBuildings();
        expect(extrusionColour()).toBe("#bdbdbd");
    });
});
