/*!
 * @geoleaf-plugins/studio — what the style assistants write
 * © 2026 Mattieu Pottier — MIT License
 */
import { describe, expect, it } from "vitest";

import { writeClasses, writeStyleRules } from "../domain/commands/style-mode.js";
import { addLayer } from "../domain/commands/structure.js";
import { createEmptyDraft, createFile, type ProfileDraft } from "../domain/draft.js";
import type { JsonObject } from "../domain/json.js";
import { materialize } from "../domain/materialize.js";
import { execute, startSession, undo } from "../domain/session.js";
import {
    categorizedRules,
    classesBlock,
    flatStyle,
    frozenRules,
    numericValues,
} from "../domain/style-rules.js";

const labels = { noData: "none", format: (v: number, d: number) => v.toFixed(d) };

describe("categorizedRules", () => {
    it("writes one equality rule per value, coloured in turn and labelled with the value", () => {
        const { rules, truncated } = categorizedRules({
            name: "kind",
            values: ["a", 2, true],
            distinct: 3,
            distinctCapped: false,
        });
        expect(truncated).toBe(false);
        expect(rules.map((r) => r["when"])).toEqual([
            { field: "kind", operator: "==", value: "a" },
            { field: "kind", operator: "==", value: 2 },
            { field: "kind", operator: "==", value: true },
        ]);
        expect(rules.map((r) => (r["legend"] as JsonObject)["label"])).toEqual(["a", "2", "true"]);
        expect(rules.map((r) => (r["legend"] as JsonObject)["order"])).toEqual([1, 2, 3]);
        const fills = rules.map((r) => (r["style"] as JsonObject)["fillColor"]);
        expect(new Set(fills).size).toBe(3);
    });

    it("says when values were left out — beyond the cap, or beyond what the inspector kept", () => {
        const many = Array.from({ length: 60 }, (_, i) => `v${i}`);
        const capped = categorizedRules({
            name: "f",
            values: many,
            distinct: 60,
            distinctCapped: false,
        });
        expect(capped.rules).toHaveLength(50);
        expect(capped.truncated).toBe(true);
        const kept = categorizedRules({
            name: "f",
            values: ["a"],
            distinct: 1000,
            distinctCapped: true,
        });
        expect(kept.truncated).toBe(true);
    });
});

describe("classesBlock", () => {
    it("writes the block, its count brought within 2 to 9", () => {
        const block = classesBlock({
            field: " rate ",
            method: "jenks",
            count: 12,
            colors: ["#fff", "#000000"],
        });
        expect(block).toEqual({
            field: "rate",
            method: "jenks",
            count: 9,
            colors: ["#fff", "#000000"],
        });
        expect(
            classesBlock({ field: "r", method: "equal", count: 1, colors: ["#fff"] })["count"]
        ).toBe(2);
    });

    it("refuses an empty field and a colour the schema would refuse", () => {
        expect(() =>
            classesBlock({ field: " ", method: "equal", count: 3, colors: ["#fff"] })
        ).toThrow(TypeError);
        expect(() =>
            classesBlock({ field: "r", method: "equal", count: 3, colors: ["red"] })
        ).toThrow(TypeError);
    });
});

