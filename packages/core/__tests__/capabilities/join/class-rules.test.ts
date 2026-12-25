/**
 * Class bounds → style rules, and a style's `classes` block resolved end to end on features.
 *
 * The order of the rules is the contract: the "no data" rule comes FIRST, because a `between`
 * comparison on a missing value is an evaluation error in the map engine, not a `false`.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { computeClasses } from "../../../src/capabilities/join/class-breaks.js";
import { buildClassRules } from "../../../src/capabilities/join/class-rules.js";
import { NO_DATA_COLOR } from "../../../src/utils/constants/constants.js";
import { classify, resolveStyleClasses } from "../../../src/capabilities/join/classes-entry.js";
import { createExpression } from "@maplibre/maplibre-gl-style-spec";
import {
    conditionToExpression,
    styleRulesToPaint,
} from "../../../src/adapters/maplibre/maplibre-style-converter.js";
import { Log } from "../../../src/utils/log/index.js";

const DECL = {
    field: "rate",
    method: "quantile" as const,
    count: 3,
    colors: ["#ffffff", "#000000"],
};

const features = (...values: unknown[]) =>
    values.map((rate) => ({ type: "Feature", geometry: null, properties: { rate } }));

afterEach(() => vi.restoreAllMocks());

describe("class colours", () => {
    const fills = (colors: string[]) =>
        buildClassRules({ ...DECL, colors }, computeClasses([1, 2, 3, 4, 5, 6], "quantile", 3))
            .rules.slice(1)
            .map((r) => r.style.fillColor);

    it("keeps the declared colours when there is one per class", () => {
        expect(fills(["#111", "#222", "#333"])).toEqual(["#111", "#222", "#333"]);
    });

    it("interpolates through the stops otherwise", () => {
        expect(fills(["#ffffff", "#000000"])).toEqual(["#ffffff", "#808080", "#000000"]);
    });

    it("refuses a colour that is not hex", () => {
        expect(() => fills(["red", "#000"])).toThrow(TypeError);
        expect(() => fills(["#fff", "url(javascript:alert(1))"])).toThrow(TypeError);
    });
});

describe("buildClassRules", () => {
    const breaks = computeClasses([1, 2, 3, 4, 5, 6], "quantile", 3);

    it("puts the no-data rule FIRST, then one between rule per class", () => {
        const { rules } = buildClassRules(DECL, breaks);
        expect(rules.map((r) => r.when.operator)).toEqual(["==", "between", "between", "between"]);
        expect(rules[0]?.when.value).toBeNull();
        expect(rules[0]?.style.fillColor).toBe(NO_DATA_COLOR);
        expect(rules.slice(1).map((r) => r.when.value)).toEqual([
            [1, 2],
            [2, 4],
            [4, 6],
        ]);
    });

    it("lists the no-data entry last in the legend all the same", () => {
        const { rules } = buildClassRules(DECL, breaks);
        expect(rules[0]?.legend.order).toBeGreaterThan(
            Math.max(...rules.slice(1).map((r) => r.legend.order))
        );
    });

    it("labels each class with its bounds, and titles the legend with the method", () => {
        const { rules, title } = buildClassRules(DECL, breaks);
        expect(rules[1]?.legend.label).toBe("1 – 2");
        expect(title).toBe("Quantiles, 3 classes");
    });

    it("keeps two decimals for bounds that are not whole", () => {
        const { rules } = buildClassRules(
            { ...DECL, method: "equal", count: 2 },
            computeClasses([0, 0.2, 1], "equal", 2)
        );
        expect(rules[1]?.legend.label).toMatch(/^0[.,]00 – 0[.,]50$/);
    });

    it("gives only the no-data rule when no feature has a value", () => {
        const { rules } = buildClassRules(DECL, null);
        expect(rules).toHaveLength(1);
        expect(rules[0]?.when.operator).toBe("==");
    });

    it("translates into engine expressions the converter accepts", () => {
        const { rules } = buildClassRules(DECL, breaks);
        for (const rule of rules) expect(conditionToExpression(rule.when as never)).not.toBeNull();
    });
});

describe("graduated rules in the map engine", () => {
    const COLOR_SPEC = {
        type: "color",
        "property-type": "data-driven",
        expression: { interpolated: false, parameters: ["zoom", "feature"] },
    } as never;

    const fillOf = (rules: unknown[], properties: Record<string, unknown>) => {
        const paint = styleRulesToPaint(rules as never, { fillColor: "#123456" }, "fill");
        const compiled = createExpression(paint["fill-color"], COLOR_SPEC);
        if (compiled.result !== "success") throw new Error("expression refused");
        const color = compiled.value.evaluate(
            { zoom: 0 } as never,
            {
                type: "Polygon",
                properties,
            } as never
        ) as { toString(): string } | null;
        return color === null ? null : color.toString();
    };

    it("paints a feature without value with the no-data colour, not the engine's default", () => {
        const { rules } = buildClassRules(
            { ...DECL, noDataColor: "#cccccc" },
            computeClasses([1, 2, 3, 4, 5, 6], "quantile", 3)
        );
        expect(fillOf(rules, {})).toBe("#cccccc");
        expect(fillOf(rules, { rate: 5 })).toBe("#000000");
    });
});

describe("a style's classes block", () => {
    it("accepts a complete block", () => {
        const r = resolveStyleClasses(
            "l",
            { ...DECL, noDataColor: "#eee", decimals: 1 },
            features(1, 2, 3, 4)
        );
        expect(r?.rules[0]?.style.fillColor).toBe("#eee");
        expect(r?.rules[1]?.legend.label).toMatch(/^1[.,]0 – /);
    });

    it.each([
        ["no field", { ...DECL, field: "" }],
        ["an unsafe field", { ...DECL, field: "__proto__" }],
        ["an unknown method", { ...DECL, method: "median" }],
        ["a count out of range", { ...DECL, count: 12 }],
        ["no colour", { ...DECL, colors: [] }],
        ["a colour that is not hex", { ...DECL, colors: ["#fff", "expression(alert(1))"] }],
        ["a no-data colour that is not hex", { ...DECL, noDataColor: "red" }],
    ])("refuses %s", (_label, block) => {
        vi.spyOn(Log, "warn").mockImplementation(() => {});
        expect(resolveStyleClasses("l", block, features(1, 2))).toBeNull();
    });
});

describe("resolveStyleClasses", () => {
    it("classifies the field on the features; a feature without value is no data", () => {
        const r = resolveStyleClasses("l", DECL, features(1, 2, 3, null, 4, 5, 6));
        expect(r?.breaks?.breaks).toEqual([1, 2, 4, 6]);
        expect(r?.breaks?.noDataCount).toBe(1);
    });

    it("never reads an inherited property as the field's value", () => {
        const r = resolveStyleClasses("l", { ...DECL, field: "toString" }, features(1, 2));
        expect(r?.breaks).toBeNull();
    });

    it("says an invalid block, and gives null", () => {
        const warn = vi.spyOn(Log, "warn").mockImplementation(() => {});
        expect(resolveStyleClasses("l", { field: "rate" }, features(1))).toBeNull();
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('"classes" block is invalid'));
    });

    it("🛑 leaves a field without a number the time to be computed before saying so", () => {
        vi.useFakeTimers();
        try {
            const warn = vi.spyOn(Log, "warn").mockImplementation(() => {});
            // Written a few seconds later by a computation over another layer: nothing to say.
            resolveStyleClasses("computed", DECL, features(null, null));
            vi.advanceTimersByTime(7_000);
            resolveStyleClasses("computed", DECL, features(1, 2, 3));
            vi.advanceTimersByTime(20_000);
            expect(warn).not.toHaveBeenCalled();

            // Never written: said, once, however often the style was resolved.
            resolveStyleClasses("empty", DECL, features(null));
            resolveStyleClasses("empty", DECL, features(null));
            vi.advanceTimersByTime(10_000);
            expect(warn).toHaveBeenCalledExactlyOnceWith(
                expect.stringContaining('no feature has a number in "rate"')
            );
        } finally {
            vi.useRealTimers();
        }
    });

    it("says merged classes", () => {
        const info = vi.spyOn(Log, "info").mockImplementation(() => {});
        resolveStyleClasses("l", { ...DECL, count: 5 }, features(1, 1, 2));
        expect(info).toHaveBeenCalledWith(expect.stringContaining("2 classes instead of 5"));
    });

    it("🛑 titles a single class in the singular, in the legend and the console", () => {
        const info = vi.spyOn(Log, "info").mockImplementation(() => {});
        const resolved = resolveStyleClasses("single", { ...DECL, count: 5 }, features(7, 7, 7));
        expect(resolved?.title).toBe("Quantiles, 1 classe");
        expect(info).toHaveBeenCalledWith(expect.stringContaining("1 class instead of 5"));
    });

    it("🛑 says a resolution once — the same resolution replayed says nothing more", () => {
        const info = vi.spyOn(Log, "info").mockImplementation(() => {});
        const decl = { ...DECL, count: 5 };
        resolveStyleClasses("twice", decl, features(1, 1, 2));
        resolveStyleClasses("twice", decl, features(1, 1, 2));
        expect(info).toHaveBeenCalledTimes(1);
        // Another resolution of the layer is said in full, and so is the first one again after it.
        resolveStyleClasses("twice", { ...decl, count: 4 }, features(1, 1, 2));
        resolveStyleClasses("twice", decl, features(1, 1, 2));
        expect(info).toHaveBeenCalledTimes(3);
    });
});

describe("classify", () => {
    it("answers the bounds of a list of values", () => {
        expect(classify([3, 8, 12, 40], { method: "equal", count: 2 })?.breaks).toEqual([
            3, 21.5, 40,
        ]);
    });
});
