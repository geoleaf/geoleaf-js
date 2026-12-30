/**
 * A basemap whose address holds `{time}`: drawn at its first declared date, kept as declared for the
 * timeline plugin, which asks for the source of any registered basemap without drawing it.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { atFirstDate, definitionAtFirstDate } from "../../src/kernel/basemaps/dated-address.js";
import {
    getBaseLayers,
    registerBaseLayer,
    resolveSource,
} from "../../src/kernel/basemaps/registry.js";
import { resolveStyleClasses } from "../../src/capabilities/join/classes-entry.js";
import { applyLoadedStyleClasses } from "../../src/kernel/geojson/loader/style-classes.js";
import { datedFields } from "../../src/kernel/shared/dated-fields.js";

const URL = "https://t.example.test/{time}/{z}/{x}/{y}.png";

afterEach(() => vi.useRealTimers());

describe("an address that holds a date", () => {
    it("names the first date of a list or of a step", () => {
        expect(atFirstDate(URL, { dates: [1990, "2000"] })).toContain("/1990/{z}");
        expect(atFirstDate("https://t.test/%7Btime%7D", { dates: { from: "2001-05" } })).toBe(
            "https://t.test/2001-05"
        );
    });

    it("is left alone without a date to put there", () => {
        expect(atFirstDate(URL, undefined)).toBe(URL);
        expect(atFirstDate(URL, { from: "1950" })).toBe(URL);
    });

    it("never holds the word now: the date it stands for, or no date", () => {
        vi.useFakeTimers({ now: Date.parse("2026-12-27T22:10:00Z") });
        const from = { from: "now+PT6H", to: "now+P5D", step: "PT6H" };
        expect(atFirstDate(URL, { dates: from })).toContain("/2026-12-28T00%3A00%3A00Z/");
        expect(atFirstDate(URL, { dates: ["now-P7D"] })).toContain("/2026-12-20/");
        expect(atFirstDate(URL, { dates: ["now-7D"] })).toBe(URL);
    });

    it("is looked for in every place a basemap writes one", () => {
        const drawn = definitionAtFirstDate({
            id: "b",
            label: "B",
            url: URL,
            tiles: [URL],
            wms: { url: "https://w.test/{time}", layers: "a" },
            imageSource: { url: "https://i.test/{time}.png", coordinates: [] },
            time: { dates: ["1990"] },
        } as never);
        expect(JSON.stringify(drawn)).not.toContain("{time}");
    });
});

describe("the source of a registered basemap", () => {
    it("is the one declared, while the map draws the first date", async () => {
        registerBaseLayer("dated", {
            id: "dated",
            label: "D",
            url: URL,
            time: { dates: ["1990", "2000"] },
        } as never);
        expect(JSON.stringify(getBaseLayers()["dated"]?.definition)).toContain("/1990/");
        expect(await resolveSource("dated")).toMatchObject({ type: "raster", tiles: [URL] });
    });

    it("is null for an unknown key and a vector style", async () => {
        registerBaseLayer("vector", {
            id: "vector",
            label: "V",
            type: "maplibre",
            style: "https://s.example.test/style.json",
        } as never);
        expect(await resolveSource("vector")).toBeNull();
        expect(await resolveSource("nowhere")).toBeNull();
    });
});

describe("a value with one column per date", () => {
    const def = { time: { as: "forest", columns: { 1990: "f90", 2020: "f20" } } };
    const features = [
        { properties: { f90: 0, f20: 40, forest: 0 } },
        { properties: { f90: 10, f20: 100, forest: 10 } },
    ];

    it("reads every column under the shared name, and any other property as itself", () => {
        expect(datedFields("forest", def)).toEqual(["f90", "f20"]);
        expect(datedFields("area", def)).toEqual(["area"]);
        expect(datedFields("forest", { time: { as: "forest", columns: {} } })).toEqual(["forest"]);
        expect(datedFields("forest", null)).toEqual(["forest"]);
    });

    it("is classified on every date, so that a colour keeps its meaning", () => {
        const classes = {
            field: "forest",
            method: "equal",
            count: 2,
            colors: ["#ffffff", "#000000"],
        };
        const bounds = (d?: Record<string, unknown>) =>
            JSON.stringify(resolveStyleClasses("l", classes, features, d)?.rules);
        expect(bounds(def)).toContain("50");
        expect(bounds()).not.toContain("50");
    });

    it("is sized on every date", async () => {
        const drawn = await applyLoadedStyleClasses(
            def,
            { style: {}, proportional: { field: "forest", maxRadius: 30 } },
            features,
            "l"
        );
        expect(JSON.stringify(drawn)).toContain('"maxValue":100');
    });
});
