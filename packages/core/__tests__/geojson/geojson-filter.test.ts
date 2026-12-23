/**
 * Tests for geojson/geojson-filter.ts
 * S5B.3 — dedicated test for the extracted filter helpers
 *         (_resolveGeometryFilteredIds, _applyFeatureVisibilityForLayer)
 *
 * Strategy: vi.hoisted() → vi.mock(shared.js) → static import.
 * GeoJSONShared.state.adapter is mutated per-test for adapter branch coverage.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockShared } = vi.hoisted(() => {
    const mockShared: {
        state: { adapter: Record<string, unknown> | null; layers: Map<string, unknown> };
    } = {
        state: {
            adapter: null,
            layers: new Map(),
        },
    };
    return { mockShared };
});

vi.mock("../../src/kernel/geojson/shared.js", () => ({
    GeoJSONShared: mockShared,
}));

import {
    _resolveGeometryFilteredIds,
    _applyFeatureVisibilityForLayer,
    getFeatures,
} from "../../src/kernel/geojson/geojson-filter.ts";

/** Reads the i-th recorded call of a mock; throws when there is none. */
function callAt<T extends unknown[]>(calls: T[], i: number): T {
    const call = calls[i];
    if (call === undefined) throw new Error(`no call #${i}`);
    return call;
}

