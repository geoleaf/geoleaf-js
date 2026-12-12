/**
 * A style's `proportional` block, resolved where the style meets its layer's data: its scale is
 * the largest value loaded unless it declares one, it reaches the adapter inside the style every
 * path hands on — beside a graduated style when both are declared — and it is kept for the
 * legend. An invalid block, or a field nobody fills, is said and draws no circle.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const warn = vi.hoisted(() => vi.fn());
vi.mock("../../src/utils/general/di-accessors.js", () => ({
    getLog: () => ({ warn, info: vi.fn(), debug: vi.fn(), error: vi.fn() }),
}));

import {
    applyLoadedStyleClasses,
    withLoadedResultClasses,
} from "../../src/kernel/geojson/loader/style-classes.js";
import { GeoJSONShared } from "../../src/kernel/geojson/shared.js";
import { provideStyleClassesResolver } from "../../src/kernel/shared/index.js";
import { resolvedProportional } from "../../src/kernel/shared/proportional-slot.js";

const BLOCK = { field: "pop", maxRadius: 30 };
const FEATURES = [
    { properties: { pop: 120 } },
    { properties: { pop: "800" } },
    { properties: { pop: null } },
    { properties: {} },
];

afterEach(() => {
    provideStyleClassesResolver(null);
    warn.mockReset();
});

/** The block as the first load resolves it — `null` when it draws no circle. */
async function resolved(block: unknown): Promise<Record<string, unknown> | null> {
    const drawn = await applyLoadedStyleClasses(
        {},
        { style: {}, proportional: block },
        FEATURES,
        "p"
    );
    const style = drawn?.style as Record<string, unknown> | undefined;
    return (style?.proportional as Record<string, unknown> | undefined) ?? null;
}

describe("the proportional block, read", () => {
    it("accepts a complete block", async () => {
        const full = {
            ...BLOCK,
            minRadius: 2,
            maxValue: 1000,
            fillColor: "#336699",
            fillOpacity: 0.5,
            strokeColor: "#fff",
            strokeWidth: 1,
        };
        expect(await resolved(full)).toEqual(full);
    });

    it.each([
        ["no field", { maxRadius: 30 }],
        ["an unsafe field", { field: "__proto__", maxRadius: 30 }],
        ["a radius out of bounds", { field: "pop", maxRadius: 120 }],
        ["a minimum above the maximum", { ...BLOCK, minRadius: 40 }],
        ["a zero maxValue", { ...BLOCK, maxValue: 0 }],
        ["an opacity above 1", { ...BLOCK, fillOpacity: 2 }],
        ["a colour that is not hex", { ...BLOCK, fillColor: "red" }],
        ["an array", [BLOCK]],
    ])("refuses %s, and says so", async (_label, block) => {
        expect(await resolved(block)).toBeNull();
        expect(warn).toHaveBeenLastCalledWith(expect.stringContaining("invalid"));
    });
});

describe("the proportional scale", () => {
    it("is the largest positive value loaded, a numeric string included", async () => {
        expect((await resolved(BLOCK))?.maxValue).toBe(800);
    });

    it("is the declared maxValue, whatever the data", async () => {
        expect((await resolved({ ...BLOCK, maxValue: 5000 }))?.maxValue).toBe(5000);
    });

    it("is not drawn when no feature fills the field, and that is said", async () => {
        expect(await resolved({ ...BLOCK, field: "jobs" })).toBeNull();
        expect(warn).toHaveBeenLastCalledWith(expect.stringContaining('"jobs"'));
    });
});

describe("a style with proportional symbols meeting its layer's data", () => {
    it("first load: puts the resolved block in the definition's style, kept for the legend", async () => {
        const doc = { style: { fillColor: "#eee" }, proportional: BLOCK };
        const def: Record<string, unknown> = { style: { fillColor: "#eee" } };
        const drawn = await applyLoadedStyleClasses(def, doc, FEATURES, "first");
        expect(drawn?.style).toEqual({
            fillColor: "#eee",
            proportional: { ...BLOCK, maxValue: 800 },
        });
        expect(def.style).toEqual(drawn?.style);
        expect(doc.style).not.toHaveProperty("proportional");
        expect(resolvedProportional("first", { ...BLOCK })?.maxValue).toBe(800);
    });

    it("first load: a document without `style` carries the resolved block at its root", async () => {
        const def: Record<string, unknown> = {};
        const drawn = await applyLoadedStyleClasses(def, { proportional: BLOCK }, FEATURES, "r");
        expect(drawn?.proportional).toEqual({ ...BLOCK, maxValue: 800 });
        expect(def.style).toEqual({ proportional: { ...BLOCK, maxValue: 800 } });
    });

    it("first load: a style without the block takes away one a previous load left", async () => {
        const def: Record<string, unknown> = { style: { fillColor: "#eee", proportional: {} } };
        await applyLoadedStyleClasses(def, { style: { fillColor: "#eee" } }, FEATURES, "again");
        expect(def.style).toEqual({ fillColor: "#eee" });
    });

    it("is drawn beside a graduated style when both are declared", async () => {
        const rules = [{ when: { field: "rate", operator: "==", value: null }, style: {} }];
        provideStyleClassesResolver({ resolve: vi.fn(async () => ({ rules, title: "t" })) });
        const doc = { style: {}, classes: { field: "rate" }, proportional: BLOCK };
        const drawn = await applyLoadedStyleClasses({}, doc, FEATURES, "both");
        expect(drawn?.styleRules).toBe(rules);
        expect((drawn?.style as Record<string, unknown>).proportional).toBeDefined();
    });

    it("style switch: resolves on the features the layer holds now", async () => {
        GeoJSONShared.state.layers.set("switch", { features: FEATURES, config: {} } as never);
        const result = { styleData: { style: {}, proportional: BLOCK }, metadata: {} };
        const out = (await withLoadedResultClasses("switch", result)) as {
            styleData: { style: Record<string, unknown> };
        };
        expect(out.styleData.style.proportional).toEqual({ ...BLOCK, maxValue: 800 });
        GeoJSONShared.state.layers.delete("switch");
    });

    it("draws an invalid block without circles, and the style as it is", async () => {
        const doc = { style: { fillColor: "#eee" }, proportional: { field: "pop" } };
        const def: Record<string, unknown> = {};
        expect(await applyLoadedStyleClasses(def, doc, FEATURES, "bad")).toBe(doc);
        expect(def.style).toBeUndefined();
    });
});
