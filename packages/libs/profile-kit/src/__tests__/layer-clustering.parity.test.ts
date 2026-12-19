// @vitest-environment node
/*!
 * @geoleaf/profile-kit — clusters resolve as the core resolves them
 * © 2026 Mattieu Pottier — MIT License
 *
 * `layer-clustering.ts` carries a deliberate copy of the core's built-in style and of its merge. Both
 * run here on the same cases: the first on which they differ reddens, so an editor never shows a
 * cluster the map would draw otherwise.
 */
import { describe, expect, it } from "vitest";

import { checkClusterStyles, effectiveClustering, type JsonObject } from "../index.js";

// Loaded by URL, not by a static import: they live outside this package's `rootDir`, and the
// suites' type-check refuses a file it cannot own.
const CORE = "../../../../core/src/";
const load = (path: string) =>
    import(/* @vite-ignore */ new URL(`${CORE}${path}`, import.meta.url).href);
const { defaultClusterStyle } = (await load("kernel/shared/cluster-style-slot.ts")) as {
    defaultClusterStyle(): JsonObject;
};
const { resolveClusterStyle } = (await load("capabilities/cluster/style-resolve.ts")) as {
    resolveClusterStyle(declared: unknown, base: JsonObject, where: string): JsonObject;
};

const STEPS = [
    { from: 0, fillColor: "#b5d3d9", radius: 15, color: "#b5d3d9" },
    { from: 50, fillColor: "#6fa3b3", radius: 27 },
];

/** Pairs of blocks: the profile's, then the layer's. */
const CASES: Array<[string, JsonObject | undefined, JsonObject | undefined]> = [
    ["nothing declared", undefined, undefined],
    ["one key at each level", { weight: 9 }, { opacity: 0.5 }],
    ["the layer wins", { weight: 9, blur: 0.2 }, { weight: 1 }],
    ["steps replaced whole", { steps: STEPS }, { steps: [STEPS[0] as JsonObject] }],
    ["a near colour over far steps", { steps: STEPS }, { color: "#000000" }],
    ["colour and steps at one level", { steps: STEPS, color: "#000000" }, undefined],
    [
        "the label, part by part",
        { label: { color: "#111111", buffer: { enabled: true } } },
        { label: { font: { sizePt: 12 }, buffer: { sizePx: 4 } } },
    ],
];

describe("the kit's cluster style equals the core's", () => {
    it("has the same built-in style", () => {
        expect(effectiveClustering({}, {})["style"]).toEqual(defaultClusterStyle());
    });

    it.each(CASES)("%s", (_name, module, layer) => {
        const own: JsonObject = layer ? { clustering: { style: layer } } : {};
        const kit = effectiveClustering(own, module ? { style: module } : {})["style"];
        const base = resolveClusterStyle(module, defaultClusterStyle(), "module");
        expect(kit).toEqual(resolveClusterStyle(layer, base, "layer"));
    });
});

describe("effectiveClustering", () => {
    const on = (config: JsonObject, module: JsonObject) =>
        effectiveClustering(config, module)["enabled"];

    it("lets the layer decide, then the profile and its strategy", () => {
        expect(on({}, {})).toBe(false);
        expect(on({}, { clustering: true })).toBe(true);
        expect(on({ clustering: false }, { clustering: true })).toBe(false);
        expect(on({ clustering: true }, {})).toBe(true);
        // An object that does not say is a layer that asks.
        expect(on({ clustering: { maxClusterRadius: 40 } }, {})).toBe(true);
        expect(on({}, { clustering: true, clusterStrategy: "by-layer" })).toBe(false);
        expect(on({}, { clustering: true, clusterStrategy: "by-source" })).toBe(true);
        expect(
            on(
                {},
                {
                    clustering: true,
                    clusterStrategy: "by-source",
                    clusterStrategies: { "by-source": { sources: { geojson: false } } },
                }
            )
        ).toBe(false);
        expect(on({}, { clustering: true, clusterStrategy: "json-only" })).toBe(false);
        expect(on({ clustering: true }, { enabled: false })).toBe(false);
    });

    it("writes every key, the layer's first", () => {
        expect(effectiveClustering({}, {})).toEqual({
            enabled: false,
            maxClusterRadius: 80,
            disableClusteringAtZoom: 14,
            style: defaultClusterStyle(),
        });
        const out = effectiveClustering(
            { clustering: { maxClusterRadius: 30 } },
            { clusterRadius: 60, disableClusteringAtZoom: 16 }
        );
        expect(out["maxClusterRadius"]).toBe(30);
        expect(out["disableClusteringAtZoom"]).toBe(16);
    });
});

describe("checkClusterStyles", () => {
    const MODULE = "config/plugins/cluster.json";
    const LAYER = "layers/a/a_config.json";
    const check = (module?: JsonObject, layer?: JsonObject) =>
        checkClusterStyles(
            ["a"],
            new Map<string, JsonObject>([
                ...(module ? [[MODULE, { style: module }] as [string, JsonObject]] : []),
                [LAYER, { id: "a", ...(layer ? { clustering: { style: layer } } : {}) }],
            ])
        );
    const dark = [{ from: 0, fillColor: "#333", radius: 20 }];

    it("says nothing of the built-in style, nor of a readable one", () => {
        expect(check()).toEqual([]);
        expect(check({ steps: STEPS.slice(0, 1) })).toEqual([]);
    });

    it("warns on the file that makes the number hard to read", () => {
        expect(check({ steps: dark })).toEqual([
            {
                severity: "warning",
                key: "studio.check.cluster-contrast",
                path: MODULE,
                pointer: "/style/steps",
                detail: "#333333 / #333, 1.0:1",
            },
        ]);
        // The layer's number over the profile's discs: the layer causes it.
        const found = check(
            { steps: dark, label: { color: "#ffffff" } },
            { label: { color: "#444444" } }
        );
        expect(found.map((f) => [f.path, f.pointer])).toEqual([
            [LAYER, "/clustering/style/label/color"],
        ]);
    });

    it("warns on steps the map would ignore", () => {
        const steps = (...from: number[]) =>
            from.map((v) => ({ from: v, fillColor: "#ffffff", radius: 20 }));
        const keys = (list: JsonObject[]) => check(undefined, { steps: list }).map((f) => f.key);
        expect(keys([])).toEqual(["studio.check.cluster-steps"]);
        expect(keys(steps(10))).toEqual(["studio.check.cluster-steps"]);
        expect(keys(steps(0, 50, 50))).toEqual(["studio.check.cluster-steps"]);
        expect(keys(steps(0, 50, 60))).toEqual([]);
    });
});
