/**
 * Proportional symbols: the circles a polygon layer draws must stand INSIDE its shapes, follow
 * every write of its data, and go away with the style that declared them. The radius must make
 * the circle's AREA proportional to the value.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { createExpression } from "@maplibre/maplibre-gl-style-spec";
import { MaplibreLayerRegistry } from "../../src/adapters/maplibre/maplibre-layer-registry.js";
import { ProportionalSymbols } from "../../src/adapters/maplibre/maplibre-proportional.js";
import {
    proportionalCircleFilter,
    proportionalCirclePaint,
} from "../../src/adapters/maplibre/maplibre-style-converter.js";
import type { ResolvedProportional } from "../../src/contracts/map-adapter.types.js";
import type { MaplibreMap } from "../../src/adapters/maplibre/maplibre-adapter-types.js";

const NUMBER_SPEC = {
    type: "number",
    "property-type": "data-driven",
    expression: { interpolated: false, parameters: ["zoom", "feature"] },
} as never;
const FILTER_SPEC = {
    type: "boolean",
    "property-type": "data-driven",
    expression: { interpolated: false, parameters: ["zoom", "feature"] },
} as never;

/** The anchor source of a layer, as the adapter names it. */
const toAnchorSourceId = (id: string) => `gl-src-${id}-anchors`;

const STYLE: ResolvedProportional = { field: "pop", maxRadius: 30, maxValue: 400 };

// A U: the centre of its box, (2, 2), lies in the notch between the two arms.
const U = {
    type: "Polygon",
    coordinates: [
        [
            [0, 0],
            [4, 0],
            [4, 4],
            [3, 4],
            [3, 1],
            [1, 1],
            [1, 4],
            [0, 4],
            [0, 0],
        ],
    ],
};

function feature(id: number, geometry: unknown, pop: unknown) {
    return { type: "Feature", properties: { id, pop }, geometry };
}

interface FakeSource {
    spec: Record<string, unknown>;
    setData: ReturnType<typeof vi.fn>;
    updateData: ReturnType<typeof vi.fn>;
    getData: ReturnType<typeof vi.fn>;
}

function fakeMap() {
    const sources = new Map<string, FakeSource>();
    const layers = new Map<string, Record<string, unknown>>();
    const order: string[] = [];
    const map = {
        addSource: vi.fn((id: string, spec: Record<string, unknown>) => {
            sources.set(id, {
                spec,
                setData: vi.fn(),
                updateData: vi.fn(() => Promise.resolve()),
                getData: vi.fn(() => Promise.resolve(spec.data)),
            });
        }),
        getSource: vi.fn((id: string) => sources.get(id)),
        removeSource: vi.fn((id: string) => sources.delete(id)),
        addLayer: vi.fn((spec: Record<string, unknown>, before?: string) => {
            layers.set(spec.id as string, spec);
            const at = before ? order.indexOf(before) : -1;
            if (at === -1) order.push(spec.id as string);
            else order.splice(at, 0, spec.id as string);
        }),
        getLayer: vi.fn((id: string) => layers.get(id)),
        removeLayer: vi.fn((id: string) => {
            layers.delete(id);
            order.splice(order.indexOf(id), 1);
        }),
        getLayersOrder: vi.fn(() => [...order]),
    };
    return { map, sources, layers, order, native: map as unknown as MaplibreMap };
}

/** A polygon layer `dep`, ranked 0, under a layer `top`, ranked 1. */
function setup(geometryTypes = ["Polygon"]) {
    const fake = fakeMap();
    const registry = new MaplibreLayerRegistry();
    for (const [id, z] of [
        ["dep", 0],
        ["top", 1],
    ] as const) {
        fake.map.addSource(`gl-src-${id}`, { type: "geojson", data: { features: [] } });
        fake.map.addLayer({ id: `gl-${id}-fill`, type: "fill", minzoom: 5 });
        registry.register(id, ["fill"], z, { geometryTypes: new Set(geometryTypes) });
    }
    return { ...fake, registry, symbols: new ProportionalSymbols() };
}

