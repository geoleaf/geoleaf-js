/**
 * @geoleaf/host-runtime — the line behind a clicked feature
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findLine } from "../line-lookup.js";

type Pos = [number, number];
const line = (coordinates: unknown, over: Record<string, unknown> = {}): unknown => ({
    geometry: { type: "LineString", coordinates },
    ...over,
});
const NORTH: Pos[] = [
    [6, 45.01],
    [6.02, 45.01],
];
const SOUTH: Pos[] = [
    [6, 45],
    [6.02, 45],
];

let features: unknown[] = [];

beforeEach(() => {
    features = [];
    Reflect.set(globalThis, "GeoLeaf", {
        Layers: {
            getFeatures: () => features,
            getFeatureById: (_l: string, id: unknown) =>
                features.find((f) => (f as { id?: unknown }).id === id) ?? null,
        },
    });
});
afterEach(() => void Reflect.deleteProperty(globalThis, "GeoLeaf"));

describe("findLine — a feature without an identifier", () => {
    it("finds the line nearest to the click, whatever its place in the layer", () => {
        features = [line(NORTH), line(SOUTH)];
        // On the middle of the southern line: far from every vertex of both.
        const at = { lng: 6.01, lat: 45.0005 };
        expect(findLine({ layerId: "l", featureId: null, lngLat: at })).toEqual({
            ok: true,
            feature: features[1],
            parts: [SOUTH],
        });
    });

    it("🛑 tells two lines sharing a path apart by what the button sent", () => {
        const long = { properties: { name: "Long loop", at: { lat: 1 } } };
        features = [line(SOUTH, long), line(SOUTH, { properties: { name: "Short loop" } })];
        const press = { layerId: "l", featureId: null, lngLat: { lng: 6.01, lat: 45 } };
        const nameOf = (properties?: Record<string, unknown>) => {
            const found = findLine(properties ? { ...press, properties } : press);
            return found.ok ? found.feature.properties?.["name"] : found.reason;
        };

        expect(nameOf({ name: "Short loop" })).toBe("Short loop");
        expect(nameOf({ name: "Long loop" })).toBe("Long loop");
        // An object reaches the card as text, the data holds it as an object: it settles nothing.
        expect(nameOf({ name: "Long loop", at: { lat: 1 } })).toBe("Long loop");
        expect(nameOf({ name: "Another" })).toBe("not-found");
        expect(nameOf()).toBe("Long loop");
    });

    it("leaves out the features that have one: the click would have carried it", () => {
        features = [line(SOUTH, { properties: { id: "a" } }), line(NORTH)];
        const at = { lng: 6.01, lat: 45 };
        expect(findLine({ layerId: "l", featureId: null, lngLat: at })).toEqual({
            ok: true,
            feature: features[1],
            parts: [NORTH],
        });
    });

    it("finds a line whose only identifier is at the root of the feature", () => {
        // The map promotes `properties.id` alone: a root `id` never reaches the click.
        features = [line(NORTH, { id: 1 }), line(SOUTH, { id: 2, properties: { name: "S" } })];
        const at = { lng: 6.01, lat: 45.0005 };
        expect(findLine({ layerId: "l", featureId: null, lngLat: at })).toEqual({
            ok: true,
            feature: features[1],
            parts: [SOUTH],
        });
    });

    it("🛑 does not guess in a layer mixing lines and points", () => {
        features = [line(SOUTH), { geometry: { type: "Point", coordinates: [6.01, 45] } }];
        const at = { lng: 6.01, lat: 45 };
        expect(findLine({ layerId: "l", featureId: null, lngLat: at })).toEqual({
            ok: false,
            reason: "not-found",
        });
    });

    it("answers « not a line » for a layer of points, « not found » for an empty one", () => {
        const at = { lng: 6, lat: 45 };
        const ask = () => findLine({ layerId: "l", featureId: null, lngLat: at });
        expect(ask()).toEqual({ ok: false, reason: "not-found" });
        features = [{ geometry: { type: "Point", coordinates: [6, 45] } }];
        expect(ask()).toEqual({ ok: false, reason: "not-a-line" });
    });

    it("answers « not found » without a layer or without a position", () => {
        features = [line(SOUTH)];
        expect(findLine({ featureId: 1 }).ok).toBe(false);
        expect(findLine({ layerId: "l" }).ok).toBe(false);
    });
});

describe("findLine — a feature with an identifier", () => {
    it("finds it by its identifier, and answers its altitudes and its properties", () => {
        const high = [
            [6, 45, 1200],
            [6.02, 45, "?"],
            [6.03, "x"],
        ];
        features = [line(NORTH, { id: 1 }), line(high, { id: 2, properties: { name: "Loop" } })];
        const found = findLine({ layerId: "l", featureId: 2 });
        expect(found).toEqual({
            ok: true,
            feature: features[1],
            parts: [
                [
                    [6, 45, 1200],
                    [6.02, 45],
                ],
            ],
        });
    });

    it("answers « not a line » for a point, « not found » for an unknown identifier", () => {
        features = [{ id: 1, geometry: { type: "Point", coordinates: [6, 45] } }];
        expect(findLine({ layerId: "l", featureId: 1 })).toEqual({
            ok: false,
            reason: "not-a-line",
        });
        expect(findLine({ layerId: "l", featureId: 9 })).toEqual({
            ok: false,
            reason: "not-found",
        });
    });

    it("keeps every usable part of a line in several parts", () => {
        const coordinates = [SOUTH, [[6, 45]], NORTH];
        features = [{ id: 1, geometry: { type: "MultiLineString", coordinates } }];
        const found = findLine({ layerId: "l", featureId: 1 });
        expect(found.ok && found.parts).toEqual([SOUTH, NORTH]);
    });
});

describe("findLine — a collection holding a line", () => {
    const trail = {
        geometry: {
            type: "GeometryCollection",
            geometries: [
                { type: "Point", coordinates: [6, 45] },
                { type: "MultiLineString", coordinates: [SOUTH] },
            ],
        },
    };

    it("is that line, and does not deprive the other lines of the layer of theirs", () => {
        features = [line(NORTH), trail];
        const ask = (lat: number) =>
            findLine({ layerId: "l", featureId: null, lngLat: { lng: 6.01, lat } });
        expect(ask(45.0095)).toMatchObject({ ok: true, parts: [NORTH] });
        expect(ask(45.0005)).toMatchObject({ ok: true, parts: [SOUTH] });
    });

    it("is no line when it holds none", () => {
        const geometries = [{ type: "Point", coordinates: [6, 45] }, null];
        features = [{ id: 1, geometry: { type: "GeometryCollection", geometries } }];
        expect(findLine({ layerId: "l", featureId: 1 })).toEqual({
            ok: false,
            reason: "not-a-line",
        });
    });
});
