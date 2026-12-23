/**
 * Unit tests — `adapters/maplibre/maplibre-raster.ts`, the engine side of
 * `IMapAdapter.addRasterLayer` / `setRasterOpacity`.
 *
 * A raster layer is ranked like a vector layer, so these tests run on a map that keeps the
 * ORDER of its layers. Every case marked 🔴 was seen red under the mutation its comment names.
 */

import { describe, expect, it, vi } from "vitest";
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import {
    buildRasterLayer,
    setRasterLayerOpacity,
} from "../../src/adapters/maplibre/maplibre-raster.js";
import {
    MaplibreLayerRegistry,
    SENTINEL_POI,
} from "../../src/adapters/maplibre/maplibre-layer-registry.js";
import type { RasterLayerSpec } from "../../src/contracts/raster-layer.contract.js";

function makeOrderedMap() {
    const order: string[] = [SENTINEL_POI];
    const sources = new Map<string, Record<string, unknown>>();
    const paint = new Map<string, Record<string, unknown>>();
    return {
        order,
        sources,
        paint,
        getLayer: vi.fn((id: string) => (order.includes(id) ? { id } : undefined)),
        getLayersOrder: vi.fn(() => [...order]),
        addLayer: vi.fn(
            (spec: { id: string; paint?: Record<string, unknown> }, beforeId?: string) => {
                const at = beforeId === undefined ? -1 : order.indexOf(beforeId);
                if (at === -1) order.push(spec.id);
                else order.splice(at, 0, spec.id);
                paint.set(spec.id, { ...(spec.paint ?? {}) });
            }
        ),
        removeLayer: vi.fn((id: string) => {
            order.splice(order.indexOf(id), 1);
        }),
        getSource: vi.fn((id: string) => sources.get(id)),
        // The live source is the engine's own object, never the spec it was given.
        addSource: vi.fn((id: string, spec: Record<string, unknown>) => {
            sources.set(id, { ...spec });
        }),
        removeSource: vi.fn((id: string) => sources.delete(id)),
        setPaintProperty: vi.fn((id: string, prop: string, value: unknown) => {
            paint.set(id, { ...(paint.get(id) ?? {}), [prop]: value });
        }),
    };
}

type OrderedMap = ReturnType<typeof makeOrderedMap>;
const engine = (map: OrderedMap) => map as unknown as Parameters<typeof buildRasterLayer>[0];

const TILES: RasterLayerSpec = {
    zIndex: 15,
    opacity: 0.7,
    source: "tiles",
    tiles: ["https://t.example.test/{z}/{x}/{y}.png"],
    tileSize: 256,
    scheme: "xyz",
};

/** A vector layer, added the way the GeoJSON builder does: anchor from the rank, then register. */
function addVector(map: OrderedMap, registry: MaplibreLayerRegistry, id: string, zIndex: number) {
    const anchor = registry.getInsertBeforeId(zIndex);
    const before = map.getLayer(anchor) ? anchor : undefined;
    for (const type of ["fill", "line"] as const) map.addLayer({ id: `gl-${id}-${type}` }, before);
    registry.register(id, ["fill", "line"], zIndex);
}

function setup() {
    const map = makeOrderedMap();
    const registry = new MaplibreLayerRegistry();
    const build = (id: string, spec: RasterLayerSpec) =>
        buildRasterLayer(engine(map), registry, () => {}, id, spec);
    return { map, registry, build };
}

describe("buildRasterLayer — where the image lands", () => {
    it("🔴 is drawn BETWEEN two vector layers of lower and higher rank (mutation: no anchor)", () => {
        const { map, registry, build } = setup();
        addVector(map, registry, "under", 10);
        addVector(map, registry, "over", 20);

        expect(build("risk", TILES)).toEqual(["gl-risk-raster"]);

        expect(map.order).toEqual([
            "gl-under-fill",
            "gl-under-line",
            "gl-risk-raster",
            "gl-over-fill",
            "gl-over-line",
            SENTINEL_POI,
        ]);
    });

    it("stays under the points-of-interest sentinel at the highest rank", () => {
        const { map, registry, build } = setup();
        addVector(map, registry, "a", 10);
        build("risk", { ...TILES, zIndex: 999 });
        expect(map.order.indexOf("gl-risk-raster")).toBeLessThan(map.order.indexOf(SENTINEL_POI));
    });

    it("anchors a vector layer added later by the raster's rank", () => {
        const { map, registry, build } = setup();
        build("risk", TILES);
        addVector(map, registry, "low", 5);
        expect(map.order.indexOf("gl-low-line")).toBeLessThan(map.order.indexOf("gl-risk-raster"));
    });

    it("registers the layer under its rank, with the raster sub-layer only", () => {
        const { registry, build } = setup();
        build("risk", TILES);
        const entry = registry.get("risk");
        expect(entry?.zIndex).toBe(15);
        expect([...(entry?.subLayerTypes ?? [])]).toEqual(["raster"]);
        expect(entry?.isVectorTile).toBe(false);
    });
});

