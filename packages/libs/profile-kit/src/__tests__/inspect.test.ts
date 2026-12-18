// @vitest-environment node
/*!
 * @geoleaf/profile-kit — the summary of a data file
 * © 2026 Mattieu Pottier — MIT License
 *
 * A collection is read once and summarised: its count, extent, geometry types and attributes.
 * The summary is stored with the data file and read back as untrusted input.
 */
import { describe, expect, it } from "vitest";

import { type JsonObject, readSummary, summarize } from "../index.js";

const point = (x: number, y: number, properties: JsonObject | null = {}): JsonObject => ({
    type: "Feature",
    geometry: { type: "Point", coordinates: [x, y] },
    properties,
});

describe("summarize", () => {
    it("counts the features, their extent and their geometry types", () => {
        const summary = summarize({
            type: "FeatureCollection",
            features: [
                point(2, 48),
                point(-1, 50),
                {
                    type: "Feature",
                    geometry: {
                        type: "GeometryCollection",
                        geometries: [
                            {
                                type: "LineString",
                                coordinates: [
                                    [3, 44],
                                    [4, 45],
                                ],
                            },
                            "not a geometry",
                        ],
                    },
                    properties: null,
                },
                { type: "Feature", geometry: null, properties: {} },
                { type: "Feature", geometry: { type: "Point", coordinates: [Infinity, 1] } },
                "not a feature",
            ],
        });
        expect(summary["count"]).toBe(6);
        expect(summary["bbox"]).toEqual([-1, 44, 4, 50]);
        expect(summary["geometryTypes"]).toEqual({ Point: 3, GeometryCollection: 1, null: 1 });
    });

    it("has no extent when no feature has coordinates", () => {
        const summary = summarize({ type: "FeatureCollection", features: [] });
        expect(summary["bbox"]).toBeNull();
        expect(summarize({ type: "FeatureCollection" })["count"]).toBe(0);
    });

    it("types each attribute and keeps its first distinct values", () => {
        const summary = summarize({
            type: "FeatureCollection",
            features: [
                point(0, 0, {
                    kind: "a",
                    n: 1,
                    flag: true,
                    nested: { x: 1 },
                    mixed: 1,
                    gone: null,
                }),
                point(0, 0, { kind: "b", n: 1, mixed: "x" }),
                point(0, 0, { kind: "a" }),
            ],
        });
        const fields = Object.fromEntries(
            (summary["fields"] as JsonObject[]).map((f) => [f["name"], f])
        );
        expect(fields["kind"]).toMatchObject({
            type: "string",
            present: 3,
            values: ["a", "b"],
            distinct: 2,
            distinctCapped: false,
        });
        expect(fields["n"]).toMatchObject({ type: "number", values: [1], distinct: 1 });
        expect(fields["flag"]).toMatchObject({ type: "boolean" });
        expect(fields["nested"]).toMatchObject({ type: "object", values: [], distinct: 0 });
        expect(fields["mixed"]).toMatchObject({ type: "mixed", values: [1, "x"] });
        expect(fields["gone"]).toMatchObject({ type: "null", present: 0 });
    });

    it("caps the values kept, the values counted and the attributes listed", () => {
        const many = Array.from({ length: 1200 }, (_, i) => point(0, 0, { id: i }));
        const wide = point(
            0,
            0,
            Object.fromEntries(Array.from({ length: 205 }, (_, i) => [`f${i}`, i]))
        );
        const summary = summarize({ type: "FeatureCollection", features: [...many, wide] });
        const id = (summary["fields"] as JsonObject[]).find((f) => f["name"] === "id");
        expect(id?.["values"]).toHaveLength(50);
        expect(id?.["distinct"]).toBe(1000);
        expect(id?.["distinctCapped"]).toBe(true);
        expect(summary["fields"]).toHaveLength(200);
        expect(summary["fieldsOmitted"]).toBe(6);
    });
});

describe("readSummary — a stored summary is untrusted", () => {
    it("reads back what summarize wrote", () => {
        const stored = summarize({
            type: "FeatureCollection",
            features: [point(1, 2, { k: "v" })],
        });
        expect(readSummary(stored)).toEqual(stored);
    });

    it("is none without a count or a field list", () => {
        expect(readSummary(undefined)).toBeNull();
        expect(readSummary({ count: "3", fields: [] })).toBeNull();
        expect(readSummary({ count: 3 })).toBeNull();
    });

    it("drops what has an unexpected shape", () => {
        const summary = readSummary({
            count: 1,
            bbox: [0, 0, "x", 1],
            geometryTypes: { Point: 1, Polygon: "2" },
            fields: [
                { name: "ok", type: "string", present: 1, values: ["a"], distinct: 1 },
                { name: "bad", type: "string", present: 1, values: [{}], distinct: 1 },
                { name: 3 },
                "x",
            ],
        });
        expect(summary).toEqual({
            count: 1,
            bbox: null,
            geometryTypes: { Point: 1 },
            fields: [{ name: "ok", type: "string", present: 1, values: ["a"], distinct: 1 }],
            fieldsOmitted: 0,
        });
        expect(readSummary({ count: 0, fields: [], geometryTypes: [] })?.geometryTypes).toEqual({});
    });
});
