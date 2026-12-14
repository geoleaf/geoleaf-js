/**
 * `cornerRadius` — the flat style key translated into MapLibre's
 * `fill-rounded-corner-distance`.
 *
 * The engine evaluates that property once per layer (`data-constant`): a per-feature `case`
 * on it gets the whole layer refused. So a style rule cannot vary it — the default style's
 * value is kept, and a warning names the layer.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/utils/log/index.js", () => ({
    Log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import { Log } from "../../src/utils/log/index.js";
import {
    styleRulesToPaint,
    toFillPaint,
} from "../../src/adapters/maplibre/maplibre-style-converter.js";
import type { GeoJSONStyleRule } from "../../src/kernel/geojson/geojson-types.js";

const PROP = "fill-rounded-corner-distance";

const parkRule = (style: Record<string, unknown>): GeoJSONStyleRule =>
    ({ when: { field: "type", operator: "==", value: "park" }, style }) as GeoJSONStyleRule;

beforeEach(() => {
    vi.mocked(Log.warn).mockClear();
});

describe("toFillPaint — cornerRadius", () => {
    it("translates cornerRadius, in metres, into fill-rounded-corner-distance", () => {
        expect(toFillPaint({ cornerRadius: 25 })[PROP]).toBe(25);
    });

    it("emits nothing for an absent or zero radius: the engine's sharp corners stay", () => {
        expect(PROP in toFillPaint({})).toBe(false);
        expect(PROP in toFillPaint({ cornerRadius: 0 })).toBe(false);
    });

    it("lets a native paint entry win over the flat key", () => {
        expect(toFillPaint({ cornerRadius: 25, paint: { [PROP]: 5 } })[PROP]).toBe(5);
    });

    it("lets an expressionPaint entry win last", () => {
        const zoomed = ["interpolate", ["linear"], ["zoom"], 10, 0, 16, 40];
        const paint = toFillPaint({
            cornerRadius: 25,
            paint: { [PROP]: 5 },
            expressionPaint: { [PROP]: zoomed },
        });
        expect(paint[PROP]).toEqual(zoomed);
    });
});

describe("styleRulesToPaint — cornerRadius is one value per layer", () => {
    it("carries the default style's radius through a rule that does not touch it", () => {
        const paint = styleRulesToPaint(
            [parkRule({ fillColor: "#00ff00" })],
            { fillColor: "#aaaaaa", cornerRadius: 25 },
            "fill",
            "parks"
        );
        expect(paint[PROP]).toBe(25);
        expect(Log.warn).not.toHaveBeenCalled();
    });

    it("keeps the default style's radius when a rule declares another, and warns", () => {
        const paint = styleRulesToPaint(
            [parkRule({ cornerRadius: 80 })],
            { fillColor: "#aaaaaa", cornerRadius: 25 },
            "fill",
            "parks"
        );
        // Never a `case`: the engine would refuse the layer.
        expect(paint[PROP]).toBe(25);
        expect(Log.warn).toHaveBeenCalledTimes(1);
        expect(vi.mocked(Log.warn).mock.calls[0]).toContain("parks");
        expect(vi.mocked(Log.warn).mock.calls[0]).toContain(PROP);
    });

    it("writes no radius at all when only a rule declares one", () => {
        const paint = styleRulesToPaint(
            [parkRule({ cornerRadius: 80 })],
            { fillColor: "#aaaaaa" },
            "fill",
            "parks"
        );
        expect(PROP in paint).toBe(false);
        expect(Log.warn).toHaveBeenCalledTimes(1);
    });

    it("produces a paint the style specification accepts", () => {
        const paint = styleRulesToPaint(
            [parkRule({ fillColor: "#00ff00", cornerRadius: 80 })],
            { fillColor: "#aaaaaa", cornerRadius: 25 },
            "fill",
            "parks"
        );
        const style = {
            version: 8,
            sources: { s: { type: "geojson", data: { type: "FeatureCollection", features: [] } } },
            layers: [{ id: "parks-fill", type: "fill", source: "s", paint }],
        };
        expect(validateStyleMin(style as never).map((e) => e.message)).toEqual([]);
    });

    it("still builds a case for a property the engine evaluates per feature", () => {
        const paint = styleRulesToPaint(
            [parkRule({ fillColor: "#00ff00", cornerRadius: 80 })],
            { fillColor: "#aaaaaa", cornerRadius: 25 },
            "fill",
            "parks"
        );
        expect(Array.isArray(paint["fill-color"])).toBe(true);
        expect((paint["fill-color"] as unknown[])[0]).toBe("case");
    });
});