describe("geojson/geojson-filter", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockShared.state = { adapter: null, layers: new Map() };
    });

    // ─── _resolveGeometryFilteredIds ──────────────────────────────────────────

    describe("_resolveGeometryFilteredIds", () => {
        it("uses all layer keys when layerIds option is absent", () => {
            const state = {
                layers: new Map([
                    ["l1", { geometryType: "point" }],
                    ["l2", { geometryType: "line" }],
                ]),
            };
            const result = _resolveGeometryFilteredIds(state as never, {});
            expect(result).toEqual(["l1", "l2"]);
        });

        it("uses layerIds array when provided", () => {
            const state = {
                layers: new Map([
                    ["a", {}],
                    ["b", {}],
                    ["c", {}],
                ]),
            };
            const result = _resolveGeometryFilteredIds(state as never, { layerIds: ["a", "c"] });
            expect(result).toEqual(["a", "c"]);
        });

        it("wraps string layerIds in an array", () => {
            const state = { layers: new Map([["myLayer", {}]]) };
            const result = _resolveGeometryFilteredIds(state as never, { layerIds: "myLayer" });
            expect(result).toEqual(["myLayer"]);
        });

        it("returns all layerIds unchanged when no geometryType option", () => {
            const state = { layers: new Map() };
            const result = _resolveGeometryFilteredIds(state as never, { layerIds: ["a", "b"] });
            expect(result).toEqual(["a", "b"]);
        });

        it("normalizes poi alias to point", () => {
            const state = {
                layers: new Map([
                    ["l1", { geometryType: "point" }],
                    ["l2", { geometryType: "line" }],
                ]),
            };
            expect(_resolveGeometryFilteredIds(state as never, { geometryType: "poi" })).toEqual([
                "l1",
            ]);
        });

        it("normalizes route alias to line", () => {
            const state = {
                layers: new Map([
                    ["l1", { geometryType: "line" }],
                    ["l2", { geometryType: "point" }],
                ]),
            };
            expect(_resolveGeometryFilteredIds(state as never, { geometryType: "route" })).toEqual([
                "l1",
            ]);
        });

        it("normalizes linestring alias to line", () => {
            const state = {
                layers: new Map([["l1", { geometryType: "linestring" }]]),
            };
            expect(
                _resolveGeometryFilteredIds(state as never, { geometryType: "linestring" })
            ).toEqual(["l1"]);
        });

        it("normalizes area alias to polygon", () => {
            const state = {
                layers: new Map([["l1", { geometryType: "polygon" }]]),
            };
            expect(_resolveGeometryFilteredIds(state as never, { geometryType: "area" })).toEqual([
                "l1",
            ]);
        });

        it("passes through non-aliased geometryType (point)", () => {
            const state = {
                layers: new Map([
                    ["l1", { geometryType: "point" }],
                    ["l2", { geometryType: "polygon" }],
                ]),
            };
            expect(_resolveGeometryFilteredIds(state as never, { geometryType: "point" })).toEqual([
                "l1",
            ]);
        });

        it("excludes layer with null data in map", () => {
            const layers = new Map();
            layers.set("l1", null);
            const state = { layers };
            const result = _resolveGeometryFilteredIds(state as never, { geometryType: "point" });
            expect(result).toEqual([]);
        });

        it("excludes layer whose geometryType doesn't match filter", () => {
            const state = {
                layers: new Map([["l1", { geometryType: "line" }]]),
            };
            expect(_resolveGeometryFilteredIds(state as never, { geometryType: "point" })).toEqual(
                []
            );
        });

        it("handles layer with empty geometryType string", () => {
            const state = {
                layers: new Map([["l1", { geometryType: "" }]]),
            };
            expect(_resolveGeometryFilteredIds(state as never, { geometryType: "point" })).toEqual(
                []
            );
        });

        it("folds every declared spelling of a family into its bucket", () => {
            // The profile schema accepts `polyline`, `multiline`, `multipoint`, `multipolygon` and
            // `fill-extrusion` besides the three canonical names, and a layer keeps what it declared.
            // A bucket that knew only the canonical names never selected such a layer.
            const state = {
                layers: new Map([
                    ["pl", { geometryType: "polyline" }],
                    ["ml", { geometryType: "multiline" }],
                    ["gl", { geometryType: "LineString" }],
                    ["mp", { geometryType: "multipoint" }],
                    ["mg", { geometryType: "multipolygon" }],
                    ["fx", { geometryType: "fill-extrusion" }],
                ]),
            };
            expect(_resolveGeometryFilteredIds(state as never, { geometryType: "line" })).toEqual([
                "pl",
                "ml",
                "gl",
            ]);
            expect(_resolveGeometryFilteredIds(state as never, { geometryType: "point" })).toEqual([
                "mp",
            ]);
            expect(
                _resolveGeometryFilteredIds(state as never, { geometryType: "polygon" })
            ).toEqual(["mg", "fx"]);
            expect(
                _resolveGeometryFilteredIds(state as never, { geometryType: "polyline" })
            ).toEqual(["pl", "ml", "gl"]);
        });

        it("keeps an undefined kind to an exact match — `mixed` is no family", () => {
            const state = {
                layers: new Map([
                    ["mx", { geometryType: "mixed" }],
                    ["ln", { geometryType: "line" }],
                ]),
            };
            expect(_resolveGeometryFilteredIds(state as never, { geometryType: "line" })).toEqual([
                "ln",
            ]);
            expect(_resolveGeometryFilteredIds(state as never, { geometryType: "mixed" })).toEqual([
                "mx",
            ]);
        });

        it("layer with aliased geometryType (linestring) matches route filter", () => {
            const state = {
                layers: new Map([["l1", { geometryType: "linestring" }]]),
            };
            expect(_resolveGeometryFilteredIds(state as never, { geometryType: "route" })).toEqual([
                "l1",
            ]);
        });
    });

    // ─── _applyFeatureVisibilityForLayer ──────────────────────────────────────

    describe("_applyFeatureVisibilityForLayer", () => {
        it("returns early when features array is empty", () => {
            const stats = { total: 0, visible: 0, filtered: 0 };
            _applyFeatureVisibilityForLayer(
                { features: [], geometryType: "point" } as never,
                () => true,
                "l1",
                stats as never
            );
            expect(stats.total).toBe(0);
        });

        it("returns early when features property is undefined", () => {
            const stats = { total: 0, visible: 0, filtered: 0 };
            _applyFeatureVisibilityForLayer(
                { geometryType: "point" } as never,
                () => true,
                "l1",
                stats as never
            );
            expect(stats.total).toBe(0);
        });

        it("filters a line layer like any other geometry", () => {
            mockShared.state.adapter = null;
            for (const geometryType of ["line", "linestring", "polyline"]) {
                const stats = { total: 0, visible: 0, filtered: 0 };
                _applyFeatureVisibilityForLayer(
                    { geometryType, features: [{ id: 1 }, { id: 2 }], config: {} } as never,
                    () => false,
                    "l1",
                    stats as never
                );
                expect(stats, geometryType).toMatchObject({ total: 2, visible: 0, filtered: 2 });
            }
        });

        it("ignores a leftover `search` block, whatever it says", () => {
            mockShared.state.adapter = null;
            for (const search of [{ enabled: false }, { enabled: true }]) {
                const stats = { total: 0, visible: 0, filtered: 0 };
                _applyFeatureVisibilityForLayer(
                    { geometryType: "point", features: [{ id: 1 }], config: { search } } as never,
                    () => false,
                    "l1",
                    stats as never
                );
                expect(stats.filtered, JSON.stringify(search)).toBe(1);
            }
        });

        it("filters features and accumulates stats correctly", () => {
            mockShared.state.adapter = null;
            const stats = { total: 0, visible: 0, filtered: 0 };
            _applyFeatureVisibilityForLayer(
                {
                    geometryType: "point",
                    features: [{ id: 1 }, { id: 2 }, { id: 3 }],
                    config: {},
                } as never,
                (f) => f.id !== 2,
                "l1",
                stats as never
            );
            expect(stats.total).toBe(3);
            expect(stats.visible).toBe(2);
            expect(stats.filtered).toBe(1);
        });

        it("calls adapter.updateLayerData with visible features", () => {
            const mockAdapter = { updateLayerData: vi.fn() };
            mockShared.state.adapter = mockAdapter;
            const features = [{ id: 1 }, { id: 2 }];
            const stats = { total: 0, visible: 0, filtered: 0 };
            _applyFeatureVisibilityForLayer(
                { geometryType: "point", features, config: {} } as never,
                () => true,
                "myLayer",
                stats as never
            );
            expect(mockAdapter.updateLayerData).toHaveBeenCalledWith("myLayer", {
                type: "FeatureCollection",
                features,
            });
        });

        it("calls adapter.updateLayerData with only passing features on partial match", () => {
            const mockAdapter = { updateLayerData: vi.fn() };
            mockShared.state.adapter = mockAdapter;
            const features = [{ id: 1 }, { id: 2 }, { id: 3 }];
            const stats = { total: 0, visible: 0, filtered: 0 };
            _applyFeatureVisibilityForLayer(
                { geometryType: "point", features, config: {} } as never,
                (f) => f.id !== 2,
                "l1",
                stats as never
            );
            expect(mockAdapter.updateLayerData).toHaveBeenCalledWith("l1", {
                type: "FeatureCollection",
                features: [{ id: 1 }, { id: 3 }],
            });
        });

        it("does not call updateLayerData when adapter is null", () => {
            mockShared.state.adapter = null;
            const stats = { total: 0, visible: 0, filtered: 0 };
            expect(() => {
                _applyFeatureVisibilityForLayer(
                    { geometryType: "point", features: [{ id: 1 }], config: {} } as never,
                    () => true,
                    "l1",
                    stats as never
                );
            }).not.toThrow();
        });

        it("does not call updateLayerData when adapter has no updateLayerData method", () => {
            mockShared.state.adapter = { someOtherMethod: vi.fn() };
            const stats = { total: 0, visible: 0, filtered: 0 };
            expect(() => {
                _applyFeatureVisibilityForLayer(
                    { geometryType: "point", features: [{ id: 1 }], config: {} } as never,
                    () => true,
                    "l1",
                    stats as never
                );
            }).not.toThrow();
        });

        it("does not throw when GeoJSONShared.state is null", () => {
            mockShared.state = null as never;
            const stats = { total: 0, visible: 0, filtered: 0 };
            expect(() => {
                _applyFeatureVisibilityForLayer(
                    { geometryType: "point", features: [{ id: 1 }], config: {} } as never,
                    () => true,
                    "l1",
                    stats as never
                );
            }).not.toThrow();
        });
    });

    // ─── GPU-native id filter (RM-P1) ─────────────────────────────────────────
    // Non-clustered layers whose features all carry a unique `properties.id`
    // apply the visible set via adapter.setLayerFilter (map.setFilter, no
    // re-tiling) instead of re-feeding the data via updateLayerData.

    describe("_applyFeatureVisibilityForLayer — GPU id filter", () => {
        const propIdFeatures = () => [
            { properties: { id: "a" } },
            { properties: { id: "b" } },
            { properties: { id: "c" } },
        ];

        it("routes a partial filter through setLayerFilter with a match-by-id expr", () => {
            const adapter = { setLayerFilter: vi.fn(), updateLayerData: vi.fn() };
            mockShared.state.adapter = adapter;
            const stats = { total: 0, visible: 0, filtered: 0 };
            _applyFeatureVisibilityForLayer(
                { geometryType: "point", features: propIdFeatures(), config: {} } as never,
                (f) => (f.properties as Record<string, unknown>).id !== "b",
                "l1",
                stats as never
            );
            expect(adapter.setLayerFilter).toHaveBeenCalledWith("l1", [
                "match",
                ["to-string", ["get", "id"]],
                ["a", "c"],
                true,
                false,
            ]);
            expect(adapter.updateLayerData).not.toHaveBeenCalled();
            expect(stats).toMatchObject({ total: 3, visible: 2, filtered: 1 });
        });

        it("clears the filter (null) when all features are visible", () => {
            const adapter = { setLayerFilter: vi.fn(), updateLayerData: vi.fn() };
            mockShared.state.adapter = adapter;
            const stats = { total: 0, visible: 0, filtered: 0 };
            _applyFeatureVisibilityForLayer(
                { geometryType: "point", features: propIdFeatures(), config: {} } as never,
                () => true,
                "l1",
                stats as never
            );
            expect(adapter.setLayerFilter).toHaveBeenCalledWith("l1", null);
            expect(adapter.updateLayerData).not.toHaveBeenCalled();
        });

        it("uses a match-nothing sentinel when no feature is visible", () => {
            const adapter = { setLayerFilter: vi.fn(), updateLayerData: vi.fn() };
            mockShared.state.adapter = adapter;
            const stats = { total: 0, visible: 0, filtered: 0 };
            _applyFeatureVisibilityForLayer(
                { geometryType: "point", features: propIdFeatures(), config: {} } as never,
                () => false,
                "l1",
                stats as never
            );
            const [, expr] = callAt(adapter.setLayerFilter.mock.calls, 0);
            expect(expr[0]).toBe("match");
            expect(expr[2]).toHaveLength(1); // single sentinel id, no real ids
            expect(expr[2]).not.toContain("a");
            expect(adapter.updateLayerData).not.toHaveBeenCalled();
        });

        it("falls back to updateLayerData for a clustered layer (config.cluster)", () => {
            const adapter = { setLayerFilter: vi.fn(), updateLayerData: vi.fn() };
            mockShared.state.adapter = adapter;
            const stats = { total: 0, visible: 0, filtered: 0 };
            _applyFeatureVisibilityForLayer(
                {
                    geometryType: "point",
                    features: propIdFeatures(),
                    config: { cluster: true },
                } as never,
                (f) => (f.properties as Record<string, unknown>).id !== "b",
                "l1",
                stats as never
            );
            expect(adapter.setLayerFilter).not.toHaveBeenCalled();
            expect(adapter.updateLayerData).toHaveBeenCalledTimes(1);
        });

        it("falls back for a layer with a clusterGroup handle", () => {
            const adapter = { setLayerFilter: vi.fn(), updateLayerData: vi.fn() };
            mockShared.state.adapter = adapter;
            const stats = { total: 0, visible: 0, filtered: 0 };
            _applyFeatureVisibilityForLayer(
                {
                    geometryType: "point",
                    features: propIdFeatures(),
                    config: {},
                    clusterGroup: {},
                } as never,
                (f) => (f.properties as Record<string, unknown>).id !== "b",
                "l1",
                stats as never
            );
            expect(adapter.setLayerFilter).not.toHaveBeenCalled();
            expect(adapter.updateLayerData).toHaveBeenCalledTimes(1);
        });

        it("falls back when a feature lacks properties.id", () => {
            const adapter = { setLayerFilter: vi.fn(), updateLayerData: vi.fn() };
            mockShared.state.adapter = adapter;
            const stats = { total: 0, visible: 0, filtered: 0 };
            _applyFeatureVisibilityForLayer(
                {
                    geometryType: "point",
                    features: [{ properties: { id: "a" } }, { properties: {} }],
                    config: {},
                } as never,
                () => true,
                "l1",
                stats as never
            );
            expect(adapter.setLayerFilter).not.toHaveBeenCalled();
            expect(adapter.updateLayerData).toHaveBeenCalledTimes(1);
        });

        it("falls back when properties.id values are not unique", () => {
            const adapter = { setLayerFilter: vi.fn(), updateLayerData: vi.fn() };
            mockShared.state.adapter = adapter;
            const stats = { total: 0, visible: 0, filtered: 0 };
            _applyFeatureVisibilityForLayer(
                {
                    geometryType: "point",
                    features: [{ properties: { id: "dup" } }, { properties: { id: "dup" } }],
                    config: {},
                } as never,
                () => true,
                "l1",
                stats as never
            );
            expect(adapter.setLayerFilter).not.toHaveBeenCalled();
            expect(adapter.updateLayerData).toHaveBeenCalledTimes(1);
        });
    });

    // ─── getFeatures (moved from feature-filter.ts, RM-P0) ────────────────────

    describe("getFeatures", () => {
        it("returns empty array when state has no layers", () => {
            const result = getFeatures();
            expect(result).toEqual([]);
        });

        it("returns empty array when GeoJSONShared.state is null", () => {
            mockShared.state = null as never;
            expect(getFeatures()).toEqual([]);
        });

        it("returns all features with _layerId tag", () => {
            const f1 = { type: "Feature", properties: {} };
            const f2 = { type: "Feature", properties: {} };
            mockShared.state.layers.set("lyr1", { features: [f1], geometryType: "point" });
            mockShared.state.layers.set("lyr2", { features: [f2], geometryType: "polygon" });
            const result = getFeatures();
            expect(result).toHaveLength(2);
            expect(result[0]?._layerId).toBe("lyr1");
            expect(result[1]?._layerId).toBe("lyr2");
        });

        it("filters by layerIds option", () => {
            const f1 = { type: "Feature", properties: {} };
            const f2 = { type: "Feature", properties: {} };
            mockShared.state.layers.set("lyr1", { features: [f1], geometryType: "point" });
            mockShared.state.layers.set("lyr2", { features: [f2], geometryType: "polygon" });
            const result = getFeatures({ layerIds: ["lyr1"] });
            expect(result).toHaveLength(1);
            expect(result[0]?._layerId).toBe("lyr1");
        });

        it("filters by geometryTypes option", () => {
            const f1 = { type: "Feature", properties: {} };
            const f2 = { type: "Feature", properties: {} };
            mockShared.state.layers.set("lyr1", { features: [f1], geometryType: "point" });
            mockShared.state.layers.set("lyr2", { features: [f2], geometryType: "polygon" });
            const result = getFeatures({ geometryTypes: ["point"] });
            expect(result).toHaveLength(1);
            expect(result[0]?._layerId).toBe("lyr1");
        });

        it("skips null / undefined features", () => {
            mockShared.state.layers.set("lyr1", {
                features: [null, undefined, { type: "Feature" }],
                geometryType: "point",
            });
            expect(getFeatures()).toHaveLength(1);
        });

        it("skips non-object features", () => {
            mockShared.state.layers.set("lyr1", {
                features: ["string", 42, { type: "Feature" }],
                geometryType: "point",
            });
            expect(getFeatures()).toHaveLength(1);
        });

        it("returns empty array when layer has no features property", () => {
            mockShared.state.layers.set("lyr1", { geometryType: "point" });
            expect(getFeatures()).toEqual([]);
        });

        it("combines both layerIds and geometryTypes filters", () => {
            const f1 = { type: "Feature" };
            const f2 = { type: "Feature" };
            mockShared.state.layers.set("lyr1", { features: [f1], geometryType: "point" });
            mockShared.state.layers.set("lyr2", { features: [f2], geometryType: "point" });
            const result = getFeatures({ layerIds: ["lyr1"], geometryTypes: ["point"] });
            expect(result).toHaveLength(1);
        });
    });
});