/** The collection the `call`-th `setData` wrote. */
function written(source: FakeSource, call = 0) {
    return source.setData.mock.calls[call]?.[0] as {
        features: { geometry: { coordinates: number[] }; properties: unknown }[];
    };
}

/** The diff the `call`-th `updateData` applied. */
function applied(source: FakeSource, call = 0) {
    return source.updateData.mock.calls[call]?.[0] as {
        add: { geometry: { type: string } }[];
        remove: unknown[];
        update: { id: unknown; newGeometry?: { type: string } }[];
    };
}

/** Evaluates the paint's radius for one value of the field. */
function radius(p: ResolvedProportional, value: unknown): number {
    const parsed = createExpression(proportionalCirclePaint(p)["circle-radius"], NUMBER_SPEC);
    if (parsed.result !== "success") throw new Error("invalid expression");
    return parsed.value.evaluate({ zoom: 0 }, {
        type: "Point",
        properties: { [p.field]: value },
    } as never) as number;
}

describe("proportionalCirclePaint", () => {
    it("makes the circle's area proportional to the value", () => {
        expect(radius(STYLE, 400)).toBeCloseTo(30);
        expect(radius(STYLE, 100)).toBeCloseTo(15);
        expect(radius(STYLE, "25")).toBeCloseTo(7.5);
        expect(radius(STYLE, 1600)).toBeCloseTo(60);
    });

    it("never draws under minRadius, and draws nothing of a missing value", () => {
        expect(radius({ ...STYLE, minRadius: 4 }, 1)).toBe(4);
        expect(radius(STYLE, null)).toBe(0);
        const filter = createExpression(proportionalCircleFilter(STYLE), FILTER_SPEC);
        if (filter.result !== "success") throw new Error("invalid filter");
        const passes = (pop: unknown) =>
            filter.value.evaluate({ zoom: 0 }, { type: "Point", properties: { pop } } as never);
        expect([passes(5), passes("5"), passes(0), passes(null), passes("n/a")]).toEqual([
            true,
            true,
            false,
            false,
            false,
        ]);
    });
});

