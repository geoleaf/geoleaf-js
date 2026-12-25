/**
 * What `validate-profiles.cjs` refuses beside the schemas: a style rule an earlier one makes
 * unreachable. What it reports is certain, so what it cannot decide is left alone.
 */
import { createRequire } from "node:module";

import { describe, expect, it } from "vitest";

const { unreachableRules } = createRequire(import.meta.url)(
    "../../../../scripts/lib/unreachable-rules.cjs"
) as {
    unreachableRules(rules: unknown): { rank: number; by: number }[];
};

type Condition = [operator: string, value: unknown, field?: string];
/** A rule of one condition, or of several joined by `all`. */
const rule = (...conditions: Condition[]) => {
    const [first, ...others] = conditions.map(([operator, value, field = "properties.score"]) => ({
        field,
        operator,
        value,
    }));
    return { when: others.length > 0 ? { all: [first, ...others] } : first, style: {} };
};

describe("the style rules no feature can reach", () => {
    it.each([
        ["a range behind an open bound", rule([">=", 5]), rule([">=", 10], ["<=", 20])],
        ["a range inside another", rule(["between", [0, 10]]), rule(["between", [2, 10]])],
        ["a bound behind a wider one", rule(["<", 10]), rule(["<", 5])],
        ["the same bound, open behind closed", rule([">=", 5]), rule([">", 5])],
        ["a value behind the range holding it", rule([">", 5]), rule(["==", 6])],
        ["the same value twice", rule(["==", "A"]), rule(["===", "A"])],
        ["a value behind the list holding it", rule(["in", ["A", "B"]]), rule(["eq", "B"])],
        ["a list behind a wider one", rule(["in", ["A", "B", "C"]]), rule(["in", ["A", "C"]])],
        ["one condition more", rule(["==", "A"]), rule(["==", "A"], [">", 3, "count"])],
        ["the field spelled both ways", rule([">", 1]), rule([">", 2, "score"])],
    ])("finds %s", (_name, earlier, later) => {
        const between = rule(["==", "elsewhere", "other"]);
        expect(unreachableRules([earlier, between, later])).toEqual([{ rank: 2, by: 0 }]);
    });

    it.each([
        ["the narrow rule first", rule([">=", 10]), rule([">=", 5])],
        ["ranges that touch", rule(["between", [0, 10]]), rule(["between", [10, 20]])],
        ["the same bound, closed behind open", rule([">", 5]), rule([">=", 5])],
        ["another field", rule([">=", 5]), rule([">=", 10, "count"])],
        ["one condition less", rule([">", 1], [">", 3, "count"]), rule([">", 2])],
        ["a number and the text spelling it", rule(["==", 5]), rule(["==", "5"])],
        ["a text behind a range", rule([">", 1]), rule(["==", "A"])],
        ["text operators", rule(["contains", "a"]), rule(["contains", "ab"])],
        ["negations", rule(["!=", "A"]), rule(["==", "B"])],
        ["an empty list", rule([">", 1]), rule(["in", []])],
    ])("says nothing of %s", (_name, earlier, later) => {
        expect(unreachableRules([earlier, later])).toEqual([]);
    });

    it("reads a style without rules, or with a rule without condition", () => {
        expect(unreachableRules(undefined)).toEqual([]);
        expect(unreachableRules([{ style: {} }, { when: {}, style: {} }, rule([">", 1])])).toEqual(
            []
        );
    });
});
