/**
 * `GeoLeaf.Layers.restyle` — a computed style resolved again on what the layer holds now: from
 * the document as declared, applied like a style switch, legend loaded again; and nothing done
 * for a layer it cannot serve, nor by a call a later one overtook.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const warn = vi.hoisted(() => vi.fn());
const setLayerStyle = vi.hoisted(() => vi.fn((_id: string, _paint: unknown) => true));
const loadLegend = vi.hoisted(() => vi.fn());

vi.mock("../../src/utils/general/di-accessors.js", () => ({
    getLog: () => ({ warn, info: vi.fn(), debug: vi.fn(), error: vi.fn() }),
}));
vi.mock("../../src/kernel/geojson/core.js", () => ({
    GeoJSONCore: { setLayerStyle },
}));
vi.mock("../../src/utils/general/geoleaf-global.js", () => ({
    getGeoLeaf: () => ({ _GeoJSONLayerManager: { _loadLayerLegend: loadLegend } }),
}));

import { restyleLayer } from "../../src/kernel/geojson/layer-restyle.js";
import {
    applyLoadedStyleClasses,
    withLoadedResultClasses,
} from "../../src/kernel/geojson/loader/style-classes.js";
import { GeoJSONShared } from "../../src/kernel/geojson/shared.js";
import { provideStyleClassesResolver } from "../../src/kernel/shared/index.js";

type Entry = { features: unknown[]; config: Record<string, unknown>; currentStyle?: unknown };

const CLASSES = { field: "n", method: "quantile", count: 2, colors: ["#fff", "#000"] };

function feats(...values: number[]) {
    return values.map((n) => ({ properties: { n } }));
}

/** A layer as the store holds it, styled once at its load. */
async function loaded(layerId: string, doc: Record<string, unknown>, features: unknown[]) {
    const entry: Entry = { features, config: {} };
    GeoJSONShared.state.layers.set(layerId, entry as never);
    entry.currentStyle = await applyLoadedStyleClasses({}, doc, features, layerId);
    return entry;
}

function lastPaint(): Record<string, unknown> {
    return setLayerStyle.mock.calls.at(-1)?.[1] as Record<string, unknown>;
}

beforeEach(() => {
    setLayerStyle.mockClear();
    loadLegend.mockClear();
});

afterEach(() => {
    provideStyleClassesResolver(null);
    GeoJSONShared.state.layers.clear();
    warn.mockReset();
});

describe("GeoLeaf.Layers.restyle", () => {
    it("computes a graduated style again on the features the layer holds now", async () => {
        const resolve = vi.fn(async (_id: string, _c: unknown, f: readonly unknown[]) => ({
            rules: [{ count: f.length }],
            title: "t",
        }));
        provideStyleClassesResolver({ resolve });
        const entry = await loaded("dep", { id: "graded", classes: CLASSES }, feats(1));
        entry.features = feats(1, 2, 3);

        expect(await restyleLayer("dep")).toBe(true);
        expect(resolve).toHaveBeenLastCalledWith("dep", CLASSES, entry.features, {});
        expect(lastPaint().styleRules).toEqual([{ count: 3 }]);
        expect((entry.currentStyle as Record<string, unknown>).styleRules).toEqual([{ count: 3 }]);
        expect(loadLegend).toHaveBeenCalledWith("dep", entry);
    });

    it("🛑 resolves proportional symbols from the declared block, not from the drawn one", async () => {
        // A document without `style`: the drawn copy's root block carries the computed
        // maxValue. Resolved from it, the scale would stay at the first load's maximum.
        const doc = { id: "circles", proportional: { field: "n", maxRadius: 20 } };
        const entry = await loaded("pop", doc, feats(10));
        expect((entry.currentStyle as { proportional: { maxValue: number } }).proportional).toEqual(
            expect.objectContaining({ maxValue: 10 })
        );
        entry.features = feats(10, 100);

        expect(await restyleLayer("pop")).toBe(true);
        expect(lastPaint().proportional).toEqual(expect.objectContaining({ maxValue: 100 }));
    });

    it("does nothing for an unknown layer, nor for a style that computes nothing", async () => {
        await loaded("plain", { style: { fillColor: "#abc" } }, feats(1));
        expect(await restyleLayer("plain")).toBe(false);
        expect(await restyleLayer("nowhere")).toBe(false);
        expect(setLayerStyle).not.toHaveBeenCalled();
        expect(loadLegend).not.toHaveBeenCalled();
    });

    it("forgets the computed style once a switch replaced it with a plain one", async () => {
        await loaded("switched", { proportional: { field: "n", maxRadius: 20 } }, feats(5));
        await withLoadedResultClasses("switched", { styleData: { style: { fillColor: "#abc" } } });
        expect(await restyleLayer("switched")).toBe(false);
    });

    it("lets only the latest of two overlapping calls draw", async () => {
        let release: (() => void) | null = null;
        const resolve = vi.fn(
            (_id: string, _c: unknown, f: readonly unknown[]) =>
                new Promise<{ rules: unknown[]; title: string }>((done) => {
                    const answer = { rules: [{ count: f.length }], title: "t" };
                    if (release === null) release = () => done(answer);
                    else done(answer);
                })
        );
        provideStyleClassesResolver({ resolve: async () => ({ rules: [], title: "t" }) });
        const entry = await loaded("race", { classes: CLASSES }, feats(1));
        provideStyleClassesResolver({ resolve });

        const first = restyleLayer("race");
        entry.features = feats(1, 2);
        const second = restyleLayer("race");
        expect(await second).toBe(true);
        (release as unknown as () => void)();
        expect(await first).toBe(false);
        expect(setLayerStyle).toHaveBeenCalledTimes(1);
        expect(lastPaint().styleRules).toEqual([{ count: 2 }]);
    });

    it("says nothing was drawn when the map refuses the style", async () => {
        await loaded("refused", { proportional: { field: "n", maxRadius: 20 } }, feats(5));
        setLayerStyle.mockReturnValueOnce(false);
        expect(await restyleLayer("refused")).toBe(false);
        expect(loadLegend).not.toHaveBeenCalled();
    });
});
