/**
 * Unit tests — how a cluster is drawn: the levels (layer, module, built-in), the values refused,
 * the road a layer's `clustering.style` takes to the adapter, and the slot a layer created
 * without the loader reads.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { configGet, warn } = vi.hoisted(() => ({ configGet: vi.fn(), warn: vi.fn() }));

vi.mock("../../../src/kernel/config/config-primitives.js", () => ({
    Config: { get: (...a: unknown[]) => configGet(...a) as unknown },
}));
vi.mock("../../../src/utils/general/di-accessors.js", () => ({
    getLog: () => ({ warn, info: vi.fn(), debug: vi.fn(), error: vi.fn() }),
}));

const { resolveClusterStyle } = await import("../../../src/capabilities/cluster/style-resolve.js");
const { getClusterConfig } = await import("../../../src/capabilities/cluster/config.js");
const { applyGeoJSONClusterOptions } = await import("../../../src/capabilities/cluster/options.js");
const { CLUSTER_INSTALLER } = await import("../../../src/capabilities/cluster/install.js");
const { currentClusterStyle, defaultClusterStyle } =
    await import("../../../src/kernel/shared/cluster-style-slot.js");
const { resolveClusteringNormalization } =
    await import("../../../src/kernel/geojson/loader/clustering-normalize.js");
const { toClusterCirclePaint } =
    await import("../../../src/adapters/maplibre/maplibre-style-converter.js");

const LOG = { info: vi.fn(), warn: vi.fn(), debug: vi.fn(), error: vi.fn() };
const base = defaultClusterStyle();

/** What the profile declares under `modules.cluster`. */
function profile(cluster: Record<string, unknown>): void {
    configGet.mockImplementation((key: string, fallback: unknown) =>
        key === "modules.cluster" ? cluster : fallback
    );
}

/** The style a layer's definition ends with, through the loader's normalisation. */
function layerStyle(clustering: Record<string, unknown>, layerId = "L") {
    const options: Record<string, unknown> = {};
    applyGeoJSONClusterOptions(
        options,
        { ...resolveClusteringNormalization(clustering) },
        layerId,
        LOG as never
    );
    return options.clusterStyle as ReturnType<typeof defaultClusterStyle>;
}

beforeEach(() => profile({}));
afterEach(() => {
    configGet.mockReset();
    warn.mockClear();
});

describe("the levels of a cluster style", () => {
    it("a profile that declares nothing is drawn in the built-in style", () => {
        expect(getClusterConfig().style).toEqual(base);
        expect(layerStyle({ enabled: true })).toEqual(base);
        expect(warn).not.toHaveBeenCalled();
    });

    it("the module changes the keys it declares, and the layer wins over it, key by key", () => {
        profile({
            style: {
                fillOpacity: 0.5,
                weight: 9,
                label: { color: "#000000", font: { sizePt: 12 } },
            },
        });
        const style = layerStyle({ enabled: true, style: { weight: 4, label: { color: "#fff" } } });
        expect(style).toEqual({
            ...base,
            fillOpacity: 0.5,
            weight: 4,
            label: { ...base.label, color: "#fff", font: { sizePt: 12 } },
        });
    });

    it("`steps` is replaced as a whole", () => {
        const steps = [{ from: 0, fillColor: "#abcdef", radius: 11 }];
        profile({ style: { steps } });
        expect(layerStyle({ enabled: true }).steps).toEqual(steps);
    });

    it("a colour declared nearer wins over the colours of steps that come from below", () => {
        const steps = [{ from: 0, fillColor: "#abcdef", radius: 11, color: "#111111" }];
        profile({ style: { steps } });
        expect(layerStyle({ style: { color: "#222222" } }).steps[0]?.color).toBe("#222222");
        // Same level: the step's own colour is the more precise one.
        profile({ style: { steps, color: "#222222" } });
        expect(layerStyle({}).steps[0]?.color).toBe("#111111");
    });

    it("a raw definition, not normalised, is read too", () => {
        const options: Record<string, unknown> = {};
        applyGeoJSONClusterOptions(
            options,
            { clustering: { enabled: true, style: { weight: 7 } } },
            "raw",
            LOG as never
        );
        expect(options.clusterStyle).toMatchObject({ weight: 7 });
    });

    it("does not change the style it overrides", () => {
        const below = defaultClusterStyle();
        resolveClusterStyle({ color: "#000000", weight: 1 }, below, "t");
        expect(below).toEqual(defaultClusterStyle());
    });
});

