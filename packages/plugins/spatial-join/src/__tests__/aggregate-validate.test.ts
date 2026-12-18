/**
 * @geoleaf-plugins/spatial-join — aggregates and the validation of the declared joins
 */
import { describe, expect, it } from "vitest";

import { aggregateByContour, withAggregates } from "../engine/aggregate.js";
import type { FeatureLike } from "../engine/pack.js";
import { validateJoins } from "../validate.js";
import type { JoinDeclaration } from "../config.js";

const withValue = (v: unknown): FeatureLike => ({ geometry: null, properties: { v } });

describe("aggregateByContour", () => {
    const points = [withValue(2), withValue("4"), withValue("n/a"), withValue(null), withValue(10)];
    // Points 0 to 3 in contour 0, point 4 outside; contour 1 holds nothing.
    const owner = Int32Array.from([0, 0, 0, 0, -1]);
    const index = Int32Array.from([0, 1, 2, 3, 4]);
    const specs = [
        { op: "count" as const, as: "n" },
        { op: "sum" as const, field: "v", as: "total" },
        { op: "mean" as const, field: "v", as: "avg" },
    ];

    it("counts every point, sums and averages only the values that read as numbers", () => {
        const [first, second] = aggregateByContour(owner, index, points, 2, specs);
        expect(first).toEqual({ n: 4, total: 6, avg: 3 });
        expect(second).toEqual({ n: 0, total: 0, avg: null });
    });

    it("reads numbers as the core reads them for a proportional scale", () => {
        const odd = [withValue(" 12.5 "), withValue(""), withValue(Infinity)];
        const [held] = aggregateByContour(
            Int32Array.from([0, 0, 0]),
            Int32Array.from([0, 1, 2]),
            odd,
            1,
            specs
        );
        // Three points counted; only " 12.5 " reads as a number.
        expect(held).toEqual({ n: 3, total: 12.5, avg: 12.5 });
    });
});

describe("withAggregates", () => {
    const contours: FeatureLike[] = [{ geometry: null, properties: { name: "a", n: 1 } }];

    it("writes copies, keeping the contours' own fields", () => {
        const next = withAggregates(contours, [{ n: 2 }]);
        expect(next?.[0]?.properties).toEqual({ name: "a", n: 2 });
        expect(contours[0]?.properties?.["n"]).toBe(1);
    });

    it("writes nothing when every value is already in place — what ends the echo of a write", () => {
        expect(withAggregates(contours, [{ n: 1 }])).toBeNull();
        expect(
            withAggregates([{ geometry: null, properties: { avg: null } }], [{ avg: null }])
        ).toBeNull();
    });
});

describe("validateJoins", () => {
    const join = (over: Partial<JoinDeclaration>): JoinDeclaration => ({
        id: "j",
        points: "p",
        contours: "c",
        aggregates: [{ op: "count", as: "n" }],
        ...over,
    });

    it("refuses an incomplete declaration, with the reason", () => {
        const { runnable, refused } = validateJoins([
            join({ id: "same", contours: "p" }),
            join({ id: "none", aggregates: [] }),
            join({ id: "op", aggregates: [{ op: "max" as never, as: "m" }] }),
            join({ id: "field", aggregates: [{ op: "sum", as: "s" }] }),
            join({
                id: "twice",
                aggregates: [
                    { op: "count", as: "n" },
                    { op: "count", as: "n" },
                ],
            }),
            join({ id: "" }),
            join({ id: "ok" }),
        ]);
        expect(runnable.map((j) => j.id)).toEqual(["ok"]);
        expect([...refused.keys()]).toEqual(["same", "none", "op", "field", "twice", "#5"]);
        expect(refused.get("field")).toContain("needs a `field`");
    });

    it("refuses a second join with the same id, and keeps the first", () => {
        const { runnable, refused } = validateJoins([join({}), join({ contours: "other" })]);
        expect(runnable).toHaveLength(1);
        expect(refused.get("j#1")).toContain("declared twice");
    });

    it("refuses a join whose points are written by another join — no chain, so no loop", () => {
        const { runnable, refused } = validateJoins([
            join({ id: "a", points: "p", contours: "c" }),
            join({ id: "b", points: "c", contours: "d" }),
        ]);
        expect(runnable.map((j) => j.id)).toEqual(["a"]);
        expect(refused.get("b")).toBe('its points are the contours of the join "a"');
    });

    it("refuses a field named as an object's prototype or one of its members", () => {
        for (const as of [
            "__proto__",
            "constructor",
            "prototype",
            "toString",
            "hasOwnProperty",
            "valueOf",
            "__defineGetter__",
        ]) {
            const { refused } = validateJoins([
                join({ id: "a", aggregates: [{ op: "count", as }] }),
            ]);
            expect(refused.get("a"), as).toBe(`"${as}" cannot name a field`);
        }
    });

    it("refuses a field name that is not an identifier, spaces around it included", () => {
        for (const as of [" __proto__", "__proto__ ", "a b", "1st", "a-b", "a.b", "é"]) {
            const { runnable, refused } = validateJoins([
                join({ id: "a", aggregates: [{ op: "count", as }] }),
            ]);
            expect(runnable, JSON.stringify(as)).toEqual([]);
            expect(refused.get("a"), JSON.stringify(as)).toContain("cannot name a field");
        }
    });

    it("accepts an identifier as a field name", () => {
        for (const as of ["n", "_count", "pop_2026", "Total"]) {
            const { runnable } = validateJoins([
                join({ id: "a", aggregates: [{ op: "count", as }] }),
            ]);
            expect(runnable, as).toHaveLength(1);
        }
    });
});
