/**
 * The point a symbol drawn for a polygon stands on must fall INSIDE the polygon — the centre of
 * the bounding box does not, for a concave shape, and that is the case these tests are built on.
 */
import { describe, it, expect } from "vitest";
import { interiorPoint, type LngLat } from "../../src/utils/geo/interior-point.js";

type Ring = LngLat[];

/** Even-odd test: is `p` inside the ring? */
function inRing(p: LngLat, ring: Ring): boolean {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i] as LngLat;
        const [xj, yj] = ring[j] as LngLat;
        if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) {
            inside = !inside;
        }
    }
    return inside;
}

/** Inside the outer ring and outside every hole. */
function inPolygon(p: LngLat, rings: Ring[]): boolean {
    const [outer, ...holes] = rings;
    return inRing(p, outer as Ring) && !holes.some((h) => inRing(p, h));
}

// A U: the centre of its box, (2, 2), lies in the notch between the two arms.
const U: Ring[] = [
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
];

// A square whose hole covers its centre.
const HOLED: Ring[] = [
    [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
        [0, 0],
    ],
    [
        [3, 3],
        [7, 3],
        [7, 7],
        [3, 7],
        [3, 3],
    ],
];

describe("interiorPoint", () => {
    it("falls inside a concave polygon, where the centre of its box does not", () => {
        expect(inPolygon([2, 2], U)).toBe(false);
        const p = interiorPoint({ type: "Polygon", coordinates: U });
        expect(p).not.toBeNull();
        expect(inPolygon(p as LngLat, U)).toBe(true);
    });

    it("avoids a hole that covers the centre", () => {
        const p = interiorPoint({ type: "Polygon", coordinates: HOLED });
        expect(p).not.toBeNull();
        expect(inPolygon(p as LngLat, HOLED)).toBe(true);
    });

    it("stands in the largest part of a multipolygon", () => {
        const islet: Ring[] = [
            [
                [20, 20],
                [21, 20],
                [21, 21],
                [20, 21],
                [20, 20],
            ],
        ];
        const p = interiorPoint({ type: "MultiPolygon", coordinates: [islet, U] });
        expect(inPolygon(p as LngLat, U)).toBe(true);
    });

    it("keeps a point where it is", () => {
        expect(interiorPoint({ type: "Point", coordinates: [5.5, 45.25] })).toEqual([5.5, 45.25]);
    });

    it("has no point for a line, a collection or a malformed geometry", () => {
        const line = {
            type: "LineString",
            coordinates: [
                [0, 0],
                [1, 1],
            ],
        };
        expect(interiorPoint(line)).toBeNull();
        expect(interiorPoint({ type: "GeometryCollection", geometries: [] })).toBeNull();
        expect(
            interiorPoint({
                type: "Polygon",
                coordinates: [
                    [
                        [0, 0],
                        [1, 1],
                    ],
                ],
            })
        ).toBeNull();
        expect(
            interiorPoint({
                type: "Polygon",
                coordinates: [
                    [
                        [0, 0],
                        ["x", 1],
                        [1, 0],
                    ],
                ],
            })
        ).toBeNull();
        expect(interiorPoint({ type: "Point", coordinates: [Number.NaN, 1] })).toBeNull();
        expect(interiorPoint(null)).toBeNull();
    });

    it("returns the position itself for a degenerate polygon", () => {
        const p = interiorPoint({
            type: "Polygon",
            coordinates: [
                [
                    [1, 1],
                    [1, 1],
                    [1, 1],
                ],
            ],
        });
        expect(p).toEqual([1, 1]);
    });
});
