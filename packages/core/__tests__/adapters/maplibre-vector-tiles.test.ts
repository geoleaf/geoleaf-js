/**
 * Unit tests for adapters/maplibre/maplibre-vector-tiles — the engine-side vector-tile
 * builder that the `vector-tiles` capability delegates to (socle B.1). Covers the source
 * assembly (scheme), geometry → sub-layer mapping, registry registration, and the paint
 * update path — the logic that moved out of the VT capability.
 */
import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import {
    buildVectorTileLayer,
    updateVectorTileLayerStyle,
} from "../../src/adapters/maplibre/maplibre-vector-tiles.js";
import {
    MaplibreLayerRegistry,
    SENTINEL_POI,
} from "../../src/adapters/maplibre/maplibre-layer-registry.js";
import { Log } from "../../src/utils/log/index.js";
import type {
    VectorTileLayerSpec,
    VectorTileStyleInput,
} from "../../src/contracts/vector-tiles.contract.js";

/** The slice of a MapLibre layer spec these tests read back. */
type FakeLayerSpec = {
    id: string;
    type?: string;
    filter?: unknown[];
    paint?: Record<string, unknown>;
    [key: string]: unknown;
};

/** The slice of the MapLibre map the vector-tile builder drives. */
interface FakeMap {
    addSource: Mock<(id: string, source: Record<string, unknown>) => void>;
    getSource: Mock<(id: string) => unknown>;
    getLayer: Mock<(id: string) => { id: string } | undefined>;
    addLayer: Mock<(spec: FakeLayerSpec, beforeId?: string) => unknown>;
    removeLayer: Mock<(id: string) => unknown>;
    removeSource: Mock<(id: string) => void>;
    setPaintProperty: Mock<(layerId: string, name: string, value: unknown) => void>;
}

/** The slice of the layer registry the builder reads and writes. */
interface FakeRegistry {
    register: Mock<(...args: unknown[]) => void>;
    getInsertBeforeId: Mock<(zIndex: number) => string>;
}