describe("buildRasterLayer — the source", () => {
    it("adds a raster tile source with its size, scheme and credit", () => {
        const { map, build } = setup();
        build("risk", { ...TILES, scheme: "tms", attribution: "© someone" });
        expect(map.sources.get("gl-src-risk")).toEqual({
            type: "raster",
            tiles: TILES.tiles,
            tileSize: 256,
            scheme: "tms",
            attribution: "© someone",
        });
        expect(map.paint.get("gl-risk-raster")).toEqual({ "raster-opacity": 0.7 });
    });

    it("adds an image source placed by its corners", () => {
        const { map, build } = setup();
        const corners: [[number, number], [number, number], [number, number], [number, number]] = [
            [0, 1],
            [1, 1],
            [1, 0],
            [0, 0],
        ];
        build("plan", {
            zIndex: 1,
            opacity: 1,
            source: "image",
            url: "https://i.example.test/p.png",
            coordinates: corners,
        });
        expect(map.sources.get("gl-src-plan")).toEqual({
            type: "image",
            url: "https://i.example.test/p.png",
            coordinates: corners,
        });
    });

    // The style specification has no `attribution` for an `image` source: the engine refuses
    // the whole source over the unknown key, and a credited image layer drew nothing at all.
    it("🔴 credits an image on its live source, never in the spec the engine validates", () => {
        const { map, build } = setup();
        build("plan", {
            zIndex: 1,
            opacity: 1,
            source: "image",
            url: "https://i.example.test/p.png",
            coordinates: [
                [0, 1],
                [1, 1],
                [1, 0],
                [0, 0],
            ],
            attribution: "© <b>Survey</b>",
        });
        const given = map.addSource.mock.calls[0]?.[1] as Record<string, unknown>;
        expect(given).not.toHaveProperty("attribution");
        const style = { version: 8, sources: { s: given }, layers: [] };
        expect(validateStyleMin(style as never).map((e) => e.message)).toEqual([]);
        expect(map.sources.get("gl-src-plan")?.["attribution"]).toBe("© <b>Survey</b>");
    });

    it("replaces what a previous load of the same layer left", () => {
        const { map, build } = setup();
        build("risk", TILES);
        build("risk", TILES);
        expect(map.order.filter((id) => id === "gl-risk-raster")).toHaveLength(1);
        expect(map.removeSource).toHaveBeenCalledWith("gl-src-risk");
    });
});

describe("buildRasterLayer — the blend mode", () => {
    it("🔴 writes raster-layer-blend beside the opacity (mutation: blend not written)", () => {
        const { map, build } = setup();
        build("relief", { ...TILES, blend: "multiply" });
        expect(map.paint.get("gl-relief-raster")).toEqual({
            "raster-opacity": 0.7,
            "raster-layer-blend": "multiply",
        });
    });

    it("writes nothing when the layer declares no blend mode", () => {
        const { map, build } = setup();
        build("risk", TILES);
        expect(map.paint.get("gl-risk-raster")).not.toHaveProperty("raster-layer-blend");
    });

    it("produces a layer the style specification accepts", () => {
        const { map, build } = setup();
        build("relief", { ...TILES, blend: "soft-light" });
        const style = {
            version: 8,
            sources: { s: { type: "raster", tiles: TILES.tiles, tileSize: 256 } },
            layers: [
                {
                    id: "gl-relief-raster",
                    type: "raster",
                    source: "s",
                    paint: map.paint.get("gl-relief-raster"),
                },
            ],
        };
        expect(validateStyleMin(style as never).map((e) => e.message)).toEqual([]);
    });
});

describe("setRasterLayerOpacity", () => {
    it("sets the opacity of a raster layer, bounded to 0..1", () => {
        const { map, registry, build } = setup();
        build("risk", TILES);
        expect(setRasterLayerOpacity(engine(map), registry, "risk", 0.3)).toBe(true);
        expect(map.paint.get("gl-risk-raster")?.["raster-opacity"]).toBe(0.3);
        expect(setRasterLayerOpacity(engine(map), registry, "risk", 4)).toBe(true);
        expect(map.paint.get("gl-risk-raster")?.["raster-opacity"]).toBe(1);
    });

    it("🔴 refuses a vector layer, an unknown layer and a non-number (mutation: no type check)", () => {
        const { map, registry, build } = setup();
        addVector(map, registry, "a", 10);
        build("risk", TILES);
        expect(setRasterLayerOpacity(engine(map), registry, "a", 0.5)).toBe(false);
        expect(setRasterLayerOpacity(engine(map), registry, "nope", 0.5)).toBe(false);
        expect(setRasterLayerOpacity(engine(map), registry, "risk", Number.NaN)).toBe(false);
        expect(map.setPaintProperty).not.toHaveBeenCalled();
    });
});
