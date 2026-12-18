/**
 * On a layer of POINTS, a proportional circle is the point's symbol: the point's own disc must
 * not be drawn under it. Drawn, it hid every circle smaller than itself — a national layer of
 * charging stations read as a blue mass dotted with the white outlines of sub-pixel circles.
 *
 * Two paths build the point paint, and both must take the disc off: the creation
 * (`_addPointSubLayers`) and every re-style (`applyLayerStyle`), which rebuilds the paint from
 * scratch. A point without a positive value draws no circle: it keeps its disc.
 */

import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { createExpression } from "@maplibre/maplibre-gl-style-spec";

vi.mock("../../src/kernel/events/event-bus.js", () => ({
    dispatchGeoLeafEvent: vi.fn(),
}));

import { MaplibreAdapter } from "../../src/adapters/maplibre/maplibre-adapter.js";
import { hideProportionalPoints } from "../../src/adapters/maplibre/maplibre-style-converter.js";
import { toSubLayerId } from "../../src/adapters/maplibre/maplibre-layer-registry.js";
import type { ResolvedProportional } from "../../src/contracts/map-adapter.types.js";

const OPACITY_SPEC = {
    type: "number",
    "property-type": "data-driven",
    expression: { interpolated: false, parameters: ["zoom", "feature", "feature-state"] },
} as never;

const BORNES: ResolvedProportional = { field: "nb_pdc", maxRadius: 5, maxValue: 505 };

interface LayerDef {
    id: string;
    paint?: Record<string, unknown>;
}

const g = globalThis as unknown as { maplibregl?: unknown };
let map: { setPaintProperty: Mock; [member: string]: unknown };
let layers: Record<string, LayerDef>;

/** Evaluates an opacity expression (or a constant) for one value of the field. */
function opacityAt(expr: unknown, value: unknown): number {
    if (typeof expr === "number") return expr;
    const parsed = createExpression(expr, OPACITY_SPEC);
    if (parsed.result !== "success") throw new Error(JSON.stringify(parsed.value));
    return parsed.value.evaluate(
        { zoom: 5 },
        { type: "Point", properties: { nb_pdc: value } } as never,
        {}
    ) as number;
}

/** The last value written for a property of the point sub-layer: at creation, then restyles. */
function pointPaint(prop: string): unknown {
    const id = toSubLayerId("bornes", "circle");
    const calls = map.setPaintProperty.mock.calls.filter(
        (c: unknown[]) => c[0] === id && c[1] === prop
    );
    return calls.length > 0 ? calls.at(-1)?.[2] : layers[id]?.paint?.[prop];
}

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

function adapterWithPoints(options?: Record<string, unknown>): MaplibreAdapter {
    const adapter = new MaplibreAdapter();
    adapter.init({ container: "map", center: { lat: 0, lng: 0 }, zoom: 10 });
    adapter.addGeoJSONLayer(
        "bornes",
        {
            type: "FeatureCollection",
            features: [
                {
                    type: "Feature",
                    geometry: { type: "Point", coordinates: [0, 0] },
                    properties: { nb_pdc: 2 },
                },
            ],
        },
        { fillColor: "#2b6cb0", fillOpacity: 0.7, radius: 6, ...options }
    );
    return adapter;
}

describe("hideProportionalPoints", () => {
    it("takes the disc off where a circle stands, and keeps it where none does", () => {
        const paint: Record<string, unknown> = { "circle-opacity": 0.7 };
        hideProportionalPoints(paint, BORNES);
        expect(opacityAt(paint["circle-opacity"], 2)).toBe(0);
        expect(opacityAt(paint["circle-stroke-opacity"], "505")).toBe(0);
        expect(opacityAt(paint["circle-opacity"], null)).toBe(0.7);
        expect(opacityAt(paint["circle-opacity"], 0)).toBe(0.7);
        expect(opacityAt(paint["circle-stroke-opacity"], "n/a")).toBe(1);
    });

    it("changes nothing without a proportional block", () => {
        const paint: Record<string, unknown> = { "circle-opacity": 0.7 };
        hideProportionalPoints(paint, undefined);
        expect(paint).toEqual({ "circle-opacity": 0.7 });
    });
});

describe("a point layer wearing proportional circles", () => {
    it("draws no disc under a circle at creation", () => {
        adapterWithPoints({ proportional: BORNES });
        expect(opacityAt(pointPaint("circle-opacity"), 2)).toBe(0);
        expect(opacityAt(pointPaint("circle-opacity"), null)).toBe(0.7);
    });

    it("keeps the disc off after a re-style, and gives it back when the circles go", () => {
        const adapter = adapterWithPoints();
        expect(opacityAt(pointPaint("circle-opacity"), 2)).toBe(0.7);
        adapter.setLayerStyle("bornes", { fillOpacity: 0.7, proportional: BORNES });
        expect(opacityAt(pointPaint("circle-opacity"), 2)).toBe(0);
        expect(opacityAt(pointPaint("circle-stroke-opacity"), 2)).toBe(0);
        adapter.setLayerStyle("bornes", { fillOpacity: 0.7 });
        expect(opacityAt(pointPaint("circle-opacity"), 2)).toBe(0.7);
    });

    it("keeps the disc of a vector-tile layer, which draws no circle", () => {
        const adapter = adapterWithPoints();
        // A vector-tile layer's registry entry, as `buildVectorTileLayer` marks it.
        const registry = (adapter as unknown as { _layerRegistry: { get(id: string): object } })
            ._layerRegistry;
        Object.assign(registry.get("bornes"), { isVectorTile: true });
        adapter.setLayerStyle("bornes", { fillOpacity: 0.7, proportional: BORNES });
        expect(opacityAt(pointPaint("circle-opacity"), 2)).toBe(0.7);
    });
});
