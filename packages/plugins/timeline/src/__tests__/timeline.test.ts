/*!
 * @geoleaf-plugins/timeline — tests
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { isFeatureShown, readFeatureDates } from "../feature-dates.js";
import { readDeclaration } from "../declaration.js";
import { engineMap } from "../host.js";
import { addressAt } from "../image-address.js";
import { writtenAt } from "../time-value.js";
import { Timeline, type TimelineState } from "../timeline.js";
import { readTime } from "../time-value.js";
import { fakeHost, feature, type FakeMap } from "./fake-map.js";

let timeline: Timeline;
let last: TimelineState;
const missing: string[] = [];

function start(profile: Record<string, unknown>, settings = {}) {
    const host = fakeHost(profile, { fadeSeconds: 0, ...settings });
    missing.length = 0;
    timeline = new Timeline(
        (state) => {
            last = state;
        },
        (id, step) => missing.push(`${id} ${writtenAt(step)}`)
    );
    return host;
}

const planeIds = (map: FakeMap): string[] =>
    map.getLayersOrder().filter((id) => id.startsWith("gl-timeline-"));
const sourceOf = (map: FakeMap, id: string) => map.sources.get(id) ?? {};

beforeEach(() => {
    vi.useFakeTimers({
        toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "performance"],
    });
});

afterEach(() => {
    timeline.close();
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

const FIRES = [
    feature({ id: 1, date: "2010" }),
    feature({ id: 2, date: "2010" }),
    feature({ id: 3, date: "2012" }),
];
const fireProfile = { layers: [{ id: "fires", time: { field: "date" } }] };

describe("features by date", () => {
    it("shows the features of the first date, and those of the next after a change", async () => {
        const host = start(fireProfile);
        host.addFeatures("fires", FIRES);
        timeline.sync();
        expect(last.steps).toHaveLength(2);
        expect(host.filters.get("fires")).toEqual([
            "match",
            ["to-string", ["get", "date"]],
            ["2010"],
            true,
            false,
        ]);
        const move = timeline.goTo(1);
        expect(planeIds(host.map)).toHaveLength(1);
        await vi.runAllTimersAsync();
        expect(await move).toBe(true);
        expect(last.index).toBe(1);
        expect(JSON.stringify(host.filters.get("fires"))).toContain("2012");
        expect(planeIds(host.map)).toEqual([]);
        expect(host.map.getPaintProperty("gl-fires-fill", "fill-opacity")).toBeUndefined();
    });

    it("draws the next date over the layer, and keeps the user's filter there", async () => {
        const host = start(fireProfile);
        host.addFeatures("fires", FIRES, { "fill-opacity": 0.6 });
        timeline.sync();
        const mine = host.filters.get("fires");
        host.map.setFilter("gl-fires-fill", ["all", ["==", ["get", "kind"], "a"], mine]);
        const move = timeline.goTo(1);
        const [id = ""] = planeIds(host.map);
        const copy = host.map.getLayer(id)?.serialize();
        expect(host.map.getLayersOrder()).toEqual(["gl-fires-fill", id]);
        expect(copy?.paint?.["fill-opacity"]).toBeLessThan(0.001);
        expect(JSON.stringify(copy?.filter)).toContain('["get","kind"]');
        expect(JSON.stringify(copy?.filter)).toContain("2012");
        expect(JSON.stringify(copy?.filter)).not.toContain("2010");
        await vi.runAllTimersAsync();
        await move;
        expect(host.map.getPaintProperty("gl-fires-fill", "fill-opacity")).toBe(0.6);
    });

    it("says how many features have no readable date, once", () => {
        const host = start(fireProfile);
        host.addFeatures("fires", [...FIRES, feature({ id: 4, date: "12/03/2010" })]);
        timeline.sync();
        timeline.sync(true);
        expect(host.warnings).toEqual([
            '[GeoLeaf.Timeline] "fires": 1 feature(s) not shown: "date" reads "12/03/2010"',
        ]);
    });

    it("a date that cannot be turned into text stops neither its layer nor the others", () => {
        const host = start({
            layers: ["fires", "floods"].map((id) => ({ id, time: { field: "date" } })),
        });
        host.addFeatures("fires", [
            ...FIRES,
            feature({ id: 4, date: { toString: 1, valueOf: 1 } } as never),
        ]);
        host.addFeatures("floods", [feature({ id: 5, date: "2011" })]);
        timeline.sync();
        expect(last.steps).toHaveLength(3);
        expect(host.warnings).toEqual([
            expect.stringContaining('"fires": 1 feature(s) not shown: "date" reads') as string,
        ]);
    });

    it("feeds a clustered source its features, so that the counts are right", async () => {
        const host = start(fireProfile);
        host.addFeatures("fires", FIRES);
        host.map.sources.set("gl-src-fires", {
            ...sourceOf(host.map, "gl-src-fires"),
            cluster: true,
        });
        timeline.sync();
        const fed = () =>
            (sourceOf(host.map, "gl-src-fires")["data"] as GeoJSON.FeatureCollection).features;
        expect(fed().map((f) => f.properties?.["id"])).toEqual([1, 2]);
        expect(host.filters.size).toBe(0);
        const move = timeline.goTo(1);
        await vi.runAllTimersAsync();
        await move;
        expect(fed().map((f) => f.properties?.["id"])).toEqual([3]);
        // The core feeds the source again: a filter of the user's took the third one out.
        host.map.getSource("gl-src-fires")?.setData?.({
            type: "FeatureCollection",
            features: FIRES.slice(0, 2),
        });
        timeline.sync(true);
        expect(fed()).toEqual([]);
        timeline.scrubTo(0);
        expect(fed()).toHaveLength(2);
        timeline.close();
        expect(fed()).toHaveLength(2);
    });

    it("asks tiles for their dates, and compares them in the filter", () => {
        const host = start({
            layers: [
                { id: "a", time: { field: "date" } },
                { id: "b", time: { field: "date", dates: ["2010", "2011"] } },
            ],
        });
        for (const id of ["a", "b"]) {
            host.addFeatures(id, []);
            host.entries.set(id, { subIds: [`gl-${id}-fill`], isVectorTile: true, isOn: true });
        }
        timeline.sync();
        expect(host.warnings[0]).toContain("time.dates is missing");
        expect(last.steps).toHaveLength(2);
        expect(JSON.stringify(host.filters.get("b"))).toContain('"<"');
    });
});

describe("the scale and the period", () => {
    it("cuts the axis as the profile says, then as the reader asks, and gives it back", () => {
        const host = start(fireProfile, { step: "P1Y", start: "2009" });
        host.addFeatures("fires", FIRES);
        timeline.sync();
        expect(last.steps.map(writtenAt)).toEqual(["2009", "2010", "2011", "2012"]);
        timeline.scrubTo(3);
        expect(timeline.setAxis({ step: "P6M", start: "2012" })).toBeNull();
        expect(last.steps.map(writtenAt)).toEqual(["2012-01", "2012-07"]);
        expect(last.index).toBe(0);
        timeline.setAxis({ step: null, start: null });
        expect(last.steps.map(writtenAt)).toEqual(["2010", "2012"]);
        // The date shown is kept when it is still there.
        expect(last.index).toBe(1);
        timeline.resetAxis();
        expect(last.axis).toEqual({ step: "P1Y", start: "2009", end: null });
    });

    it("refuses what cannot be, and changes nothing", () => {
        const host = start(fireProfile);
        host.addFeatures("fires", FIRES);
        timeline.sync();
        const before = last;
        expect(timeline.setAxis({ start: "2030" })).toBe("outside");
        expect(timeline.setAxis({ start: "2012", end: "2010" })).toBe("reversed");
        expect(timeline.setAxis({ start: "0002-01-01", step: "P1D" })).toBe("too-many");
        expect(timeline.setAxis({ start: "12/03/2010" })).toBe("bad-bound");
        expect(timeline.setAxis({ step: "1 month" })).toBe("bad-step");
        expect(last).toBe(before);
    });

    it("shows every date when the profile's bounds hold none, and says so", () => {
        const host = start(fireProfile, { start: "2030", end: "soon" });
        host.addFeatures("fires", FIRES);
        timeline.sync();
        expect(last.steps).toHaveLength(2);
        expect(host.warnings.join("\n")).toMatch(/end": is not a date[\s\S]*every date is shown/);
    });
});

describe("a layer for one period", () => {
    const profile = {
        layers: [
            { id: "old", data: { raster: {} }, time: { from: "1950" } },
            { id: "new", data: { raster: {} }, time: { from: "2000" } },
            { id: "plan", time: { from: "2000", to: "2005" } },
        ],
    };

    it("mutes an image layer before it is loaded, then outside its period", async () => {
        const host = start(profile);
        timeline.sync();
        expect(host.muted.get("old")).toBe(true);
        host.addImages("old", ["o"]);
        host.addImages("new", ["n"]);
        host.addFeatures("plan", FIRES);
        timeline.sync();
        expect(host.muted.get("old")).toBe(false);
        expect(host.muted.get("new")).toBe(true);
        expect(host.filters.get("plan")).toEqual(["==", ["literal", 0], 1]);
        expect([...host.unlisted]).toEqual(["new", "plan"]);
        const move = timeline.goTo(1);
        expect(planeIds(host.map)).toHaveLength(2);
        const layout = host.map.getLayer(planeIds(host.map)[0] ?? "")?.serialize().layout;
        expect(layout?.["visibility"]).toBe("visible");
        await vi.runAllTimersAsync();
        await move;
        expect([host.muted.get("old"), host.muted.get("new")]).toEqual([true, false]);
        expect(host.filters.get("plan")).toBeNull();
        expect([...host.unlisted]).toEqual(["old"]);
        timeline.close();
        expect(host.unlisted.size).toBe(0);
        expect(host.muted.get("old")).toBe(false);
    });
});

describe("one column per date", () => {
    const profile = {
        layers: [{ id: "forest", time: { as: "forest", columns: { 1990: "f90", 2020: "f20" } } }],
    };

    const open = () => {
        const host = start(profile);
        const paint = { "fill-color": ["step", ["get", "forest"], "#fff", 20, "#0a0"] };
        host.addFeatures("forest", [feature({ id: 1, f90: 10, f20: 30 })], paint);
        timeline.sync();
        return host;
    };
    const colour = (map: FakeMap) =>
        JSON.stringify(map.getPaintProperty("gl-forest-fill", "fill-color"));

    it("tells the style which column to read, and writes the value once the date rests", async () => {
        const host = open();
        const value = () => host.entries.get("forest")?.features?.[0]?.properties?.["forest"];
        expect(colour(host.map)).toContain('["get","f90"]');
        expect(value()).toBeUndefined();
        await vi.runAllTimersAsync();
        expect(value()).toBe(10);
        const move = timeline.goTo(1);
        const copy = host.map.getLayer(planeIds(host.map)[0] ?? "")?.serialize();
        expect(copy?.paint?.["fill-color"]).toEqual(["step", ["get", "f20"], "#fff", 20, "#0a0"]);
        await vi.advanceTimersByTimeAsync(200);
        await move;
        expect(colour(host.map)).toContain('["get","f20"]');
        expect(value()).toBe(10);
        await vi.runAllTimersAsync();
        expect(value()).toBe(30);
        expect(host.updateLayerData).toHaveBeenCalledTimes(2);
        timeline.close();
        expect(colour(host.map)).toContain('["get","forest"]');
    });

    it("leaves alone, and draws once, what is the same at every date", async () => {
        const host = open();
        const outline = { id: "gl-forest-line", type: "line", source: "gl-src-forest" };
        host.map.addLayer({ ...outline, paint: { "line-color": "#fff" } });
        host.entries.get("forest")?.subIds.push(outline.id);
        const move = timeline.goTo(1);
        const order = host.map.getLayersOrder();
        expect(order).toHaveLength(3);
        expect(order[0]).toBe("gl-forest-fill");
        expect(order[2]).toBe("gl-forest-line");
        await vi.advanceTimersByTimeAsync(200);
        await move;
        expect(host.map.getPaintProperty("gl-forest-line", "line-opacity")).toBeUndefined();
    });

    it("sends no data while it plays", async () => {
        const host = open();
        await vi.runAllTimersAsync();
        host.updateLayerData.mockClear();
        timeline.play();
        await vi.advanceTimersByTimeAsync(3000);
        expect(last.index).toBe(1);
        expect(host.updateLayerData).not.toHaveBeenCalled();
        timeline.pause();
        await vi.runAllTimersAsync();
        expect(host.updateLayerData).toHaveBeenCalledTimes(1);
    });

    it("draws the date again when the core draws the style again", () => {
        const host = open();
        host.map.setPaintProperty("gl-forest-fill", "fill-color", ["get", "forest"]);
        timeline.sync(true);
        expect(colour(host.map)).toBe('["get","f90"]');
        timeline.scrubTo(1);
        expect(colour(host.map)).toBe('["get","f20"]');
    });

    it("completes the feature the user points at, before its card reads it", () => {
        open();
        const properties = { id: 1, f90: 10, f20: 30, forest: 10 };
        timeline.scrubTo(1);
        timeline.complete("forest", properties);
        expect(properties.forest).toBe(30);
        timeline.complete("other", properties);
    });

    it("writes it again on new data, and names a column no feature carries", async () => {
        const host = start(profile);
        host.addFeatures("forest", [feature({ id: 1, f90: 10 })]);
        timeline.sync();
        expect(host.warnings[0]).toContain('no feature carries "f20"');
        host.updateLayerData("forest", {
            type: "FeatureCollection",
            features: [feature({ id: 2, f90: 50, f20: 1 })],
        });
        timeline.sync();
        await vi.runAllTimersAsync();
        expect(host.entries.get("forest")?.features?.[0]?.properties?.["forest"]).toBe(50);
    });
});

describe("images by date", () => {
    it("puts the date in the address of the layer, and of the plane first", async () => {
        const host = start({
            layers: [{ id: "sat", data: { raster: {} }, time: { dates: ["2001", "2002"] } }],
        });
        host.addImages("sat", ["https://t.test/{time}/{z}"]);
        timeline.sync();
        const tiles = (id: string) => sourceOf(host.map, id)["tiles"];
        expect(tiles("gl-src-sat")).toEqual(["https://t.test/2001/{z}"]);
        const move = timeline.goTo(1);
        const plane =
            [...host.map.sources.keys()].find((id) => id.startsWith("gl-timeline-")) ?? "";
        expect(tiles(plane)).toEqual(["https://t.test/2002/{z}"]);
        expect(tiles("gl-src-sat")).toEqual(["https://t.test/2001/{z}"]);
        await vi.runAllTimersAsync();
        await move;
        expect(tiles("gl-src-sat")).toEqual(["https://t.test/2002/{z}"]);
        expect(host.map.sources.has(plane)).toBe(false);
    });

    it("sets a query parameter in place of the one that is there", () => {
        expect(addressAt("https://w.test/wms?A=1&time=x&B={bbox}", "2001-05", "TIME")).toBe(
            "https://w.test/wms?A=1&B={bbox}&TIME=2001-05"
        );
        expect(addressAt("https://t.test/{Time}/1", "a&b", null)).toBe("https://t.test/a%26b/1");
    });

    it("moves the basemap on screen", async () => {
        const host = start({ basemaps: { sat: { time: { dates: ["2001", "2002"] } } } });
        host.showBasemap("sat");
        timeline.sync();
        await vi.runAllTimersAsync();
        expect(last.steps).toHaveLength(2);
        expect(sourceOf(host.map, "__geoleaf_basemap__")["tiles"]).toEqual([
            "https://tiles.test/sat/2001",
        ]);
    });

    it("goes from one dated basemap to the next", async () => {
        const host = start({
            basemaps: {
                a: { time: { from: "1950" } },
                b: { time: { from: "2000" } },
                plain: {},
            },
        });
        host.showBasemap("a");
        timeline.sync();
        await vi.runAllTimersAsync();
        const move = timeline.goTo(1);
        expect(planeIds(host.map)).toHaveLength(1);
        await vi.runAllTimersAsync();
        await move;
        expect(host.core.Baselayers.setBaseLayer).toHaveBeenCalledExactlyOnceWith("b");
    });
});

describe("the timeline as a whole", () => {
    it("shares one axis between layers, and keeps the date when one goes", () => {
        const host = start({
            layers: [
                { id: "fires", time: { field: "date" } },
                { id: "plan", time: { from: "2005", to: "2011" } },
            ],
        });
        host.addFeatures("fires", FIRES);
        host.addFeatures("plan", []);
        timeline.sync();
        expect(last.steps).toHaveLength(3);
        timeline.scrubTo(2);
        const plan = host.entries.get("plan");
        if (plan) plan.isOn = false;
        timeline.sync();
        expect(last).toMatchObject({ index: 1 });
        expect(last.steps).toHaveLength(2);
        const fires = host.entries.get("fires");
        if (fires) fires.isOn = false;
        timeline.sync();
        expect(last).toMatchObject({ index: -1, steps: [] });
        // A theme hides every layer, then shows its own: the date chosen is still the one shown.
        if (fires) fires.isOn = true;
        timeline.sync();
        expect(last).toMatchObject({ index: 1 });
    });

    it("refuses a block by name, and draws its layer without a date", () => {
        const host = start({
            layers: [
                { id: "a", time: { fields: "date" } },
                { id: "b", time: { dates: ["2001"] } },
                { id: "c", data: { raster: {} }, time: { field: "date" } },
            ],
            basemaps: { v: { style: "s", time: { from: "2001" } }, w: { time: { field: "x" } } },
        });
        timeline.sync();
        expect(host.warnings).toHaveLength(5);
        expect(host.warnings.join()).toContain('"a": time.');
    });

    it("does nothing when the profile switches it off", () => {
        const host = start(fireProfile, { enabled: false });
        host.addFeatures("fires", FIRES);
        timeline.sync();
        expect(host.filters.size).toBe(0);
        expect(engineMap()).toBe(host.map);
    });

    it.each([
        ["last", 1],
        ["2011", 0],
        ["soon", 0],
    ])("starts at %s", (initialDate, index) => {
        const host = start(fireProfile, { initialDate });
        host.addFeatures("fires", FIRES);
        timeline.sync();
        expect(last.index).toBe(index);
    });

    it("the last move asked for wins", async () => {
        const host = start({ layers: [{ id: "f", time: { field: "date" } }] });
        host.addFeatures(
            "f",
            ["2001", "2002", "2003"].map((date) => feature({ date }))
        );
        timeline.sync();
        const first = timeline.goTo(1);
        const second = timeline.goTo(2);
        await vi.runAllTimersAsync();
        expect([await first, await second]).toEqual([false, true]);
        expect(last.index).toBe(2);
        expect(planeIds(host.map)).toEqual([]);
    });

    it("plays to the end, one date per interval, and stops", async () => {
        const host = start(fireProfile, { stepSeconds: 2 });
        host.addFeatures("fires", FIRES);
        timeline.sync();
        expect(timeline.play()).toBe(true);
        await vi.advanceTimersByTimeAsync(1900);
        expect(last).toMatchObject({ index: 0, isPlaying: true });
        await vi.advanceTimersByTimeAsync(300);
        expect(last).toMatchObject({ index: 1, isPlaying: true });
        await vi.advanceTimersByTimeAsync(2100);
        expect(last).toMatchObject({ index: 1, isPlaying: false });
        expect(planeIds(host.map)).toEqual([]);
        // Played again from the end, it starts over.
        timeline.play();
        await vi.advanceTimersByTimeAsync(100);
        expect(last).toMatchObject({ index: 0, isPlaying: true });
    });

    it("goes faster at ×4, and round again with loop", async () => {
        const host = start(fireProfile, { stepSeconds: 2, loop: true });
        host.addFeatures("fires", FIRES);
        timeline.sync();
        timeline.setSpeed(4);
        timeline.setSpeed(9);
        expect(last.speed).toBe(4);
        timeline.play();
        await vi.advanceTimersByTimeAsync(600);
        expect(last.index).toBe(1);
        await vi.advanceTimersByTimeAsync(600);
        expect(last).toMatchObject({ index: 0, isPlaying: true });
    });

    it("takes the loop on and off while it plays", async () => {
        const host = start(fireProfile, { stepSeconds: 2 });
        host.addFeatures("fires", FIRES);
        timeline.sync();
        expect(last.isLooping).toBe(false);
        timeline.play();
        await vi.advanceTimersByTimeAsync(2100);
        expect(last).toMatchObject({ index: 1, isPlaying: true });
        // Asked for on the last date, the first one follows.
        timeline.setLoop(true);
        expect(last.isLooping).toBe(true);
        await vi.advanceTimersByTimeAsync(2100);
        expect(last).toMatchObject({ index: 0, isPlaying: true });
        await vi.advanceTimersByTimeAsync(2100);
        // Taken off there, what was drawn ahead is dropped, and playback ends.
        timeline.setLoop(false);
        await vi.advanceTimersByTimeAsync(2100);
        expect(last).toMatchObject({ index: 1, isPlaying: false });
        expect(planeIds(host.map)).toEqual([]);
    });

    it("waits for a slow source, says so, then goes on without it", async () => {
        const host = start(
            { layers: [{ id: "sat", data: { raster: {} }, time: { dates: ["2001", "2002"] } }] },
            { maxWaitSeconds: 3 }
        );
        host.addImages("sat", ["https://t.test/{time}"]);
        timeline.sync();
        host.map.stuck.add("gl-src-sat");
        const move = timeline.goTo(1);
        await vi.advanceTimersByTimeAsync(1000);
        expect(last).toMatchObject({ index: 0, isWaiting: true });
        await vi.advanceTimersByTimeAsync(2500);
        expect(last).toMatchObject({ index: 1, isWaiting: false });
        expect(host.warnings.join()).toContain("still loading");
        await vi.advanceTimersByTimeAsync(4000);
        expect(await move).toBe(true);
    });

    it("says once that a date did not come, and only when nothing of it was drawn", async () => {
        const dates = ["2001", "2002", "2003", "2004"];
        const host = start({
            layers: [{ id: "sat", data: { raster: {} }, time: { dates } }],
        });
        host.addImages("sat", ["https://t.test/{time}"]);
        timeline.sync();
        const go = async (index: number, tiles: readonly string[]): Promise<void> => {
            const move = timeline.goTo(index);
            const sourceId = [...host.map.sources.keys()].find((id) =>
                id.startsWith("gl-timeline")
            );
            for (const state of tiles) {
                const type = state === "refused" ? "error" : "sourcedata";
                host.map.fire(type, { sourceId, tile: { state } });
            }
            host.map.fire("error", { sourceId: "another" });
            await vi.runAllTimersAsync();
            await move;
        };
        await go(1, ["refused", "loaded"]);
        expect(missing).toEqual([]);
        await go(2, ["errored"]);
        expect(missing).toEqual(["sat 2003"]);
        await go(3, ["refused"]);
        expect(missing).toEqual(["sat 2003"]);
    });

    it("fades: the new date comes in while the old one stays under it", async () => {
        const host = start(fireProfile, { fadeSeconds: 1 });
        host.addFeatures("fires", FIRES);
        timeline.sync();
        const move = timeline.goTo(1);
        await vi.advanceTimersByTimeAsync(500);
        const [id = ""] = planeIds(host.map);
        const share = host.map.getPaintProperty(id, "fill-opacity") as number;
        const rest = host.map.getPaintProperty("gl-fires-fill", "fill-opacity") as number;
        expect(share).toBeGreaterThan(0.2);
        expect(share).toBeLessThan(0.8);
        expect(1 - (1 - share) * (1 - rest)).toBeGreaterThan(0.9);
        await vi.runAllTimersAsync();
        await move;
    });
});

describe("a feature against a step, without the engine", () => {
    it("follows start, end and cumulative", () => {
        const outcome = readDeclaration({ start: "a", end: "b" });
        if (!outcome.ok || outcome.declaration.kind !== "features") throw new Error("refused");
        const { declaration } = outcome;
        const all = [{ a: "2001", b: "2003" }, { a: "2002" }, { a: "2001", b: "x" }, { a: null }];
        const dates = readFeatureDates(
            all.map((properties) => ({ properties })),
            declaration
        );
        const step = readTime("2004");
        if (!step) throw new Error("unread");
        expect(all.map((p) => isFeatureShown(declaration, dates, step, p))).toEqual([
            false,
            true,
            false,
            false,
        ]);
    });
});
