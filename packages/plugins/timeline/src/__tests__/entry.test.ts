/*!
 * @geoleaf-plugins/timeline — tests
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import { createFakeInterface } from "@geoleaf/build-config/vitest/fake-interface.mjs";

import { getPluginConfig } from "../config.js";
import { dateText } from "../date-text.js";
import type { EngineLayer } from "../engine.js";
import { drawAt, fadesOf, remaining } from "../fade.js";
import { LANGS } from "../lang/dictionaries.js";
import { buildPublicApi } from "../public-api.js";
import { startTimeline, stopTimeline } from "../timeline-api.js";
import { readTime } from "../time-value.js";
import { FakeMap, fakeHost, feature } from "./fake-map.js";

afterEach(() => {
    stopTimeline();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
});

const layer = (type: string, paint = {}, id = `l-${type}`): EngineLayer => ({
    id,
    type,
    source: "s",
    paint,
});

describe("what fades", () => {
    it("fades a number, a curve by zoom, and a value by feature through its layer opacity", () => {
        expect(fadesOf(layer("raster"))?.[0]).toMatchObject({
            property: "raster-opacity",
            level: 1,
        });
        expect(fadesOf(layer("circle", { "circle-opacity": 0.5 }))).toHaveLength(2);
        const byFeature = { "fill-opacity": ["get", "o"] };
        expect(fadesOf(layer("fill", byFeature))?.[0]?.property).toBe("fill-layer-opacity");
        expect(fadesOf(layer("circle", { "circle-opacity": ["get", "o"] }))).toBeNull();
    });

    it("leaves labels, volumes and touch targets alone", () => {
        expect(fadesOf(layer("symbol"))).toBeNull();
        expect(fadesOf(layer("fill-extrusion"))).toBeNull();
        expect(fadesOf(layer("line", {}, "gl-x-hit"))).toBeNull();
        expect(fadesOf(layer("symbol", {}, "gl-x-cluster-count"))).toHaveLength(2);
    });

    it("scales the outputs of a curve, not its zooms", () => {
        const map = new FakeMap();
        map.addSource("s", { type: "geojson" });
        const curve = ["interpolate", ["linear"], ["zoom"], 5, 0.2, 10, 0.8];
        map.addLayer(layer("line", { "line-opacity": curve }));
        const fades = fadesOf(layer("line", { "line-opacity": curve })) ?? [];
        for (const fade of fades) drawAt(map, fade, 0.5);
        expect(map.getPaintProperty("l-line", "line-opacity")).toEqual([
            "interpolate",
            ["linear"],
            ["zoom"],
            5,
            0.1,
            10,
            0.4,
        ]);
    });

    it("keeps a translucent layer even through the fade", () => {
        for (const share of [0, 0.3, 0.7, 1]) {
            const over = 1 - (1 - 0.6 * share) * (1 - 0.6 * remaining(share, 0.6, true));
            expect(over).toBeCloseTo(0.6, 6);
        }
        expect(remaining(0.5, 1, false)).toBeLessThan(1);
    });
});

describe("a layer whose features come after its announcement", () => {
    it("enters the timeline once they are there, without another event", async () => {
        vi.useFakeTimers();
        const time = { columns: { 1990: "f90", 2020: "f20" }, as: "forest" };
        const host = fakeHost({ layers: [{ id: "forest", time }] });
        startTimeline();
        host.addFeatures("forest", [feature({ f90: 1, f20: 2 })]);
        const entry = host.entries.get("forest");
        host.entries.delete("forest");
        const detail = { layerId: "forest" };
        document.dispatchEvent(new CustomEvent("geoleaf:layer:added", { detail }));
        expect(buildPublicApi().getState().count).toBe(0);
        if (entry) host.entries.set("forest", entry);
        await vi.advanceTimersByTimeAsync(300);
        expect(buildPublicApi().getState().count).toBe(2);
        vi.useRealTimers();
    });
});

describe("layers of images", () => {
    it("enter the timeline when the map says they are loaded: nothing announces them one by one", () => {
        const layers = [1950, 2000].map((from) => ({ id: `p${from}`, time: { from } }));
        const host = fakeHost({ layers });
        startTimeline();
        for (const { id } of layers) host.addImages(id, [`https://tiles.test/${id}`]);
        host.map.fire("geoleaf:geojson:deferred-layers-loaded", {});
        expect(buildPublicApi().getState().count).toBe(2);
        stopTimeline();
        host.map.fire("geoleaf:geojson:deferred-layers-loaded", {});
        expect(buildPublicApi().getState().count).toBe(0);
    });
});

describe("a basemap alone has dates", () => {
    it("gets its bar once the first basemap is there: nothing announces that one", async () => {
        const host = fakeHost({ basemaps: { sat: { time: { dates: ["2001", "2002"] } } } });
        startTimeline();
        host.showBasemap("sat");
        host.map.fire("sourcedata", { sourceId: "another" });
        await Promise.resolve();
        expect(buildPublicApi().getState().count).toBe(0);
        host.map.fire("sourcedata", { sourceId: "__geoleaf_basemap__" });
        await vi.waitFor(() => expect(buildPublicApi().getState().count).toBe(2));
        stopTimeline();
    });
});

describe("the configuration", () => {
    it("reads defaults, brings a number back into range, ignores a wrong type", () => {
        fakeHost({}, { stepSeconds: 900, fadeSeconds: "long", loop: true });
        expect(getPluginConfig()).toEqual({
            enabled: true,
            initialDate: "first",
            step: null,
            start: null,
            end: null,
            showSettings: false,
            showNow: true,
            stepSeconds: 60,
            fadeSeconds: 0.5,
            maxWaitSeconds: 10,
            loop: true,
        });
    });
});

describe("the words", () => {
    it("says the same things in every language", async () => {
        const files = await Promise.all(Object.values(LANGS).map((load) => load()));
        const keys = files.map((file) => Object.keys(file.default).join());
        expect(new Set(keys).size).toBe(1);
        expect(keys).toHaveLength(6);
    });

    it("writes a date at its own precision", () => {
        fakeHost({});
        const write = (text: string) =>
            dateText(readTime(text) ?? { start: 0, end: 0, precision: "year" });
        expect(write("1950")).toBe("1950");
        expect(write("2010-03")).toBe("mars 2010");
        expect(write("2010-03-05")).toBe("5 mars 2010");
        expect(write("2010-03-05T14:30Z")).toContain("14:30");
    });
});

describe("the bar", () => {
    const profile = { layers: [{ id: "f", time: { field: "date" } }] };
    let ui: ReturnType<typeof createFakeInterface>;
    const open = (settings = {}) => {
        const host = fakeHost(profile, { fadeSeconds: 0, ...settings });
        document.body.append(host.map.container);
        ui = createFakeInterface();
        Object.assign((globalThis as unknown as { GeoLeaf: object }).GeoLeaf, { UI: ui.UI });
        host.addFeatures(
            "f",
            ["2001", "2002", "2003"].map((date) => feature({ date }))
        );
        startTimeline();
        return host;
    };
    const one = <T extends Element>(selector: string): T => {
        const el = document.querySelector<T>(selector);
        if (!el) throw new Error(`no ${selector}`);
        return el;
    };
    const press = (action: string) => one<HTMLElement>(`[data-gl-timeline="${action}"]`).click();
    const shown = () => one(".gl-timeline__date").textContent;

    it("shows the date, goes to the next and stops at the ends", async () => {
        open();
        expect(shown()).toBe("2001");
        expect(one('[data-gl-timeline="previous"]').getAttribute("aria-disabled")).toBe("true");
        press("next");
        await vi.waitFor(() => expect(shown()).toBe("2002"));
        expect(one<HTMLInputElement>("input").getAttribute("aria-valuetext")).toBe("2002");
    });

    it("follows the cursor, and the map a moment later", async () => {
        const host = open();
        const cursor = one<HTMLInputElement>("input");
        cursor.value = "2";
        cursor.dispatchEvent(new Event("input"));
        expect(shown()).toBe("2003");
        await vi.waitFor(() => expect(JSON.stringify(host.filters.get("f"))).toContain('"2003"'));
    });

    it("plays, changes speed, and stops on a click on the map", () => {
        open();
        press("play");
        expect(buildPublicApi().getState().isPlaying).toBe(true);
        const speed = one<HTMLElement>(".gl-timeline__speed");
        const speeds = [1, 2, 3, 4, 5].map(() => {
            const shown = [buildPublicApi().getState().speed, speed.textContent];
            speed.click();
            return shown;
        });
        expect(speeds).toEqual([
            [1, "×1"],
            [2, "×2"],
            [3, "×3"],
            [4, "×4"],
            [1, "×1"],
        ]);
        document.dispatchEvent(new CustomEvent("geoleaf:feature:click"));
        expect(buildPublicApi().getState().isPlaying).toBe(false);
        press("play");
        press("play");
        expect(buildPublicApi().getState().isPlaying).toBe(false);
    });

    it("loops from a button, which the profile presses at first", () => {
        open({ loop: true });
        const pressed = () => one('[data-gl-timeline="loop"]').getAttribute("aria-pressed");
        expect(pressed()).toBe("true");
        press("loop");
        expect(pressed()).toBe("false");
        expect(buildPublicApi().getState().isLooping).toBe(false);
        buildPublicApi().setLoop(true);
        expect(pressed()).toBe("true");
    });

    it("keeps the scale to the profile, unless it lets the visitor change it", () => {
        open();
        expect(one<HTMLElement>('[data-gl-timeline="settings"]').hidden).toBe(true);
        press("settings");
        expect(ui.UI.getOpenPanel()).toBeNull();
    });

    it("marks the present, and says what is a forecast, unless the profile hides it", () => {
        vi.spyOn(Date, "now").mockReturnValue(Date.parse("2002-07-02T12:00:00Z"));
        open();
        const line = () => one<HTMLElement>(".gl-timeline__now");
        const track = one<HTMLElement>(".gl-timeline__track");
        expect(line().hidden).toBe(false);
        expect(Number(track.style.getPropertyValue("--gl-timeline-present"))).toBeCloseTo(0.75);
        expect(one(".gl-timeline__forecast").textContent).toBe("\u00a0");
        const cursor = one<HTMLInputElement>(".gl-timeline__cursor");
        cursor.value = "2";
        cursor.dispatchEvent(new Event("input"));
        expect(one(".gl-timeline__forecast").textContent).toBe("timeline.forecast");
        expect(cursor.getAttribute("aria-valuetext")).toBe("2003, timeline.forecast");
        stopTimeline();
        open({ showNow: false });
        expect(line().hidden).toBe(true);
        expect(document.querySelector(".gl-timeline__forecast")).toBeNull();
        vi.restoreAllMocks();
    });

    it("sets the scale and the period in the interface's panel, and says why it cannot", () => {
        open({ showSettings: true });
        press("settings");
        expect(ui.UI.getOpenPanel()).toBe("timeline-settings");
        const panel = one<HTMLElement>(".gl-timeline__panel");
        expect(ui.holder.contains(panel)).toBe(true);
        const scale = one<HTMLSelectElement>(".gl-timeline__panel select");
        const [start, end] = panel.querySelectorAll<HTMLInputElement>("input");
        if (!start || !end) throw new Error("no date field");
        expect([start.value, end.value]).toEqual(["2001-01-01", "2003-12-31"]);
        const fill = (field: HTMLInputElement | HTMLSelectElement, value: string) => {
            field.value = value;
            field.dispatchEvent(new Event("change"));
        };
        fill(scale, "P3M");
        expect(buildPublicApi().getState().count).toBe(12);
        fill(start, "2002-04-01");
        fill(end, "2002-12-31");
        expect(buildPublicApi().getDates()).toEqual(["2002-04", "2002-07", "2002-10"]);
        fill(end, "2001-01-01");
        const refusal = one<HTMLElement>(".gl-timeline__refusal");
        expect([refusal.hidden, refusal.textContent]).toEqual([false, "timeline.refused.reversed"]);
        expect(buildPublicApi().getAxis()).toEqual({
            step: "P3M",
            start: "2002-04-01",
            end: "2002-12-31",
        });
        one<HTMLElement>(".gl-timeline__reset").click();
        expect(refusal.hidden).toBe(true);
        expect(buildPublicApi().getDates()).toEqual(["2001", "2002", "2003"]);
        expect(buildPublicApi().setAxis({ step: "P1Y", end: "2002" })).toBe(true);
        expect(buildPublicApi().setAxis({ step: "yearly" })).toBe(false);
        expect(buildPublicApi().getState().count).toBe(2);
    });

    it("says every change of date, and nothing twice", async () => {
        const heard: unknown[] = [];
        const listen = (event: Event) => heard.push((event as CustomEvent).detail);
        document.addEventListener("geoleaf:timeline:change", listen);
        open();
        const api = buildPublicApi();
        expect(api.getDates()).toEqual(["2001", "2002", "2003"]);
        expect(await api.goTo("2003")).toBe(true);
        expect(await api.goTo("someday")).toBe(false);
        document.removeEventListener("geoleaf:timeline:change", listen);
        expect(heard).toEqual([
            { date: "2001", index: 0, count: 3, isPlaying: false },
            { date: "2003", index: 2, count: 3, isPlaying: false },
        ]);
    });

    it("stays when a theme hides the layers and shows them again", async () => {
        const host = open();
        const heard: unknown[] = [];
        const listen = (event: Event) => heard.push((event as CustomEvent).detail);
        document.addEventListener("geoleaf:timeline:change", listen);
        const bar = one(".gl-timeline");
        const entry = host.entries.get("f");
        for (const isOn of [false, true]) {
            if (entry) entry.isOn = isOn;
            document.dispatchEvent(new CustomEvent("geoleaf:geojson:visibility-changed"));
        }
        await new Promise((resolve) => setTimeout(resolve, 400));
        document.removeEventListener("geoleaf:timeline:change", listen);
        expect(one(".gl-timeline")).toBe(bar);
        expect(heard).toEqual([]);
    });

    it("leaves with the last dated layer, and gives the band back", async () => {
        const host = open();
        expect(ui.band()).toBe("timeline");
        const entry = host.entries.get("f");
        if (entry) entry.isOn = false;
        document.dispatchEvent(new CustomEvent("geoleaf:geojson:visibility-changed"));
        await vi.waitFor(() => expect(document.querySelector(".gl-timeline")).toBeNull());
        expect(ui.band()).toBeNull();
        expect(buildPublicApi().play()).toBe(false);
    });
});