/** Narrows a lookup that the test expects to succeed, failing loudly when it does not. */
function defined<T>(value: T | undefined): T {
    if (value === undefined) throw new Error("expected a value, got undefined");
    return value;
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const layerSchema = JSON.parse(
    readFileSync(resolve(ROOT, "profiles/schemas/layer-config.schema.json"), "utf8")
);

function makeMap(): FakeMap {
    const layers = new Set<string>();
    return {
        addSource: vi.fn(),
        getSource: vi.fn(() => undefined),
        getLayer: vi.fn((id: string) => (layers.has(id) ? { id } : undefined)),
        addLayer: vi.fn((spec: FakeLayerSpec) => layers.add(spec.id)),
        removeLayer: vi.fn(),
        removeSource: vi.fn(),
        setPaintProperty: vi.fn(),
    };
}

describe("adapters/maplibre-vector-tiles — buildVectorTileLayer (socle B.1)", () => {
    let map: FakeMap;
    let registry: FakeRegistry;
    let ensureSentinel: Mock<() => void>;

    beforeEach(() => {
        map = makeMap();
        registry = { register: vi.fn(), getInsertBeforeId: vi.fn(() => SENTINEL_POI) };
        ensureSentinel = vi.fn();
    });

    const spec = (over: Partial<VectorTileLayerSpec> = {}): VectorTileLayerSpec => ({
        tileUrl: "https://x/{z}/{x}/{y}.pbf",
        sourceLayer: "poi",
        geometryType: "point",
        zIndex: 0,
        source: {},
        style: {},
        ...over,
    });

    it("adds a native vector source with scheme:'tms' when configured", () => {
        buildVectorTileLayer(
            map as never,
            registry as never,
            ensureSentinel,
            "rp",
            spec({ source: { scheme: "tms" } })
        );
        expect(map.addSource).toHaveBeenCalledTimes(1);
        expect(defined(map.addSource.mock.calls[0])[1]).toMatchObject({
            type: "vector",
            scheme: "tms",
        });
    });

    it("declares a pmtiles:// archive as a source URL, never as a tile template", () => {
        buildVectorTileLayer(
            map as never,
            registry as never,
            ensureSentinel,
            "rp",
            spec({
                tileUrl: "pmtiles://https://x/zones.pmtiles",
                source: { minZoom: 2, maxNativeZoom: 9, scheme: "tms" },
            })
        );
        // Zoom range and bounds come from the archive header, through the protocol's TileJSON.
        expect(defined(map.addSource.mock.calls[0])[1]).toEqual({
            type: "vector",
            url: "pmtiles://https://x/zones.pmtiles",
        });
    });

    it("sets the layer's credit, cleaned, on the source — tile template and pmtiles:// alike", () => {
        const credit = '© IGN <img src=x onerror="alert(1)"> · Licence Ouverte 2.0';
        buildVectorTileLayer(
            map as never,
            registry as never,
            ensureSentinel,
            "lyr",
            spec({ attribution: credit })
        );
        buildVectorTileLayer(
            map as never,
            registry as never,
            ensureSentinel,
            "arc",
            spec({ tileUrl: "pmtiles://https://x/zones.pmtiles", attribution: credit })
        );
        for (const call of map.addSource.mock.calls) {
            expect(call[1].attribution).toContain("© IGN");
            expect(call[1].attribution).toContain("Licence Ouverte 2.0");
            expect(call[1].attribution).not.toContain("<img");
        }
        expect(map.addSource).toHaveBeenCalledTimes(2);
    });

    it("sets no credit on the source when the layer has none", () => {
        buildVectorTileLayer(
            map as never,
            registry as never,
            ensureSentinel,
            "lyr",
            spec({ attribution: "  " })
        );
        expect(defined(map.addSource.mock.calls[0])[1]).not.toHaveProperty("attribution");
    });

    it("omits scheme when not 'tms' (MapLibre xyz default)", () => {
        buildVectorTileLayer(
            map as never,
            registry as never,
            ensureSentinel,
            "rp",
            spec({ source: {} })
        );
        expect(defined(map.addSource.mock.calls[0])[1].scheme).toBeUndefined();
    });

    it("point geometry → circle sub-layer, registered, ids returned", () => {
        const ids = buildVectorTileLayer(
            map as never,
            registry as never,
            ensureSentinel,
            "rp",
            spec()
        );
        expect(ensureSentinel).toHaveBeenCalled();
        expect(map.addLayer).toHaveBeenCalledTimes(1);
        expect(defined(map.addLayer.mock.calls[0])[0]).toMatchObject({
            type: "circle",
            "source-layer": "poi",
        });
        expect(ids).toEqual(["gl-rp-circle"]);
        expect(registry.register).toHaveBeenCalledWith("rp", ["circle"], 0, {
            isVectorTile: true,
            sourceLayer: "poi",
        });
    });

    it("line geometry with a hit tolerance → the hit band, under the line, lines only", () => {
        const ids = buildVectorTileLayer(
            map as never,
            registry as never,
            ensureSentinel,
            "rp",
            spec({ geometryType: "line", sourceLayer: "roads", lineHitTolerance: 6 })
        );
        expect(ids).toEqual(["gl-rp-hit", "gl-rp-line"]);
        const hit = defined(map.addLayer.mock.calls[0])[0];
        expect(hit).toMatchObject({
            type: "line",
            "source-layer": "roads",
            paint: { "line-color": "rgba(0, 0, 0, 0)", "line-width": 12 },
            layout: { "line-cap": "round", "line-join": "round" },
            filter: ["match", ["geometry-type"], ["LineString", "MultiLineString"], true, false],
        });
    });

    it("no hit band without a tolerance, nor on a polygon layer", () => {
        const lines = buildVectorTileLayer(
            map as never,
            registry as never,
            ensureSentinel,
            "a",
            spec({ geometryType: "line" })
        );
        const polygons = buildVectorTileLayer(
            map as never,
            registry as never,
            ensureSentinel,
            "b",
            spec({ geometryType: "polygon", lineHitTolerance: 6 })
        );
        expect(lines).toEqual(["gl-a-line"]);
        expect(polygons).toEqual(["gl-b-fill", "gl-b-line"]);
    });

    it("polygon geometry → fill + line sub-layers", () => {
        const ids = buildVectorTileLayer(
            map as never,
            registry as never,
            ensureSentinel,
            "rp",
            spec({ geometryType: "polygon" })
        );
        const types = map.addLayer.mock.calls.map((c) => c[0].type);
        expect(types).toContain("fill");
        expect(types).toContain("line");
        expect(ids.length).toBeGreaterThanOrEqual(2);
    });

    it("mixed geometry → every sub-layer is confined to the geometries it can draw", () => {
        // One source-layer holding points, lines and polygons: the engine does not check the
        // geometry type when it fills a bucket, so an unconfined circle sub-layer draws the
        // vertices of the lines and polygons, and an unconfined fill tries to fill the lines.
        buildVectorTileLayer(
            map as never,
            registry as never,
            ensureSentinel,
            "rp",
            spec({ geometryType: "mixed" })
        );
        const filterOf = (type: string) =>
            defined(defined(map.addLayer.mock.calls.find((c) => c[0].type === type))[0].filter);
        expect(filterOf("fill")).toEqual([
            "match",
            ["geometry-type"],
            ["Polygon", "MultiPolygon"],
            true,
            false,
        ]);
        expect(filterOf("circle")).toEqual([
            "match",
            ["geometry-type"],
            ["Point", "MultiPoint"],
            true,
            false,
        ]);
        expect(filterOf("line")[2]).toContain("LineString");
    });

    it("a homogeneous source-layer carries no geometry filter — there is nothing to confine", () => {
        buildVectorTileLayer(
            map as never,
            registry as never,
            ensureSentinel,
            "rp",
            spec({ geometryType: "polygon" })
        );
        for (const [layer] of map.addLayer.mock.calls) expect(layer.filter).toBeUndefined();
    });

    it("fill-extrusion geometry → a single extrusion sub-layer carrying extrusion paint", () => {
        const ids = buildVectorTileLayer(
            map as never,
            registry as never,
            ensureSentinel,
            "rp",
            spec({
                geometryType: "fill-extrusion",
                style: {
                    defaultStyle: {
                        fillColor: "#f00",
                        fillExtrusionColor: "#0f0",
                        fillExtrusionHeight: 12,
                    },
                },
            })
        );
        expect(ids).toEqual(["gl-rp-fill-extrusion"]);
        const [layerSpec] = defined(map.addLayer.mock.calls[0]);
        expect(layerSpec.type).toBe("fill-extrusion");
        // The build path resolves paint through the same suffix dispatch as the
        // update path, so it inherits the same anchoring requirement.
        expect(Object.keys(defined(layerSpec.paint))).toContain("fill-extrusion-color");
        expect(Object.keys(defined(layerSpec.paint))).not.toContain("fill-color");
    });

    it("casing sub-layer is created before the line, and only when casing is enabled", () => {
        const withCasing = spec({
            geometryType: "linestring",
            style: { defaultStyle: { color: "#000", weight: 2, casing: { enabled: true } } },
        });
        const ids = buildVectorTileLayer(
            map as never,
            registry as never,
            ensureSentinel,
            "rp",
            withCasing
        );
        expect(ids).toEqual(["gl-rp-casing", "gl-rp-line"]);

        const map2 = makeMap();
        const ids2 = buildVectorTileLayer(
            map2 as never,
            { register: vi.fn(), getInsertBeforeId: vi.fn(() => SENTINEL_POI) } as never,
            vi.fn(),
            "rp",
            spec({
                geometryType: "linestring",
                style: { defaultStyle: { color: "#000", casing: { enabled: false } } },
            })
        );
        expect(ids2).toEqual(["gl-rp-line"]);
    });
});

describe("adapters/maplibre-vector-tiles — updateVectorTileLayerStyle", () => {
    it("sets paint properties on existing sub-layers", () => {
        const map = makeMap();
        map.getLayer = vi.fn(() => ({ id: "x" })); // all sub-layers exist
        updateVectorTileLayerStyle(map as never, "rp", ["gl-rp-fill"], {
            defaultStyle: { fillColor: "#f00" },
        });
        expect(map.setPaintProperty).toHaveBeenCalled();
    });

    it("skips sub-layers that don't exist on the map", () => {
        const map = makeMap();
        map.getLayer = vi.fn(() => undefined);
        updateVectorTileLayerStyle(map as never, "rp", ["gl-rp-fill"], { defaultStyle: {} });
        expect(map.setPaintProperty).not.toHaveBeenCalled();
    });

    // ── Sub-layer id → paint dispatch, per id suffix (backlog B.17) ──────────────
    //
    // The dispatch keys off the sub-layer id SUFFIX. `gl-rp-fill-extrusion` and
    // `gl-rp-fill` are distinguishable only because the match is ANCHORED at the end:
    // a substring match ("-fill" is contained in "-fill-extrusion") routes the
    // extrusion sub-layer to the fill branch and paints it with `fill-*` properties
    // MapLibre silently ignores on a fill-extrusion layer — no throw, no visual
    // extrusion. These tests pin the anchoring so a refactor of the dispatch cannot
    // reintroduce it.

    /** Collects the paint property NAMES written for a single sub-layer update. */
    function paintPropsFor(subId: string, style: VectorTileStyleInput) {
        const map = makeMap();
        map.getLayer = vi.fn(() => ({ id: subId }));
        updateVectorTileLayerStyle(map as never, "rp", [subId], style);
        return map.setPaintProperty.mock.calls.map((c) => c[1]);
    }

    it("routes -fill-extrusion to the extrusion paint, never to the fill paint", () => {
        const props = paintPropsFor("gl-rp-fill-extrusion", {
            defaultStyle: {
                fillColor: "#f00",
                fillExtrusionColor: "#0f0",
                fillExtrusionHeight: 12,
            },
        });
        expect(props).toContain("fill-extrusion-color");
        expect(props).toContain("fill-extrusion-height");
        // The decisive assertion: "-fill" must NOT match "gl-rp-fill-extrusion".
        expect(props).not.toContain("fill-color");
        expect(props).not.toContain("fill-outline-color");
    });

    it("routes -fill to the fill paint, never to the extrusion paint", () => {
        const props = paintPropsFor("gl-rp-fill", {
            defaultStyle: { fillColor: "#f00", fillExtrusionColor: "#0f0" },
        });
        expect(props).toContain("fill-color");
        expect(props.some((p) => p.startsWith("fill-extrusion-"))).toBe(false);
    });

    it("skips a -casing sub-layer whose casing is disabled (no paint written)", () => {
        const props = paintPropsFor("gl-rp-casing", {
            defaultStyle: { color: "#000", casing: { enabled: false, color: "#fff" } },
        });
        expect(props).toEqual([]);
    });

    it("paints a -casing sub-layer from the casing config when enabled", () => {
        const props = paintPropsFor("gl-rp-casing", {
            defaultStyle: { weight: 2, casing: { enabled: true, color: "#fff", widthPx: 3 } },
        });
        expect(props).toContain("line-color");
        expect(props).toContain("line-width");
    });

    it("routes -circle and -line to their own paints", () => {
        expect(paintPropsFor("gl-rp-circle", { defaultStyle: { radius: 7 } })).toContain(
            "circle-radius"
        );
        expect(paintPropsFor("gl-rp-line", { defaultStyle: { weight: 4 } })).toContain(
            "line-width"
        );
    });

    it("ignores a sub-layer id with an unknown suffix", () => {
        expect(paintPropsFor("gl-rp-symbol", { defaultStyle: { fillColor: "#f00" } })).toEqual([]);
    });
});

// ── Stale sub-layer cleanup (CAPACITÉS B.44) ────────────────────────────────────
//
// `_removeStaleVtSource` runs at the top of every rebuild (rapid basemap switching,
// theme change) and must drop the sub-layers the PREVIOUS cycle created. Its id list
// was written by hand and drifted from the builder's: it purged `gl-<id>-line-casing`
// while `_addVtSubLayer(ctx, "casing", "line")` produces `gl-<id>-casing` via
// `toSubLayerId` (LAYER_PREFIX + layerId + "-" + TYPE, not the MapLibre type). The
// casing sub-layer therefore survived every rebuild, and `removeSource` then ran with
// a layer still referencing the source.
describe("adapters/maplibre-vector-tiles — stale sub-layer cleanup (B.44)", () => {
    let map: FakeMap;
    let registry: FakeRegistry;
    let ensureSentinel: Mock<() => void>;

    /** A map whose style already holds the sub-layers of a previous cycle. */
    function mapWithExisting(existingIds: string[]): FakeMap {
        const layers = new Set(existingIds);
        return {
            addSource: vi.fn(),
            // A source left over is what makes the cleanup path run at all.
            getSource: vi.fn(() => ({ type: "vector" })),
            getLayer: vi.fn((id: string) => (layers.has(id) ? { id } : undefined)),
            addLayer: vi.fn((spec: FakeLayerSpec) => layers.add(spec.id)),
            removeLayer: vi.fn((id: string) => layers.delete(id)),
            removeSource: vi.fn(),
            setPaintProperty: vi.fn(),
        };
    }

    beforeEach(() => {
        registry = { register: vi.fn(), getInsertBeforeId: vi.fn(() => SENTINEL_POI) };
        ensureSentinel = vi.fn();
    });

    const lineSpec = (): VectorTileLayerSpec => ({
        tileUrl: "https://x/{z}/{x}/{y}.pbf",
        sourceLayer: "roads",
        geometryType: "line",
        zIndex: 0,
        source: {},
        style: { casing: { enabled: true, color: "#000", weight: 6 } } as VectorTileStyleInput,
    });

    it("removes the casing sub-layer the builder actually created", () => {
        map = mapWithExisting(["gl-rp-casing", "gl-rp-line"]);

        buildVectorTileLayer(map as never, registry as never, ensureSentinel, "rp", lineSpec());

        const removed = map.removeLayer.mock.calls.map(([id]) => id);
        expect(removed).toContain("gl-rp-casing");
    });

    it("never purges an id the builder cannot produce", () => {
        // `gl-<id>-line-casing` and `gl-<id>-symbol` were both in the hand-written list;
        // neither is a shape `toSubLayerId` can emit for a vector-tile sub-layer.
        map = mapWithExisting(["gl-rp-line-casing", "gl-rp-symbol"]);

        buildVectorTileLayer(map as never, registry as never, ensureSentinel, "rp", lineSpec());

        const removed = map.removeLayer.mock.calls.map(([id]) => id);
        expect(removed).not.toContain("gl-rp-line-casing");
        expect(removed).not.toContain("gl-rp-symbol");
    });

    it("leaves no sub-layer of the previous cycle behind before dropping the source", () => {
        const previous = ["gl-rp-casing", "gl-rp-line", "gl-rp-fill", "gl-rp-circle"];
        map = mapWithExisting(previous);

        buildVectorTileLayer(map as never, registry as never, ensureSentinel, "rp", lineSpec());

        const removed = map.removeLayer.mock.calls.map(([id]) => id);
        for (const id of previous) expect(removed).toContain(id);
    });

    // The guard that makes the drift structural rather than a matter of vigilance:
    // whatever the builders create for ANY geometry type, the next rebuild must remove.
    // Derived by running the builders, not by reading their source — so a new sub-layer
    // type added without extending the cleanup fails here without a test to write.
    it.each(["point", "line", "polygon", "fill-extrusion"])(
        "removes on rebuild every sub-layer it created for geometryType=%s",
        (geometryType: string) => {
            const style = {
                casing: { enabled: true, color: "#000", weight: 6 },
                // `fillExtrusionHeight`/`Color` are mandatory for the fill-extrusion
                // geometry (maplibre-extrusion-validator.ts) and are read off the
                // FLATTENED style, i.e. from `defaultStyle` — not from a sibling key.
                defaultStyle: {
                    fillColor: "#f00",
                    radius: 5,
                    weight: 2,
                    fillExtrusionHeight: 12,
                    fillExtrusionColor: "#abc",
                },
            };
            const build = (m: FakeMap) =>
                buildVectorTileLayer(m as never, registry as never, ensureSentinel, "rp", {
                    tileUrl: "https://x/{z}/{x}/{y}.pbf",
                    sourceLayer: "s",
                    geometryType,
                    zIndex: 0,
                    source: {},
                    style,
                });

            // Cycle 1 — no stale source, so nothing is purged; collect what gets created.
            const first = makeMap();
            const created = build(first);
            expect(created.length).toBeGreaterThan(0);

            // Cycle 2 — the style already holds cycle 1's sub-layers and its source.
            const second = mapWithExisting(created);
            build(second);

            const removed = second.removeLayer.mock.calls.map(([id]) => id);
            for (const id of created) expect(removed).toContain(id);
        }
    );
});

// A layer declares its geometry in the vocabulary of the layer schema, and the builder
// used to keep its own three lists of names: `polyline` and `multiline`, both admitted by
// the schema, were in none of them. Such a layer built no sub-layer at all — nothing drawn,
// nothing thrown, nothing logged. The corpus is therefore READ from the schema, not written
// here: a value admitted tomorrow that the builder cannot place fails without a test to add.
describe("adapters/maplibre-vector-tiles — every geometry the layer schema admits is drawn", () => {
    const ENUMS = {
        geometry: layerSchema.properties.geometry.enum,
        geometryType: layerSchema.properties.geometryType.enum,
    };
    const ADMITTED = [...new Set([...ENUMS.geometry, ...ENUMS.geometryType])];

    const build = (geometryType: string) =>
        buildVectorTileLayer(
            makeMap() as never,
            { register: vi.fn(), getInsertBeforeId: vi.fn(() => SENTINEL_POI) } as never,
            vi.fn(),
            "rp",
            {
                tileUrl: "https://x/{z}/{x}/{y}.pbf",
                sourceLayer: "s",
                geometryType,
                zIndex: 0,
                source: {},
                // The extrusion validator throws without these two; the other kinds ignore them.
                style: { defaultStyle: { fillExtrusionHeight: 12, fillExtrusionColor: "#abc" } },
            }
        );

    afterEach(() => {
        vi.restoreAllMocks();
    });

    // `it.each([])` registers no test and reports green: the walk must prove it has a corpus.
    it("reads both enumerations of the schema, and neither is empty", () => {
        expect(ENUMS.geometry.length).toBeGreaterThan(0);
        expect(ENUMS.geometryType.length).toBeGreaterThan(0);
        expect(ADMITTED).toEqual(expect.arrayContaining(["point", "polygon", "polyline"]));
    });

    it.each(ADMITTED)("`%s` builds at least one sub-layer", (geometryType) => {
        expect(build(geometryType).length).toBeGreaterThan(0);
    });

    it.each([
        ["line", ["gl-rp-line"]],
        ["polyline", ["gl-rp-line"]],
        ["multiline", ["gl-rp-line"]],
        ["linestring", ["gl-rp-line"]],
        ["multilinestring", ["gl-rp-line"]],
        ["point", ["gl-rp-circle"]],
        ["multipoint", ["gl-rp-circle"]],
        ["polygon", ["gl-rp-fill", "gl-rp-line"]],
        ["multipolygon", ["gl-rp-fill", "gl-rp-line"]],
        ["fill-extrusion", ["gl-rp-fill-extrusion"]],
        ["mixed", ["gl-rp-fill", "gl-rp-line", "gl-rp-circle"]],
    ])("`%s` builds exactly the sub-layers of its family", (geometryType, expected) => {
        expect(build(geometryType)).toEqual(expected);
    });

    it("reads a GeoJSON name as the family it belongs to, whatever its case", () => {
        expect(build("LineString")).toEqual(["gl-rp-line"]);
        expect(build("MultiPolygon")).toEqual(["gl-rp-fill", "gl-rp-line"]);
        expect(build("POINT")).toEqual(["gl-rp-circle"]);
    });

    it("says so when a geometry names no family, instead of drawing nothing in silence", () => {
        const warn = vi.spyOn(Log, "warn").mockImplementation(() => {});
        expect(build("hexagon")).toEqual([]);
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('"rp"'));
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('"hexagon"'));
    });

    it("stays quiet for a geometry it knows how to draw", () => {
        const warn = vi.spyOn(Log, "warn").mockImplementation(() => {});
        for (const geometryType of ADMITTED) build(geometryType);
        expect(warn).not.toHaveBeenCalled();
    });
});

