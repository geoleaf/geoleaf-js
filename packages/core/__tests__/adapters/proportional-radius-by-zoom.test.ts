/**
 * Proportional circles whose size follows the zoom (`radiusByZoom`): the map interpolates the
 * largest radius between the declared steps and holds it beyond them; the legend draws its
 * circles at the map's zoom, and redraws them at the end of a zoom. A block without the key
 * draws as before, at every zoom.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createExpression } from "@maplibre/maplibre-gl-style-spec";
import { proportionalCirclePaint } from "../../src/adapters/maplibre/maplibre-style-converter.js";
import { maxRadiusAtZoom } from "../../src/utils/general/proportional-radius.js";
import { withStyleProportional } from "../../src/kernel/geojson/loader/style-proportional.js";
import {
    proportionalLegendSection,
    rescaleProportionalLegend,
} from "../../src/capabilities/legend/legend-proportional.js";
import type { ResolvedProportional } from "../../src/contracts/map-adapter.types.js";
import type { LegendData } from "../../src/capabilities/legend/types.js";
import { Legend } from "../../src/capabilities/legend/legend.js";
import { LegendGenerator } from "../../src/capabilities/legend/legend-generator.js";
import { recordResolvedProportional } from "../../src/kernel/shared/proportional-slot.js";
import { rememberLegendEntry } from "../../src/capabilities/legend/legend-open-entries.js";

// `circle-radius` is interpolated in MapLibre's style spec: the zoom may head the expression.
const RADIUS_SPEC = {
    type: "number",
    "property-type": "data-driven",
    expression: { interpolated: true, parameters: ["zoom", "feature"] },
} as never;

const STEPS = [
    { zoom: 6, maxRadius: 8 },
    { zoom: 10, maxRadius: 32 },
];
const STYLE: ResolvedProportional = {
    field: "pop",
    maxRadius: 30,
    maxValue: 400,
    radiusByZoom: STEPS,
};

/** The radius the map draws for `value` at `zoom`. */
function radiusOnMap(p: ResolvedProportional, value: number, zoom: number): number {
    const parsed = createExpression(proportionalCirclePaint(p)["circle-radius"], RADIUS_SPEC);
    if (parsed.result !== "success") throw new Error(JSON.stringify(parsed.value));
    return parsed.value.evaluate({ zoom }, {
        type: "Point",
        properties: { [p.field]: value },
    } as never) as number;
}

describe("maxRadiusAtZoom", () => {
    it("is maxRadius at every zoom without radiusByZoom", () => {
        expect(maxRadiusAtZoom({ maxRadius: 30 }, 3)).toBe(30);
        expect(maxRadiusAtZoom({ maxRadius: 30 }, 14)).toBe(30);
    });

    it("interpolates linearly between two steps and holds beyond them", () => {
        expect(maxRadiusAtZoom(STYLE, 8)).toBeCloseTo(20);
        expect(maxRadiusAtZoom(STYLE, 2)).toBe(8);
        expect(maxRadiusAtZoom(STYLE, 18)).toBe(32);
    });

    it("takes the first step when the zoom is unknown", () => {
        expect(maxRadiusAtZoom(STYLE, undefined)).toBe(8);
        expect(maxRadiusAtZoom(STYLE, Number.NaN)).toBe(8);
    });
});

describe("the map's radius follows the zoom", () => {
    it("draws the largest value at the step's radius, and between steps the interpolation", () => {
        expect(radiusOnMap(STYLE, 400, 6)).toBeCloseTo(8);
        expect(radiusOnMap(STYLE, 400, 8)).toBeCloseTo(20);
        expect(radiusOnMap(STYLE, 400, 12)).toBeCloseTo(32);
        // The area still follows the value: a quarter of the value, half the radius.
        expect(radiusOnMap(STYLE, 100, 10)).toBeCloseTo(16);
    });

    it("leaves a block without radiusByZoom the same at every zoom", () => {
        const fixed: ResolvedProportional = { field: "pop", maxRadius: 30, maxValue: 400 };
        expect(radiusOnMap(fixed, 400, 4)).toBeCloseTo(30);
        expect(radiusOnMap(fixed, 400, 14)).toBeCloseTo(30);
    });

    it("keeps minRadius under every step", () => {
        expect(radiusOnMap({ ...STYLE, minRadius: 3 }, 1, 6)).toBeCloseTo(3);
    });
});

