/**
 * The kernel's calls to the style-classes slot — a style without `classes` costs nothing, a
 * graduated style is drawn with the computed rules and kept for the legend, a graduated style the
 * bundle cannot resolve is said, and a resolver that fails never blocks the layer.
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
import { provideStyleClassesResolver, resolvedClasses } from "../../src/kernel/shared/index.js";

const CLASSES = { field: "rate", method: "quantile", count: 2, colors: ["#fff", "#000"] };
const RULES = [{ when: { field: "rate", operator: "==", value: null }, style: {} }];
const FEATURES = [{ properties: { rate: 1 } }];

afterEach(() => {
    provideStyleClassesResolver(null);
    warn.mockReset();
});

/** The resolution as the first load runs it — the definition receives the computed rules. */
async function withStyleClasses(
    layerId: string,
    doc: Record<string, unknown>,
    features: unknown[],
    def: Record<string, unknown>
) {
    return applyLoadedStyleClasses(def, doc, features, layerId);
}

describe("a style meeting its layer's data", () => {
    it("returns a style without `classes` as it is, without calling the resolver", async () => {
        const resolve = vi.fn();
        provideStyleClassesResolver({ resolve });
        const doc = { style: { fillColor: "#abc" } };
        expect(await withStyleClasses("plain", doc, FEATURES, {})).toBe(doc);
        expect(resolve).not.toHaveBeenCalled();
    });

    it("draws a copy whose rules are the computed ones, and keeps them for the legend", async () => {
        const resolve = vi.fn(async () => ({ rules: RULES, title: "Quantiles, 2 classes" }));
        provideStyleClassesResolver({ resolve });
        const doc = { id: "graduated", classes: CLASSES };
        const def = { join: {} };
        const drawn = await withStyleClasses("graded", doc, FEATURES, def);
        expect(resolve).toHaveBeenCalledWith("graded", CLASSES, FEATURES, def);
        expect(drawn).not.toBe(doc);
        expect(drawn?.styleRules).toBe(RULES);
        expect(doc).not.toHaveProperty("styleRules");
        // Keyed by the block the legend reads in the document, not by a style id.
        expect(resolvedClasses("graded", { ...CLASSES })?.title).toBe("Quantiles, 2 classes");
        expect(resolvedClasses("graded", { ...CLASSES, count: 3 })).toBeNull();
    });

    it("🛑 says so when the bundle embarks no resolver — the style's default is drawn", async () => {
        const doc = { classes: CLASSES };
        expect(await withStyleClasses("orphan", doc, FEATURES, {})).toBe(doc);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('"orphan" uses a graduated'));
    });

    it("never rejects when the resolver throws", async () => {
        provideStyleClassesResolver({
            resolve: async () => {
                throw new Error("boom");
            },
        });
        const doc = { classes: CLASSES };
        expect(await withStyleClasses("broken", doc, FEATURES, {})).toBe(doc);
        expect(warn).toHaveBeenCalled();
    });
});

describe("applyLoadedStyleClasses", () => {
    it("writes the computed rules onto the definition, where the adapter reads them", async () => {
        provideStyleClassesResolver({ resolve: async () => ({ rules: RULES, title: "t" }) });
        const def: Record<string, unknown> = {};
        await applyLoadedStyleClasses(def, { classes: CLASSES }, FEATURES, "loaded");
        expect(def["styleRules"]).toBe(RULES);
    });

    it("leaves the definition alone for a style without `classes`", async () => {
        const def: Record<string, unknown> = { styleRules: ["kept"] };
        await applyLoadedStyleClasses(def, { style: {} }, FEATURES, "plain");
        expect(def["styleRules"]).toEqual(["kept"]);
    });
});

describe("withLoadedResultClasses", () => {
    it("resolves a switched style on the features the layer holds now", async () => {
        const resolve = vi.fn(async () => ({ rules: RULES, title: "t" }));
        provideStyleClassesResolver({ resolve });
        const config = { id: "switched" };
        GeoJSONShared.state.layers.set("switched", { features: FEATURES, config } as never);
        try {
            const result = (await withLoadedResultClasses("switched", {
                styleData: { classes: CLASSES },
                metadata: { id: "graduated" },
            })) as { styleData: Record<string, unknown>; metadata: unknown };
            expect(resolve).toHaveBeenCalledWith("switched", CLASSES, FEATURES, config);
            expect(result.styleData["styleRules"]).toBe(RULES);
            expect(result.metadata).toEqual({ id: "graduated" });
        } finally {
            GeoJSONShared.state.layers.delete("switched");
        }
    });
});