describe("adapters/maplibre-vector-tiles — a vector-tile layer takes its rank among the others", () => {
    /** A map that keeps the ORDER of its layers, the only thing a rank is about. */
    function makeOrderedMap() {
        const order: string[] = [SENTINEL_POI];
        return {
            order,
            addSource: vi.fn(),
            getSource: vi.fn(() => undefined),
            getLayer: vi.fn((id: string) => (order.includes(id) ? { id } : undefined)),
            addLayer: vi.fn((spec: FakeLayerSpec, beforeId?: string) => {
                const at = beforeId === undefined ? -1 : order.indexOf(beforeId);
                if (at === -1) order.push(spec.id);
                else order.splice(at, 0, spec.id);
            }),
            removeLayer: vi.fn(),
            removeSource: vi.fn(),
        };
    }

    /** What the GeoJSON builder does with a rank: anchor from the registry, then register. */
    function addGeoJSON(
        map: ReturnType<typeof makeOrderedMap>,
        registry: MaplibreLayerRegistry,
        id: string,
        zIndex: number
    ) {
        const before = registry.getInsertBeforeId(zIndex);
        map.addLayer({ id: `gl-${id}-fill` }, map.getLayer(before) ? before : undefined);
        registry.register(id, ["fill"], zIndex);
    }

    const tiles = (zIndex: number): VectorTileLayerSpec => ({
        tileUrl: "https://x/{z}/{x}/{y}.pbf",
        sourceLayer: "x",
        geometryType: "polygon",
        zIndex,
        source: {},
        style: {},
    });

    it("lands between the GeoJSON layers its rank separates, and leaves later ones in order", () => {
        const map = makeOrderedMap();
        const registry = new MaplibreLayerRegistry();

        addGeoJSON(map, registry, "a10", 10);
        addGeoJSON(map, registry, "b50", 50);
        buildVectorTileLayer(map as never, registry, vi.fn(), "vt30", tiles(30));
        addGeoJSON(map, registry, "c20", 20);
        addGeoJSON(map, registry, "d40", 40);

        // Measured in a browser before the fix: a10, d40, b50, c20, vt30 — the tile layer sat
        // under the sentinel whatever its rank, and the rank-20 layer, anchored on it, ended
        // above the rank-50 one.
        expect(map.order).toEqual([
            "gl-a10-fill",
            "gl-c20-fill",
            "gl-vt30-fill",
            "gl-vt30-line",
            "gl-d40-fill",
            "gl-b50-fill",
            SENTINEL_POI,
        ]);
    });

    it("sits under the sentinel when nothing ranks above it", () => {
        const map = makeOrderedMap();
        const registry = new MaplibreLayerRegistry();

        addGeoJSON(map, registry, "a10", 10);
        buildVectorTileLayer(map as never, registry, vi.fn(), "vt30", tiles(30));

        expect(map.order).toEqual(["gl-a10-fill", "gl-vt30-fill", "gl-vt30-line", SENTINEL_POI]);
    });
});
