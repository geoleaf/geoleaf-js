/**
 * A property read from data is turned into text without running anything it carries. Ordinary JSON
 * can name its members `toString` and `valueOf`: every implicit conversion then throws.
 */
import { describe, expect, it } from "vitest";
import { asPrimitive, valueText } from "../../src/utils/general/value-text.js";

const HOSTILE: unknown = JSON.parse('{"toString":1,"valueOf":1}');

describe("valueText", () => {
    it("writes an ordinary value as `String()` does", () => {
        for (const value of ["a", 12, 0, true, 12n, ["a", 1, null, true], new Date(0)]) {
            expect(valueText(value)).toBe(String(value));
        }
        expect(valueText(new URL("https://a.test/b"))).toBe("https://a.test/b");
        expect(valueText(null)).toBe("");
        expect(valueText(undefined)).toBe("");
    });

    it("writes an object as JSON, whatever its members are called", () => {
        expect(() => String(HOSTILE)).toThrow(TypeError);
        expect(valueText(HOSTILE)).toBe('{"toString":1,"valueOf":1}');
        expect(valueText([HOSTILE, "a"])).toBe('{"toString":1,"valueOf":1},a');
        expect(valueText({ unit: "m" })).toBe('{"unit":"m"}');
    });

    it("has an answer for what JSON cannot write, and a bound for what it can", () => {
        const cycle: Record<string, unknown> = {};
        cycle["self"] = cycle;
        expect(valueText(cycle)).toBe("");
        expect(valueText(Object.create(null))).toBe("{}");
        expect(valueText({ text: "x".repeat(100_000) }).length).toBeLessThanOrEqual(2000);
    });
});

describe("asPrimitive", () => {
    it("keeps a primitive and a date as they are, and makes any other value convertible", () => {
        const date = new Date(0);
        expect(asPrimitive(12)).toBe(12);
        expect(asPrimitive(null)).toBeNull();
        expect(asPrimitive(date)).toBe(date);
        expect(() => Number(HOSTILE)).toThrow(TypeError);
        expect(Number(asPrimitive(HOSTILE))).toBeNaN();
        expect(Number(asPrimitive(["3"]))).toBe(3);
    });
});
