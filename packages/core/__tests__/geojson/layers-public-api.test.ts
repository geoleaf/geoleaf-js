/**
 * Unit tests — kernel/geojson/layers-public-api.ts (the `GeoLeaf.Layers` seam, D1).
 *
 * Exercises the promotion of the per-layer GeoJSON store: reads, base-dataset
 * writes, unit mutations, dedup-merge, the reactive-paint passthrough and the
 * non-mutating visible-subset. The store (`GeoJSONShared.state`) is seeded
 * directly and the adapter is a spy — no MapLibre map is involved.
 */
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import type { LayerDataApi } from "../../src/contracts/layer-data.contract.js";

const { buildLayersPublicApi } = await import("../../src/kernel/geojson/layers-public-api.ts");
const { GeoJSONShared } = await import("../../src/kernel/geojson/shared.ts");
const { setDeclaredLayerReader } = await import("../../src/kernel/geojson/declared-layer-seam.ts");

type PointFeature = {
    type: "Feature";
    id: string;
    geometry: { type: "Point"; coordinates: [number, number] };
    properties: Record<string, unknown>;
};

/** Reads a value the case expects present; throws, as the untyped read did, when it is not. */
function must<T>(value: T | null | undefined): T {
    if (value === null || value === undefined) throw new TypeError("expected a value");
    return value;
}

/** A feature's properties, read as the untyped `f.properties` did. */
function propsOf<P extends object>(f: { properties?: P | null } | null | undefined): P {
    return must(must(f).properties);
}

/** Builds a point feature carrying its id on both `id` and `properties.id`. */
function pt(id: string, extra: Record<string, unknown> = {}): PointFeature {
    return {
        type: "Feature",
        id,
        geometry: { type: "Point", coordinates: [0, 0] },
        properties: { id, ...extra },
    };
}

let api: LayerDataApi;
let adapter: {
    updateLayerData: Mock;
    setFeatureState: Mock;
    setLayerFilter: Mock<(layerId: string, filter: unknown) => void>;
};

beforeEach(() => {
    GeoJSONShared.reset();
    adapter = {
        updateLayerData: vi.fn(),
        setFeatureState: vi.fn(),
        setLayerFilter: vi.fn<(layerId: string, filter: unknown) => void>(),
    };
    GeoJSONShared.state.adapter = adapter as never;
    GeoJSONShared.state.layers.set("L1", {
        id: "L1",
        config: {},
        geometryType: "point",
        features: [pt("a"), pt("b"), pt("c")],
    });
    GeoJSONShared.state.layers.set("L2", {
        id: "L2",
        config: {},
        geometryType: "point",
        features: [pt("x")],
    });
    api = buildLayersPublicApi();
});

afterEach(() => {
    GeoJSONShared.reset();
    vi.restoreAllMocks();
});

describe("reads (GeoJSONCore promotion)", () => {
    it("getFeatures returns a layer's features; [] for unknown", () => {
        expect(api.getFeatures("L1").map((f) => propsOf(f).id)).toEqual(["a", "b", "c"]);
        expect(api.getFeatures("nope")).toEqual([]);
    });

    it("getFeatureById matches by id; null when absent", () => {
        expect(api.getFeatureById("L1", "b")?.properties?.id).toBe("b");
        expect(api.getFeatureById("L1", "zzz")).toBeNull();
    });

    it("getFeatureCount reflects the stored length", () => {
        expect(api.getFeatureCount("L1")).toBe(3);
        expect(api.getFeatureCount("nope")).toBe(0);
    });

    it("listLayerIds enumerates every layer", () => {
        expect(api.listLayerIds().sort()).toEqual(["L1", "L2"]);
    });

    it("hasLayer tests existence", () => {
        expect(api.hasLayer("L1")).toBe(true);
        expect(api.hasLayer("nope")).toBe(false);
    });
});

