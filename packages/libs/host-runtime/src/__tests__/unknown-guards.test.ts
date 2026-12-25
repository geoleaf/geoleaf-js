import { describe, expect, it } from "vitest";

import { isUnknownArray, isUnknownRecord } from "../unknown-guards.js";

describe("isUnknownArray", () => {
    it("accepts arrays, whatever they hold", () => {
        expect(isUnknownArray([])).toBe(true);
        expect(isUnknownArray([null, 1, "a"])).toBe(true);
    });

    it("refuses what only looks like one", () => {
        expect(isUnknownArray({ length: 2, 0: "a", 1: "b" })).toBe(false);
        expect(isUnknownArray("ab")).toBe(false);
        expect(isUnknownArray(null)).toBe(false);
        expect(isUnknownArray(undefined)).toBe(false);
    });
});

describe("isUnknownRecord", () => {
    it("accepts a keyed object", () => {
        expect(isUnknownRecord({})).toBe(true);
        expect(isUnknownRecord({ a: 1 })).toBe(true);
    });

    it("refuses null and arrays, which `typeof` calls objects", () => {
        expect(isUnknownRecord(null)).toBe(false);
        expect(isUnknownRecord([])).toBe(false);
        expect(isUnknownRecord([{ a: 1 }])).toBe(false);
    });

    it("refuses primitives", () => {
        expect(isUnknownRecord("a")).toBe(false);
        expect(isUnknownRecord(1)).toBe(false);
        expect(isUnknownRecord(undefined)).toBe(false);
    });
});
