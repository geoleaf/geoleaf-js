/**
 * The adapter's reading of the rendered view: one entity per id whatever the number of tiles
 * it crosses, clusters told apart, decoration sub-layers ignored, hidden layers skipped.
 */
import { describe, it, expect, vi } from "vitest";
import {
    atCurrentSize,
    queryRenderedEntities,
    getClusterExpansionZoom,
} from "../../../src/adapters/maplibre/maplibre-view-access.js";
import { MaplibreLayerRegistry } from "../../../src/adapters/maplibre/maplibre-layer-registry.js";

type Hit = Record<string, unknown>;

function setup(hits: Hit[], opts: { visible?: boolean } = {}) {
    const registry = new MaplibreLayerRegistry();
    registry.register("poi", ["circle", "clusters", "cluster-count"], 1, {
        customSubLayerIds: ["gl-poi-circle", "gl-poi-clusters", "gl-poi-cluster-count"],
    });
    if (opts.visible === false) registry.setVisible("poi", false);
    const queryRenderedFeatures = vi.fn(() => hits);
    const map = {
        getLayer: (id: string) => ({ id }),
        queryRenderedFeatures,
        getSource: vi.fn(),
    };
    return { registry, map, queryRenderedFeatures };
}

const point = (id: number | undefined, props: Record<string, unknown> = {}) => ({
    ...(id === undefined ? {} : { id }),
    properties: props,
    geometry: { type: "Point", coordinates: [2, 48] },
    layer: { id: "gl-poi-circle" },
});

describe("queryRenderedEntities", () => {
    it("lists an entity once although it comes back once per tile", () => {
        const { registry, map } = setup([
            point(1, { name: "A" }),
            point(1, { name: "A" }),
            point(2),
        ]);
        const out = queryRenderedEntities(map as never, registry);
        expect(out.map((e) => (e.kind === "feature" ? e.featureId : null))).toEqual([1, 2]);
    });

    it("reads the id from properties.id when the feature has none", () => {
        const { registry, map } = setup([point(undefined, { id: "x7" })]);
        const [e] = queryRenderedEntities(map as never, registry);
        expect(e).toMatchObject({ kind: "feature", layerId: "poi", featureId: "x7" });
    });

    it("turns a cluster bubble into a cluster entity", () => {
        const { registry, map } = setup([
            {
                properties: { cluster: true, cluster_id: 4, point_count: 9 },
                geometry: { type: "Point", coordinates: [1, 2] },
                layer: { id: "gl-poi-clusters" },
            },
        ]);
        const [e] = queryRenderedEntities(map as never, registry);
        expect(e).toEqual({
            kind: "cluster",
            layerId: "poi",
            clusterId: 4,
            count: 9,
            lngLat: { lng: 1, lat: 2 },
        });
    });

    it("never queries the decoration sub-layers", () => {
        const { registry, map, queryRenderedFeatures } = setup([]);
        queryRenderedEntities(map as never, registry);
        const layers = (queryRenderedFeatures.mock.calls[0] as unknown as [{ layers: string[] }])[0]
            .layers;
        expect(layers).toEqual(["gl-poi-circle", "gl-poi-clusters"]);
    });

    it("skips a hidden layer without querying", () => {
        const { registry, map, queryRenderedFeatures } = setup([point(1)], { visible: false });
        expect(queryRenderedEntities(map as never, registry)).toEqual([]);
        expect(queryRenderedFeatures).not.toHaveBeenCalled();
    });

    it("takes the first vertex of a line as its position", () => {
        const { registry, map } = setup([
            {
                id: 3,
                properties: {},
                geometry: {
                    type: "LineString",
                    coordinates: [
                        [5, 6],
                        [7, 8],
                    ],
                },
                layer: { id: "gl-poi-circle" },
            },
        ]);
        const [e] = queryRenderedEntities(map as never, registry);
        expect(e?.lngLat).toEqual({ lng: 5, lat: 6 });
    });
});

describe("getClusterExpansionZoom", () => {
    it("rejects on a layer whose source is not clustered", async () => {
        const { registry, map } = setup([]);
        map.getSource.mockReturnValue({});
        await expect(getClusterExpansionZoom(map as never, registry, "poi", 1)).rejects.toThrow(
            /not clustered/
        );
    });

    it("asks the clustered source", async () => {
        const { registry, map } = setup([]);
        map.getSource.mockReturnValue({
            getClusterExpansionZoom: (id: number) => Promise.resolve(id + 10),
        });
        await expect(getClusterExpansionZoom(map as never, registry, "poi", 2)).resolves.toBe(12);
    });
});

describe("atCurrentSize — a pane closes and the map moves in the same gesture", () => {
    const box = (clientWidth: number, clientHeight: number) => ({ clientWidth, clientHeight });
    const mapOf = (container: object, canvas: object) => ({
        getContainer: () => container,
        getCanvas: () => canvas,
        resize: vi.fn(),
    });

    it("has the engine read its new size before it moves", () => {
        const map = mapOf(box(1360, 680), box(1020, 680));
        expect(atCurrentSize(map as never)).toBe(map);
        expect(map.resize).toHaveBeenCalledTimes(1);
    });

    it("does nothing when the sizes agree, nor on a map that is not laid out", () => {
        for (const map of [mapOf(box(1360, 680), box(1360, 680)), mapOf(box(0, 0), box(0, 0))]) {
            atCurrentSize(map as never);
            expect(map.resize).not.toHaveBeenCalled();
        }
    });
});