describe("base dataset writes", () => {
    it("setData replaces the base and re-renders via the adapter", () => {
        api.setData("L1", [pt("z")]);
        expect(api.getFeatures("L1").map((f) => propsOf(f).id)).toEqual(["z"]);
        expect(adapter.updateLayerData).toHaveBeenCalledWith(
            "L1",
            expect.objectContaining({ type: "FeatureCollection" })
        );
    });

    it("clear empties the layer", () => {
        api.clear("L1");
        expect(api.getFeatureCount("L1")).toBe(0);
    });

    it("addFeature appends one feature", () => {
        api.addFeature("L1", pt("d"));
        expect(api.getFeatures("L1").map((f) => propsOf(f).id)).toEqual(["a", "b", "c", "d"]);
    });

    it("removeFeature removes by id (true) / no-op when absent (false)", () => {
        expect(api.removeFeature("L1", "b")).toBe(true);
        expect(api.getFeatures("L1").map((f) => propsOf(f).id)).toEqual(["a", "c"]);
        expect(api.removeFeature("L1", "zzz")).toBe(false);
    });
});

describe("unit mutations", () => {
    it("updateFeatureId re-keys both feature.id and properties.id", () => {
        api.updateFeatureId("L1", "a", "a-server");
        const f = api.getFeatureById("L1", "a-server");
        expect(f).not.toBeNull();
        expect(must(f).id).toBe("a-server");
        expect(propsOf(f).id).toBe("a-server");
        expect(api.getFeatureById("L1", "a")).toBeNull();
    });

    it("patchFeature bakes into properties SILENTLY (no source rebuild) by default", () => {
        api.patchFeature("L1", "a", { _syncStatus: "pending" });
        expect(propsOf(api.getFeatureById("L1", "a"))._syncStatus).toBe("pending");
        expect(adapter.updateLayerData).not.toHaveBeenCalled();
    });

    it("patchFeature re-renders when opts.rerender is set", () => {
        api.patchFeature("L1", "a", { _syncStatus: "pending" }, { rerender: true });
        expect(adapter.updateLayerData).toHaveBeenCalledWith(
            "L1",
            expect.objectContaining({ type: "FeatureCollection" })
        );
    });
});

describe("mergeFeatures (offline replay, dedup by id)", () => {
    it("upserts by id — existing entries replaced in place, new ones appended", () => {
        api.mergeFeatures("L1", [pt("b", { v: 2 }), pt("d")]);
        expect(api.getFeatures("L1").map((f) => propsOf(f).id)).toEqual(["a", "b", "c", "d"]);
        // "b" was replaced (not duplicated): the merged copy carries v:2.
        expect(propsOf(api.getFeatureById("L1", "b")).v).toBe(2);
    });
});

describe("setVisibleSubset (base NEVER mutated)", () => {
    it("applies a GPU id-filter for the matching subset without touching the base", () => {
        api.setVisibleSubset("L1", (f) => propsOf(f).id !== "b");

        // Semantic check: the base dataset still holds ALL three features.
        expect(
            must(must(GeoJSONShared.state.layers.get("L1")).features).map((f) => propsOf(f).id)
        ).toEqual(["a", "b", "c"]);
        // The visible subset {a,c} is applied on the GPU (match-by-id), not re-fed.
        expect(adapter.setLayerFilter).toHaveBeenCalledTimes(1);
        const [lid, filter] = must(adapter.setLayerFilter.mock.calls[0]);
        expect(lid).toBe("L1");
        expect(filter).toEqual(["match", ["to-string", ["get", "id"]], ["a", "c"], true, false]);
        expect(adapter.updateLayerData).not.toHaveBeenCalled();
    });

    it("clearVisibleSubset clears the filter and leaves the base intact", () => {
        api.setVisibleSubset("L1", (f) => propsOf(f).id === "a");
        adapter.setLayerFilter.mockClear();

        api.clearVisibleSubset("L1");
        // All features visible again → filter cleared (null).
        expect(adapter.setLayerFilter).toHaveBeenCalledWith("L1", null);
        expect(api.getFeatureCount("L1")).toBe(3);
    });
});