describe("frozenRules", () => {
    const block = { field: "rate", method: "quantile", count: 3, colors: ["#ffffff", "#000000"] };

    it("puts the no-data rule first, then one between rule per class, colours blended", () => {
        const rules = frozenRules(block, [0, 10, 20, 30], labels)!;
        expect(rules.map((r) => r["when"])).toEqual([
            { field: "rate", operator: "==", value: null },
            { field: "rate", operator: "between", value: [0, 10] },
            { field: "rate", operator: "between", value: [10, 20] },
            { field: "rate", operator: "between", value: [20, 30] },
        ]);
        expect(rules.map((r) => (r["style"] as JsonObject)["fillColor"])).toEqual([
            "#cccccc",
            "#ffffff",
            "#808080",
            "#000000",
        ]);
        expect(rules.map((r) => (r["legend"] as JsonObject)["label"])).toEqual([
            "none",
            "0 – 10",
            "10 – 20",
            "20 – 30",
        ]);
        expect((rules[0]!["legend"] as JsonObject)["order"]).toBe(4);
    });

    it("takes the declared no-data colour and decimals, and two decimals for fractional bounds", () => {
        const declared = { ...block, noDataColor: "#123456", decimals: 1 };
        const rules = frozenRules(declared, [0, 1.25], labels)!;
        expect((rules[0]!["style"] as JsonObject)["fillColor"]).toBe("#123456");
        expect((rules[1]!["legend"] as JsonObject)["label"]).toBe("0.0 – 1.3");
        const plain = frozenRules(block, [0, 1.25], labels)!;
        expect((plain[1]!["legend"] as JsonObject)["label"]).toBe("0.00 – 1.25");
    });

    it("gives nothing for a block or bounds it cannot use", () => {
        expect(frozenRules(undefined, [0, 1], labels)).toBeNull();
        expect(frozenRules({ field: "r", colors: ["red"] }, [0, 1], labels)).toBeNull();
        expect(frozenRules(block, [5], labels)).toBeNull();
    });
});

describe("numericValues", () => {
    it("reads one value per feature, a dotted name nested, own properties only", () => {
        const collection = {
            type: "FeatureCollection",
            features: [
                { type: "Feature", properties: { stats: { rate: 3 } } },
                { type: "Feature", properties: { stats: {} } },
                { type: "Feature", properties: null },
                { type: "Feature", properties: { stats: { rate: "4" } } },
            ],
        };
        expect(numericValues(collection, "stats.rate")).toEqual([3, undefined, undefined, "4"]);
        expect(numericValues(collection, "constructor")).toEqual([
            undefined,
            undefined,
            undefined,
            undefined,
        ]);
        expect(numericValues({ features: "no" }, "x")).toEqual([]);
    });
});

describe("the assistant commands", () => {
    const path = "layers/sites/styles/default.json";
    function withStyle(content: JsonObject): ProfileDraft {
        const base = addLayer("sites").apply(createEmptyDraft("demo"));
        const style = createFile(path, content);
        return { ...base, files: new Map([...base.files, [path, style]]) };
    }
    const json = (draft: ProfileDraft) => materialize(draft.files.get(path)!, () => undefined);
    const rule = { when: { field: "k", operator: "==", value: "a" }, style: { fillColor: "#fff" } };
    const classes = { field: "v", method: "equal", count: 3, colors: ["#fff"] };

    it("writes rules and switches the classes block off, in one step undo takes back", () => {
        const session = startSession(withStyle({ id: "default", classes }));
        const next = execute(session, writeStyleRules(path, [rule]));
        expect(json(next.draft)).toEqual({ id: "default", styleRules: [rule] });
        expect(json(undo(next)!.session.draft)).toEqual({ id: "default", classes });
    });

    it("writes a classes block and switches the rules off, edited rules included", () => {
        const draft = withStyle({ id: "default", styleRules: [rule] });
        const edited = writeStyleRules(path, [rule, rule]).apply(draft);
        expect(json(writeClasses(path, classes).apply(edited))).toEqual({ id: "default", classes });
    });

    it("changes nothing on a file the draft does not hold", () => {
        const draft = createEmptyDraft("demo");
        expect(writeClasses(path, classes).apply(draft)).toBe(draft);
    });
});

describe("flatStyle", () => {
    it("takes the paint keys and the rules, never the labels, scales or legend", () => {
        const file = {
            id: "a",
            style: { fillColor: "#fff" },
            styleRules: [{ style: { fillColor: "#000" } }],
            label: { enabled: true },
            scaleConfig: { minScale: 1000 },
            legend: { title: "x" },
        };
        expect(flatStyle(file)).toEqual({
            fillColor: "#fff",
            styleRules: [{ style: { fillColor: "#000" } }],
        });
        expect(flatStyle({ id: "a" })).toEqual({});
        expect(flatStyle(file, [])).toEqual({ fillColor: "#fff", styleRules: [] });
    });
});
