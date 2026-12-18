/**
 * @geoleaf-plugins/spatial-join — point-in-contour assignment
 *
 * The geometry first (holes, parts, edges, overlaps), then the grid against a plain scan of every
 * contour, then the guard that the function runs from its own TEXT — which is how the worker gets it.
 */
import { runInNewContext } from "node:vm";

import { describe, expect, it } from "vitest";

import { assignPoints, type AssignmentJob } from "../engine/assign-points.js";
import { packContours, packPoints, type FeatureLike } from "../engine/pack.js";

type Pos = [number, number];
const square = (x0: number, y0: number, x1: number, y1: number): Pos[] => [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
    [x0, y0],
];
const polygon = (...rings: Pos[][]): FeatureLike => ({
    geometry: { type: "Polygon", coordinates: rings },
});
const multi = (...polys: Pos[][][]): FeatureLike => ({
    geometry: { type: "MultiPolygon", coordinates: polys },
});
const point = (x: number, y: number): FeatureLike => ({
    geometry: { type: "Point", coordinates: [x, y] },
});

function owners(contours: FeatureLike[], points: Pos[], fn = assignPoints): number[] {
    const c = packContours(contours);
    const p = packPoints(points.map(([x, y]) => point(x, y)));
    const job: AssignmentJob = { ...c, xs: p.xs, ys: p.ys, from: 0, to: contours.length };
    return [...fn(job, new Int32Array(points.length).fill(-1))];
}

describe("assignPoints — geometry", () => {
    it("excludes a point in a hole, keeps one in the ring around it", () => {
        const withHole = polygon(square(0, 0, 10, 10), square(4, 4, 6, 6));
        expect(
            owners(
                [withHole],
                [
                    [5, 5],
                    [2, 2],
                    [11, 5],
                ]
            )
        ).toEqual([-1, 0, -1]);
    });

    it("finds a point in any part of a multipolygon", () => {
        const twoParts = multi([square(0, 0, 1, 1)], [square(10, 10, 11, 11)]);
        expect(
            owners(
                [twoParts],
                [
                    [10.5, 10.5],
                    [0.5, 0.5],
                    [5, 5],
                ]
            )
        ).toEqual([0, 0, -1]);
    });

    it("counts a point on an edge two contours share once, never twice and never zero", () => {
        const left = polygon(square(0, 0, 10, 10));
        const right = polygon(square(10, 0, 20, 10));
        const [onEdge, onCorner] = owners(
            [left, right],
            [
                [10, 5],
                [10, 0],
            ]
        );
        expect([0, 1]).toContain(onEdge);
        // A corner on the outer boundary may fall outside both; it is never counted twice.
        expect([-1, 0, 1]).toContain(onCorner);
    });

    it("leaves out a point inside the box but outside the polygon", () => {
        const triangle = polygon([
            [0, 0],
            [10, 0],
            [0, 10],
            [0, 0],
        ]);
        expect(
            owners(
                [triangle],
                [
                    [9, 9],
                    [1, 1],
                ]
            )
        ).toEqual([-1, 0]);
    });

    it("gives a point covered twice to the first contour, in the layer's order", () => {
        expect(
            owners([polygon(square(0, 0, 10, 10)), polygon(square(5, 5, 15, 15))], [[7, 7]])
        ).toEqual([0]);
    });

    it("keeps the indices of the layer: a contour that is not a polygon holds nothing", () => {
        const line: FeatureLike = {
            geometry: {
                type: "LineString",
                coordinates: [
                    [0, 0],
                    [9, 9],
                ],
            },
        };
        expect(owners([line, polygon(square(0, 0, 10, 10))], [[5, 5]])).toEqual([1]);
    });

    it("places every point as an independent ray test over every contour does", () => {
        let seed = 7;
        const rand = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 100;
        const rings: Pos[][] = [];
        for (let i = 0; i < 10; i++)
            for (let j = 0; j < 10; j++) {
                rings.push([
                    [i * 10, j * 10],
                    [i * 10 + 10, j * 10],
                    [i * 10 + 5, j * 10 + 10],
                    [i * 10, j * 10],
                ]);
            }
        const pts: Pos[] = Array.from({ length: 2000 }, () => [rand(), rand()]);
        // The reference shares nothing with the engine: no grid, no box, no packing.
        const inRing = ([x, y]: Pos, ring: Pos[]): boolean => {
            let inside = false;
            for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
                const [xi, yi] = ring[i] as Pos;
                const [xj, yj] = ring[j] as Pos;
                if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
                    inside = !inside;
            }
            return inside;
        };
        const expected = pts.map((p) => rings.findIndex((ring) => inRing(p, ring)));
        const got = owners(
            rings.map((ring) => polygon(ring)),
            pts
        );
        expect(got).toEqual(expected);
        expect(got.filter((o) => o >= 0).length).toBeGreaterThan(800);
    });
});

describe("assignPoints — self-contained, as the worker needs it", () => {
    it("runs from its own text, outside its module", () => {
        // The worker is built from this text: a reference to anything outside the function body
        // — a helper, a module constant, a coverage counter — throws here, in a fresh realm.
        const rebuilt = runInNewContext(`(${assignPoints.toString()})`) as typeof assignPoints;
        const withHole = polygon(square(0, 0, 10, 10), square(4, 4, 6, 6));
        expect(
            owners(
                [withHole],
                [
                    [5, 5],
                    [2, 2],
                ],
                rebuilt
            )
        ).toEqual([-1, 0]);
    });
});

describe("packPoints", () => {
    it("places a multipoint by its first position and counts what has none", () => {
        const packed = packPoints([
            {
                geometry: {
                    type: "MultiPoint",
                    coordinates: [
                        [1, 2],
                        [3, 4],
                    ],
                },
            },
            { geometry: null },
            { geometry: { type: "Point", coordinates: ["a", 2] } },
            point(5, 6),
        ]);
        expect([...packed.xs]).toEqual([1, 5]);
        expect([...packed.featureIndex]).toEqual([0, 3]);
        expect(packed.invalid).toBe(2);
    });
});

describe("a malformed contour", () => {
    it("skips a MultiPolygon member that is not an array, and packs the others", () => {
        const ring = [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 0],
        ];
        const bad: FeatureLike = {
            geometry: { type: "MultiPolygon", coordinates: [null, 5, [ring]] as never },
            properties: {},
        };
        const packed = packContours([bad]);
        expect(Array.from(packed.bbox)).toEqual([0, 0, 1, 1]);
    });
});