describe("a wrong value is said and left out", () => {
    it.each([
        ["fillOpacity", { fillOpacity: 2 }],
        ["blur", { blur: "soft" }],
        ["color", { color: "red" }],
        ["weight", { weight: -1 }],
        ["opacity", { opacity: Number.NaN }],
        ["label", { label: "big" }],
        ["label.color", { label: { color: "#12" } }],
        ["label.font.sizePt", { label: { font: { sizePt: 0 } } }],
        ["label.buffer.enabled", { label: { buffer: { enabled: 1 } } }],
        ["label.buffer.color", { label: { buffer: { color: 3 } } }],
        ["label.buffer.sizePx", { label: { buffer: { sizePx: 99 } } }],
    ])("%s", (key, declared) => {
        expect(resolveClusterStyle(declared, base, `bad ${key}`)).toEqual(base);
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn.mock.calls[0]?.[0]).toContain(`"${key}"`);
    });

    it.each([
        ["not a list", "x"],
        ["empty", []],
        ["not starting at 0", [{ from: 5, fillColor: "#ffffff", radius: 10 }]],
        [
            "unordered — the engine would refuse the expression",
            [
                { from: 0, fillColor: "#ffffff", radius: 10 },
                { from: 100, fillColor: "#ffffff", radius: 10 },
                { from: 100, fillColor: "#ffffff", radius: 10 },
            ],
        ],
        ["without a radius", [{ from: 0, fillColor: "#ffffff" }]],
        ["with a hole", [{ from: 0, fillColor: "#ffffff", radius: 10 }, null]],
    ])("steps %s", (name, steps) => {
        expect(resolveClusterStyle({ steps }, base, `steps ${name}`).steps).toEqual(base.steps);
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it("a wrong layer value falls back to the module's, not to the built-in one", () => {
        profile({ style: { weight: 9 } });
        expect(layerStyle({ style: { weight: "x" } }, "fallback").weight).toBe(9);
    });

    it("says it once, however many layers read the module", () => {
        profile({ style: { weight: "thick" } });
        getClusterConfig();
        getClusterConfig();
        expect(warn).toHaveBeenCalledTimes(1);
    });
});

describe("the slot a layer created without the loader reads", () => {
    it("is the built-in style without the capability, the profile's with it", () => {
        profile({ style: { weight: 9 } });
        expect(currentClusterStyle()).toEqual(base);
        CLUSTER_INSTALLER.registerGlobals?.({});
        expect(currentClusterStyle().weight).toBe(9);
        // Read at each creation: another profile is followed.
        profile({});
        expect(currentClusterStyle()).toEqual(base);
    });
});

describe("the demo profiles", () => {
    it.each(["tourism", "reunion-eclairage"])("%s declares the soft style, all valid", (id) => {
        const file = resolve(
            import.meta.dirname,
            `../../../../../profiles/${id}/config/plugins/cluster.json`
        );
        profile(JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>);
        const colours = ["step", ["get", "point_count"], "#b5d3d9", 100, "#8dbac6", 750, "#6fa3b3"];
        expect(toClusterCirclePaint(getClusterConfig().style)).toEqual({
            "circle-color": colours,
            "circle-radius": ["step", ["get", "point_count"], 15, 100, 20, 750, 27],
            "circle-opacity": 0.95,
            "circle-blur": 0.25,
            "circle-stroke-width": 9,
            "circle-stroke-color": colours,
            "circle-stroke-opacity": 0.5,
        });
        expect(warn).not.toHaveBeenCalled();
    });
});