describe("radiusByZoom is checked where the style meets its data", () => {
    const FEATURES = [{ properties: { pop: 400 } }];
    // An invalid block is not resolved: the document comes back as read, with no `maxValue`.
    const resolvedOf = (block: Record<string, unknown>) => {
        const drawn = withStyleProportional("l", { proportional: block }, { features: FEATURES })
            ?.proportional as (ResolvedProportional & Record<string, unknown>) | undefined;
        return drawn && typeof drawn.maxValue === "number" ? drawn : null;
    };

    it("keeps two to eight steps with increasing zooms", () => {
        expect(
            resolvedOf({ field: "pop", maxRadius: 30, radiusByZoom: STEPS })?.radiusByZoom
        ).toEqual(STEPS);
    });

    it.each([
        ["one step", [{ zoom: 6, maxRadius: 8 }]],
        ["zooms not increasing", [STEPS[1], STEPS[0]]],
        ["two steps at the same zoom", [STEPS[0], { zoom: 6, maxRadius: 20 }]],
        ["a radius out of bounds", [STEPS[0], { zoom: 10, maxRadius: 200 }]],
        ["a zoom out of bounds", [STEPS[0], { zoom: 30, maxRadius: 20 }]],
        ["nine steps", Array.from({ length: 9 }, (_, i) => ({ zoom: i, maxRadius: 10 }))],
        ["not a list", { zoom: 6, maxRadius: 8 }],
    ])("refuses %s — the block is left unresolved, as any invalid one", (_label, steps) => {
        expect(resolvedOf({ field: "pop", maxRadius: 30, radiusByZoom: steps })).toBeNull();
    });

    it("refuses a minRadius above the smallest step", () => {
        expect(
            resolvedOf({ field: "pop", maxRadius: 30, minRadius: 10, radiusByZoom: STEPS })
        ).toBeNull();
    });
});

describe("the legend draws its circles at the map's zoom", () => {
    const circlesOf = (data: { items: { symbol: Record<string, unknown> }[] } | null) =>
        data?.items[0]?.symbol.circles as { value: number; radius: number }[];

    it("draws the circles at the given zoom", () => {
        const at8 = circlesOf(proportionalLegendSection(STYLE, 8));
        expect(at8[0]?.value).toBe(200);
        expect(at8[0]?.radius).toBeCloseTo(20 * Math.sqrt(200 / 400));
    });

    it("redraws them at the end of a zoom, and says so", () => {
        const section = proportionalLegendSection(STYLE, 6)!;
        const legend: LegendData = {
            version: "1",
            title: "",
            description: "",
            sections: [section],
        };
        expect(rescaleProportionalLegend(legend, 10)).toBe(true);
        expect(circlesOf(section)[0]?.radius).toBeCloseTo(32 * Math.sqrt(200 / 400));
        // Same zoom again: nothing moves, nothing to redraw.
        expect(rescaleProportionalLegend(legend, 10)).toBe(false);
    });

    it("leaves a legend without radiusByZoom alone", () => {
        const fixed: ResolvedProportional = { field: "pop", maxRadius: 30, maxValue: 400 };
        const section = proportionalLegendSection(fixed, 6)!;
        const legend: LegendData = {
            version: "1",
            title: "",
            description: "",
            sections: [section],
        };
        expect(section.items[0]?.symbol.zoomScale).toBeUndefined();
        expect(rescaleProportionalLegend(legend, 14)).toBe(false);
        expect(circlesOf(section)[0]?.radius).toBeCloseTo(30 * Math.sqrt(200 / 400));
    });
});