describe("ProportionalSymbols", () => {
    let s: ReturnType<typeof setup>;
    beforeEach(() => {
        s = setup();
    });

    it("draws the circles above the layer, from anchors inside its shapes", async () => {
        const subId = s.symbols.wear(s.native, s.registry, "dep", STYLE, {
            features: [feature(1, U, 300)],
        });
        expect(subId).toBe("gl-dep-proportional");
        expect(s.order).toEqual(["gl-dep-fill", "gl-dep-proportional", "gl-top-fill"]);
        expect(s.layers.get("gl-dep-proportional")).toMatchObject({
            source: toAnchorSourceId("dep"),
            minzoom: 5,
        });
        expect(s.registry.getSubLayerIds("dep")).toContain("gl-dep-proportional");

        const anchors = s.sources.get(toAnchorSourceId("dep")) as FakeSource;
        await vi.waitFor(() => expect(anchors.setData).toHaveBeenCalledTimes(1));
        const [x = NaN, y = NaN] = written(anchors).features[0]?.geometry.coordinates ?? [];
        // Inside an arm or the base of the U — never the notch the centre of its box is in.
        expect((y < 1 && x > 0 && x < 4) || (y >= 1 && (x < 1 || x > 3))).toBe(true);
        expect(written(anchors).features[0]?.properties).toEqual({
            id: 1,
            pop: 300,
        });
    });

    it("translates a diff: each geometry becomes its anchor, a lost inside its removal", async () => {
        s.symbols.wear(s.native, s.registry, "dep", STYLE, { features: [] });
        const line = {
            type: "LineString",
            coordinates: [
                [0, 0],
                [1, 1],
            ],
        };
        s.symbols.reanchorDiff(s.native, "dep", {
            add: [feature(2, U, 10) as GeoJSON.Feature],
            update: [
                { id: 1, newGeometry: line as GeoJSON.Geometry },
                { id: 3, addOrUpdateProperties: [{ key: "pop", value: 9 }] },
                { id: 4, newGeometry: U as GeoJSON.Geometry },
            ],
        });
        const anchors = s.sources.get(toAnchorSourceId("dep")) as FakeSource;
        await vi.waitFor(() => expect(anchors.updateData).toHaveBeenCalledTimes(1));
        const diff = applied(anchors);
        expect(diff.add[0]?.geometry.type).toBe("Point");
        expect(diff.remove).toEqual([1]);
        expect(diff.update[0]).toEqual({
            id: 3,
            addOrUpdateProperties: [{ key: "pop", value: 9 }],
        });
        expect(diff.update[1]?.id).toBe(4);
        expect(diff.update[1]?.newGeometry?.type).toBe("Point");
    });

    it("re-anchors a whole new collection", async () => {
        s.symbols.wear(s.native, s.registry, "dep", STYLE, { features: [] });
        s.symbols.reanchor(s.native, "dep", { features: [feature(1, U, 1), feature(2, U, 2)] });
        const anchors = s.sources.get(toAnchorSourceId("dep")) as FakeSource;
        await vi.waitFor(() => expect(anchors.setData).toHaveBeenCalledTimes(2));
        expect(written(anchors, 1).features).toHaveLength(2);
    });

    it("reads the layer's own source when restyled without its data", async () => {
        (s.sources.get("gl-src-dep") as FakeSource).getData.mockResolvedValue({
            features: [feature(1, U, 3)],
        });
        s.symbols.wear(s.native, s.registry, "dep", STYLE);
        const anchors = s.sources.get(toAnchorSourceId("dep")) as FakeSource;
        await vi.waitFor(() => expect(anchors.setData).toHaveBeenCalledTimes(1));
        expect(written(anchors).features).toHaveLength(1);
    });

    it("keeps the sub-layer for the same style, rebuilds it for another, drops it for none", () => {
        s.symbols.wear(s.native, s.registry, "dep", STYLE, { features: [] });
        expect(s.symbols.wear(s.native, s.registry, "dep", { ...STYLE }, { features: [] })).toBe(
            null
        );
        expect(s.map.addLayer).toHaveBeenCalledTimes(3);
        const other = { ...STYLE, maxRadius: 20 };
        expect(s.symbols.wear(s.native, s.registry, "dep", other, { features: [] })).toBe(
            "gl-dep-proportional"
        );
        expect(s.map.addLayer).toHaveBeenCalledTimes(4);
        expect(s.layers.get("gl-dep-proportional")?.paint).toEqual(proportionalCirclePaint(other));

        expect(s.symbols.wear(s.native, s.registry, "dep", undefined)).toBe(null);
        expect(s.layers.has("gl-dep-proportional")).toBe(false);
        expect(s.sources.has(toAnchorSourceId("dep"))).toBe(false);
        expect(s.registry.getSubLayerIds("dep")).toEqual(["gl-dep-fill"]);
    });

    it("draws none on a layer of lines, and says so", () => {
        const lines = setup(["LineString"]);
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        expect(lines.symbols.wear(lines.native, lines.registry, "dep", STYLE, {})).toBe(null);
        expect(lines.sources.has(toAnchorSourceId("dep"))).toBe(false);
        warn.mockRestore();
    });

    it("draws none on a vector-tile layer, whose polygons it never holds whole", () => {
        const tiled = fakeMap();
        const registry = new MaplibreLayerRegistry();
        registry.register("vt", ["fill"], 0, {
            isVectorTile: true,
            sourceLayer: "communes",
            geometryTypes: new Set(["Polygon"]),
        });
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        const symbols = new ProportionalSymbols();
        expect(symbols.wear(tiled.native, registry, "vt", STYLE)).toBe(null);
        expect(tiled.map.addSource).not.toHaveBeenCalled();
        warn.mockRestore();
    });

    it("takes the anchor source off with the layer, and writes nothing after", async () => {
        s.symbols.wear(s.native, s.registry, "dep", STYLE, { features: [feature(1, U, 1)] });
        const anchors = s.sources.get(toAnchorSourceId("dep")) as FakeSource;
        s.symbols.drop(s.native, "dep");
        expect(s.sources.has(toAnchorSourceId("dep"))).toBe(false);
        await new Promise((r) => setTimeout(r, 20));
        expect(anchors.setData).not.toHaveBeenCalled();
    });
});
