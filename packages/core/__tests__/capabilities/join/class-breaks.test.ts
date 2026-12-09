/**
 * Class bounds of a graduated style — the three methods, and the edge cases a choropleth meets on
 * real data: fewer distinct values than classes, a single value, no value at all, negatives.
 */
import { describe, expect, it } from "vitest";

import { computeClasses } from "../../../src/capabilities/join/class-breaks.js";

/** Above this many values, natural breaks run on a sample (the module's own threshold). */
const JENKS_SAMPLE_SIZE = 1000;

describe("computeClasses — methods", () => {
    it("quantile: each class ends on the last value of its slice", () => {
        const r = computeClasses([1, 2, 3, 4, 5, 6, 7, 8], "quantile", 4);
        expect(r?.breaks).toEqual([1, 2, 4, 6, 8]);
        expect(r?.merged).toBe(false);
    });

    it("equal: equal intervals between the minimum and the maximum", () => {
        expect(computeClasses([0, 1, 3, 5, 7, 10], "equal", 5)?.breaks).toEqual([
            0, 2, 4, 6, 8, 10,
        ]);
    });

    it("jenks: bounds fall in the gaps of the values", () => {
        expect(computeClasses([1, 2, 3, 10, 11, 12], "jenks", 2)?.breaks).toEqual([1, 3, 12]);
        expect(
            computeClasses([1, 2, 4, 5, 7, 9, 10, 20, 22, 23, 50, 51, 53], "jenks", 3)?.breaks
        ).toEqual([1, 10, 23, 53]);
    });

    it("jenks: a large list runs on a sample that keeps the minimum and the maximum", () => {
        const values = Array.from({ length: JENKS_SAMPLE_SIZE * 5 }, (_, i) =>
            i < 2500 ? i % 100 : 1000 + (i % 100)
        );
        const r = computeClasses(values, "jenks", 2);
        expect(r?.breaks[0]).toBe(0);
        expect(r?.breaks[2]).toBe(1099);
        expect(r?.breaks[1]).toBe(99);
        expect(r?.valueCount).toBe(values.length);
    });
});

describe("computeClasses — edge cases", () => {
    it("fewer distinct values than classes: one class per value, said as merged", () => {
        const r = computeClasses([3, 3, 7, 7, 9], "quantile", 5);
        expect(r?.breaks).toEqual([3, 3, 7, 9]);
        expect(r?.merged).toBe(true);
    });

    it("a single value is one class whose bounds coincide", () => {
        const r = computeClasses([5, 5, 5], "jenks", 4);
        expect(r?.breaks).toEqual([5, 5]);
        expect(r?.merged).toBe(true);
    });

    it("no number at all gives null — nothing to classify", () => {
        expect(computeClasses([null, undefined, "12", Number.NaN], "equal", 3)).toBeNull();
    });

    it("only finite numbers are classified; the rest is counted as no data", () => {
        const r = computeClasses([1, null, 2, "3", Infinity, 4, 5, 6], "quantile", 2);
        expect(r?.valueCount).toBe(5);
        expect(r?.noDataCount).toBe(3);
    });

    it("negative values classify like any other", () => {
        expect(computeClasses([-10, -5, 0, 5, 10], "equal", 2)?.breaks).toEqual([-10, 0, 10]);
    });

    it("refuses an unknown method or a count out of range", () => {
        expect(() => computeClasses([1, 2], "median" as never, 3)).toThrow(RangeError);
        expect(() => computeClasses([1, 2], "equal", 1)).toThrow(RangeError);
        expect(() => computeClasses([1, 2], "equal", 10)).toThrow(RangeError);
        expect(() => computeClasses([1, 2], "equal", 2.5)).toThrow(RangeError);
    });
});