describe("the mounted legend follows the map's zoom", () => {
    const DECLARED = { field: "pop", maxRadius: 30, radiusByZoom: STEPS };
    const originalFetch = globalThis.fetch;

    afterEach(() => {
        globalThis.fetch = originalFetch;
        Legend._reset();
    });

    it("redraws its circles at the end of a zoom, and lets go of the map on reset", async () => {
        const handlers = new Map<string, () => void>();
        let zoom = 6;
        const map = {
            getContainer: () => document.body,
            addControl: () => {},
            getZoom: () => zoom,
            on: (event: string, handler: () => void) => handlers.set(event, handler),
            off: vi.fn((event: string) => handlers.delete(event)),
        };
        const g = globalThis as unknown as { GeoLeaf?: Record<string, unknown> };
        g.GeoLeaf ??= {};
        g.GeoLeaf._LegendGenerator = LegendGenerator;
        globalThis.fetch = vi.fn(async () => ({
            ok: true,
            json: async () => ({ style: { fillColor: "#eee" }, proportional: DECLARED }),
        })) as never;
        recordResolvedProportional("pop", { ...DECLARED }, { ...DECLARED, maxValue: 400 });

        Legend._reset();
        Legend.init(map as never);
        Legend.getAllLayers().set("pop", {
            label: "pop",
            visible: true,
            geometryType: "polygon",
            order: 1,
        } as never);
        Legend.loadLayerLegend("pop", "count", {
            id: "pop",
            styles: { directory: "styles", default: "count.json" },
        } as never);

        const largest = () => {
            const data = Legend.getAllLayers().get("pop")?.legendData as LegendData | undefined;
            const item = data?.sections
                .flatMap((s) => s.items)
                .find((i) => i.symbol.type === "proportional");
            return (item?.symbol.circles as { radius: number }[] | undefined)?.[0]?.radius;
        };
        await vi.waitFor(() => expect(largest()).toBeDefined());
        expect(largest()).toBeCloseTo(8 * Math.sqrt(200 / 400));

        zoom = 10;
        handlers.get("zoomend")?.();
        expect(largest()).toBeCloseTo(32 * Math.sqrt(200 / 400));

        Legend._reset();
        expect(map.off).toHaveBeenCalledWith("zoomend", expect.any(Function));
        expect(handlers.has("zoomend")).toBe(false);
    });

    it("keeps folded, across the rebuild a zoom causes, the entry the user folded", async () => {
        const handlers = new Map<string, () => void>();
        let zoom = 6;
        const map = {
            getContainer: () => document.body,
            addControl: () => {},
            getZoom: () => zoom,
            on: (event: string, handler: () => void) => handlers.set(event, handler),
            off: (event: string) => handlers.delete(event),
        };
        const listed = vi.fn();
        const g = globalThis as unknown as { GeoLeaf?: Record<string, unknown> };
        g.GeoLeaf ??= {};
        g.GeoLeaf._LegendGenerator = LegendGenerator;
        g.GeoLeaf._LegendControl = {
            create: () => ({
                _container: document.createElement("div"),
                hide: () => {},
                addTo: () => {},
                remove: () => {},
                updateMultiLayerContent: listed,
            }),
        };
        globalThis.fetch = vi.fn(async () => ({
            ok: true,
            json: async () => ({ style: { fillColor: "#eee" }, proportional: DECLARED }),
        })) as never;
        recordResolvedProportional("pop", { ...DECLARED }, { ...DECLARED, maxValue: 400 });

        Legend._reset();
        Legend.init(map as never);
        Legend.getAllLayers().set("pop", {
            label: "pop",
            visible: true,
            geometryType: "polygon",
            order: 1,
        } as never);
        Legend.loadLayerLegend("pop", "count", {
            id: "pop",
            styles: { directory: "styles", default: "count.json" },
        } as never);
        const entry = () =>
            (
                listed.mock.calls.at(-1)?.[0] as
                    { layerId: string; collapsed: boolean }[] | undefined
            )?.find((e) => e.layerId === "pop");
        await vi.waitFor(() => expect(entry()).toBeDefined());
        expect(entry()?.collapsed).toBe(false); // the only entry is drawn open

        rememberLegendEntry("pop", false);
        const before = listed.mock.calls.length;
        zoom = 10;
        handlers.get("zoomend")?.();
        await vi.waitFor(() => expect(listed.mock.calls.length).toBeGreaterThan(before));
        expect(entry()?.collapsed).toBe(true);

        Legend._reset();
        delete g.GeoLeaf._LegendControl;
    });
});
