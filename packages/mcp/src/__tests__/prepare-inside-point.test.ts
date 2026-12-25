/**
 * The point `centroid` gives a surface lies in it, whatever its size, its shape and its holes: a
 * building of a few metres is a surface as much as a region is. The oracle counts crossings on its
 * own, in millimetres from the building's corner.
 */

import type { Position } from "geojson";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { centroid } from "../data/steps-geometry.js";

/** Metres per degree of latitude. */
const METRES = 111_320;

/** A plan in units of the side, and what it is. */
const PLANS: ReadonlyArray<readonly [string, readonly (readonly (readonly number[])[])[]]> = [
    [
        "a square",
        [
            [
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 1],
                [0, 0],
            ],
        ],
    ],
    [
        "an L, its centroid outside",
        [
            [
                [0, 0],
                [1, 0],
                [1, 0.15],
                [0.15, 0.15],
                [0.15, 1],
                [0, 1],
                [0, 0],
            ],
        ],
    ],
    [
        "a courtyard",
        [
            [
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 1],
                [0, 0],
            ],
            [
                [0.2, 0.2],
                [0.2, 0.8],
                [0.8, 0.8],
                [0.8, 0.2],
                [0.2, 0.2],
            ],
        ],
    ],
    [
        "two bands, a hole across the middle",
        [
            [
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 1],
                [0, 0],
            ],
            [
                [0, 0.4],
                [1, 0.4],
                [1, 0.6],
                [0, 0.6],
                [0, 0.4],
            ],
        ],
    ],
    // Its two halves cancel out: the signed area is nothing, and a centroid divided by it anywhere.
    [
        "a bow tie",
        [
            [
                [0, 0],
                [1, 1],
                [1, 0],
                [0, 1.001],
                [0, 0],
            ],
        ],
    ],
];

/** Five hundred corners spread over the world, away from the poles, always the same. */
const CORNERS: readonly (readonly [number, number])[] = Array.from({ length: 500 }, (_, i) => [
    ((i * 137.507_764) % 340) - 170,
    ((i * 61.803_398) % 130) - 65,
]);

/** The plan turned and put at a corner, in degrees. */
function placed(
    plan: (typeof PLANS)[number][1],
    [lon, lat]: readonly [number, number],
    side: number,
    angle: number
): Position[][] {
    const across = METRES * Math.cos((lat * Math.PI) / 180);
    return plan.map((ring) =>
        ring.map(([u = 0, v = 0]) => {
            const x = (u * Math.cos(angle) - v * Math.sin(angle)) * side;
            const y = (u * Math.sin(angle) + v * Math.cos(angle)) * side;
            return [lon + x / across, lat + y / METRES];
        })
    );
}

/** Whether a point lies in a surface, all of it brought near zero first. */
function isInside(rings: readonly Position[][], [px = 0, py = 0]: Position): boolean {
    let inside = false;
    for (const ring of rings) {
        for (let i = 0; i + 1 < ring.length; i++) {
            const [ax, ay] = [(ring[i]?.[0] ?? 0) - px, (ring[i]?.[1] ?? 0) - py];
            const [bx, by] = [(ring[i + 1]?.[0] ?? 0) - px, (ring[i + 1]?.[1] ?? 0) - py];
            if (ay > 0 !== by > 0 && ax - (ay * (bx - ax)) / (by - ay) > 0) inside = !inside;
        }
    }
    return inside;
}

const pointShape = z.object({ type: z.literal("Point"), coordinates: z.array(z.number()) });

/** The position of a geometry that has to be a point. */
const positionOf = (geometry: unknown): Position => pointShape.parse(geometry).coordinates;

const pointOf = (coordinates: Position[][]): Position => {
    const row = { cells: new Map(), geometry: { type: "Polygon" as const, coordinates } };
    return positionOf(centroid({ columns: [], rows: [row] }).table.rows[0]?.geometry);
};

describe.each([111, 11, 6, 2])("surfaces of %d m", (side) => {
    it.each(PLANS)("🔴 %s holds its point, at five hundred places", (_what, plan) => {
        const outside = CORNERS.map((corner, i) => placed(plan, corner, side, i)).filter(
            (rings) => !isInside(rings, pointOf(rings))
        );
        expect(outside).toHaveLength(0);
    });

    it("🔴 a square's point is its middle, to the last decimal kept", () => {
        for (const corner of CORNERS) {
            const [lon = 0, lat = 0] = pointOf(placed(PLANS[0]?.[1] ?? [], corner, side, 0));
            const across = METRES * Math.cos((corner[1] * Math.PI) / 180);
            const [dx, dy] = [(lon - corner[0]) * across, (lat - corner[1]) * METRES];
            expect(Math.hypot(dx - side / 2, dy - side / 2)).toBeLessThan(0.1);
        }
    });
});

it("🔴 the largest part of a multi-part surface is the one that has the largest area", () => {
    const [plan] = [PLANS[0]?.[1] ?? []];
    for (const corner of CORNERS) {
        const small = placed(plan, corner, 6, 0);
        const large = placed(plan, [corner[0] + 0.001, corner[1]], 8, 0);
        const geometry = { type: "MultiPolygon" as const, coordinates: [small, large, small] };
        const { table } = centroid({ columns: [], rows: [{ cells: new Map(), geometry }] });
        expect(isInside(large, positionOf(table.rows[0]?.geometry))).toBe(true);
    }
});

it("a surface without an inside still gives a point of it", () => {
    const flat = [
        [
            [2, 48],
            [2.1, 48],
            [2.2, 48],
            [2, 48],
        ],
    ];
    expect(pointOf(flat)).toEqual([2, 48]);
});