describe("getVisibleSubset — what the last pass of the filter kept", () => {
    it("is null while nothing is filtered", () => {
        expect(api.getVisibleSubset("L1")).toBeNull();
        expect(api.getVisibleSubset("unknown")).toBeNull();
    });

    it("holds the features kept, and only them", () => {
        api.setVisibleSubset("L1", (f) => propsOf(f).id !== "b");
        expect(must(api.getVisibleSubset("L1")).map((f) => propsOf(f).id)).toEqual(["a", "c"]);
    });

    it("is an empty list — not null — when the filter keeps nothing", () => {
        api.setVisibleSubset("L1", () => false);
        expect(api.getVisibleSubset("L1")).toEqual([]);
    });

    it("is null again once the filter is lifted, or keeps everything", () => {
        api.setVisibleSubset("L1", (f) => propsOf(f).id === "a");
        api.clearVisibleSubset("L1");
        expect(api.getVisibleSubset("L1")).toBeNull();
        api.setVisibleSubset("L1", () => true);
        expect(api.getVisibleSubset("L1")).toBeNull();
    });

    it("🛑 is dropped when the layer's data is written: it described the data before", () => {
        api.setVisibleSubset("L1", (f) => propsOf(f).id === "a");
        api.setData("L1", [pt("z")]);
        expect(api.getVisibleSubset("L1")).toBeNull();
    });

    it("🛑 is dropped by a write of one feature too (the diff path)", () => {
        api.setVisibleSubset("L1", (f) => propsOf(f).id === "a");
        api.removeFeature("L1", "c");
        expect(api.getVisibleSubset("L1")).toBeNull();
    });

    it("hands out a copy: the caller cannot change what the kernel holds", () => {
        api.setVisibleSubset("L1", (f) => propsOf(f).id !== "b");
        must(api.getVisibleSubset("L1")).length = 0;
        expect(must(api.getVisibleSubset("L1"))).toHaveLength(2);
    });
});

describe("readDeclared — a layer read whether the map holds it or not", () => {
    it("answers with the current features of a layer the map holds, without the reader", async () => {
        const reader = vi.fn(async () => []);
        setDeclaredLayerReader(reader);
        const features = await api.readDeclared("L1");
        expect(features.map((f) => propsOf<{ id?: string }>(f).id)).toEqual(
            api.getFeatures("L1").map((f) => propsOf<{ id?: string }>(f).id)
        );
        expect(reader).not.toHaveBeenCalled();
        setDeclaredLayerReader(null);
    });

    it("hands a layer the map does not hold to the registered reader, with the caller's bounds", async () => {
        const signal = new AbortController().signal;
        const reader = vi.fn(async () => [pt("z")]);
        setDeclaredLayerReader(reader);
        await expect(api.readDeclared("not-loaded", { signal })).resolves.toHaveLength(1);
        expect(reader).toHaveBeenCalledWith("not-loaded", { signal });
        setDeclaredLayerReader(null);
    });

    it("🛑 refuses by name when no reader is wired", async () => {
        setDeclaredLayerReader(null);
        await expect(api.readDeclared("not-loaded")).rejects.toMatchObject({
            name: "LayerNotReadableError",
            reason: "unavailable",
        });
    });
});

describe("setFeatureState (adapter passthrough)", () => {
    it("forwards to adapter.setFeatureState with the same arguments", () => {
        api.setFeatureState("L1", "a", { syncStatus: "pending" });
        expect(adapter.setFeatureState).toHaveBeenCalledWith("L1", "a", { syncStatus: "pending" });
    });

    it("is a safe no-op when the adapter has no setFeatureState", () => {
        GeoJSONShared.state.adapter = { updateLayerData: vi.fn() } as never;
        expect(() => api.setFeatureState("L1", "a", { hover: true })).not.toThrow();
    });
});
