import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { addLayerTo } from "../tools/add-layer.js";
import { exportProfile } from "../tools/export-profile.js";
import { setBasemapTool } from "../tools/set-basemap.js";
import { setStyleTool } from "../tools/set-style.js";
import { setTimelineTool } from "../tools/set-timeline.js";
import { contextOn, fakeFetcher, tempRoot } from "./helpers.js";

let root: string;
let cleanup: () => Promise<void>;

beforeEach(async () => {
    ({ root, cleanup } = await tempRoot());
});
afterEach(() => cleanup());

const CREDIT = { licence: "Licence Ouverte 2.0", attribution: "© Example" };
const FIRES = [
    { name: "a", day: "2010-07-14", fr: "14/07/2010", start: "2010", end: "2012" },
    { name: "b", day: "2012-08-02", fr: "02/08/2012", start: "2011", end: null },
];
const FORESTS = [
    { name: "a", y1990: 10, y2000: 12, y2010: 30 },
    { name: "b", y1990: 20, y2000: 22, y2010: 24 },
];
const TILES = "https://tiles.example.org/{time}/{z}/{x}/{y}.png";

const json = async (path: string) =>
    JSON.parse(await readFile(join(root, "kourou", path), "utf8")) as Record<string, unknown>;
const timeOf = async (layer: string) =>
    (await json(`layers/${layer}/${layer}_config.json`))["time"];
const basemapsOf = async () =>
    (await json("config/core/basemaps.json"))["basemaps"] as Record<string, { time?: unknown }>;

async function add(layer: string, source: Parameters<typeof addLayerTo>[1]["source"]) {
    const args = { profile: "kourou", layer, label: layer, ...CREDIT, source };
    const out = await addLayerTo(root, args);
    expect(out.ok, JSON.stringify(out)).toBe(true);
    return out;
}

async function embed(layer: string, rows: readonly object[]): Promise<void> {
    const features = rows.map((properties, i) => ({
        type: "Feature",
        properties,
        geometry: { type: "Point", coordinates: [i, i] },
    }));
    await mkdir(join(root, "_prepared"), { recursive: true });
    await writeFile(
        join(root, "_prepared", `${layer}.geojson`),
        JSON.stringify({ type: "FeatureCollection", features }),
        "utf8"
    );
    await add(layer, { kind: "prepared", file: `${layer}.geojson` });
}

async function addBasemap(source: object): Promise<void> {
    const args = { profile: "kourou", label: "Photos", id: "photos", attribution: "© E", source };
    const out = await setBasemapTool.run(setBasemapTool.input.parse(args), contextOn(root));
    expect(out.ok, JSON.stringify(out)).toBe(true);
}

/** Runs the tool as a client does: through its schema. */
const run = (args: object) =>
    setTimelineTool.run(
        setTimelineTool.input.parse({ profile: "kourou", ...args }),
        contextOn(root)
    );
const date = (...dated: object[]) => run({ dated });

/** What a refused call answers, the profile being left as it was. */
async function refused(...dated: object[]): Promise<string> {
    const out = await date(...dated);
    if (out.ok) throw new Error(`accepted: ${JSON.stringify(out.data)}`);
    return out.code;
}

describe("set_timeline on layers", () => {
    it("dates features by one property, or by a start and an end", async () => {
        await embed("fires", FIRES);
        expect(await date({ by: "field", layer: "fires", field: "day" })).toMatchObject({
            ok: true,
            data: { dated: [{ layer: "fires", by: "field" }] },
        });
        expect(await timeOf("fires")).toEqual({ field: "day" });
        // Another way replaces the first one whole.
        await date({
            by: "start_end",
            layer: "fires",
            start: "start",
            end: "end",
            cumulative: true,
        });
        expect(await timeOf("fires")).toEqual({ start: "start", end: "end", cumulative: true });
    });

    it("gives several layers their dates in one call, the settings with them", async () => {
        await embed("fires", FIRES);
        await embed("forests", FORESTS);
        const out = await run({
            dated: [
                { by: "field", layer: "fires", field: "day" },
                { by: "columns", layer: "forests", prefix: "y", as: "cover" },
            ],
            settings: {
                stepSeconds: 3,
                loop: true,
                step: "P3M",
                start: "2015",
                end: "2020",
                showSettings: true,
            },
        });
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true, data: { values: ["cover"] } });
        expect(await timeOf("forests")).toEqual({
            columns: { "1990": "y1990", "2000": "y2000", "2010": "y2010" },
            as: "cover",
        });
        expect(await json("config/plugins/timeline.json")).toMatchObject({
            stepSeconds: 3,
            loop: true,
            step: "P3M",
            start: "2015",
            end: "2020",
        });
        // The others are kept.
        await run({ settings: { fadeSeconds: 1 } });
        expect(await json("config/plugins/timeline.json")).toMatchObject({
            stepSeconds: 3,
            fadeSeconds: 1,
        });
    });

    it("lets a style class on the value of the date shown", async () => {
        await embed("forests", FORESTS);
        await date({ by: "columns", layer: "forests", prefix: "y", as: "cover" });
        const style = {
            mode: "graduated",
            field: "cover",
            method: "equal",
            count: 3,
            colors: ["#eeffee", "#003300"],
        };
        const args = { profile: "kourou", layer: "forests", style };
        const out = await setStyleTool.run(setStyleTool.input.parse(args), contextOn(root));
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
    });

    it("dates a whole layer, tiles by their address, a WMS by TIME", async () => {
        const added = await add("photos", { kind: "rasterTiles", url: TILES });
        expect(added).toMatchObject({
            data: { timeline: expect.stringContaining("set_timeline") },
        });
        await add("cover", {
            kind: "wms",
            url: "https://wms.example.org/ows",
            layers: "cover",
            format: "image/png",
        });
        await embed("fires", FIRES);
        const out = await date(
            { by: "address", layer: "photos", dates: ["1950", "2000"] },
            { by: "address", layer: "cover", dates: { from: "2001", to: "2024", step: "P1Y" } },
            { by: "period", layer: "fires", from: "1990", to: "1999" }
        );
        expect(out.ok, JSON.stringify(out)).toBe(true);
        expect(await timeOf("photos")).toEqual({ dates: ["1950", "2000"] });
        expect(await timeOf("cover")).toEqual({
            dates: { from: "2001", to: "2024", step: "P1Y" },
            param: "TIME",
        });
        expect(await timeOf("fires")).toEqual({ from: "1990", to: "1999" });
    });

    it("shows a layer added hidden, and says once that the map needs the plugin", async () => {
        const source = { kind: "rasterTiles" as const, url: TILES.replace("{time}", "a") };
        const args = { profile: "kourou", licence: CREDIT.licence, attribution: "© E", source };
        for (const layer of ["p1950", "p2000"]) {
            const out = await addLayerTo(root, { ...args, layer, label: layer, visible: false });
            expect(out.ok, JSON.stringify(out)).toBe(true);
        }
        const out = await run({
            dated: [
                { by: "period", layer: "p1950", from: "1950" },
                { by: "period", layer: "p2000", from: "2000" },
            ],
        });
        expect(out.ok, JSON.stringify(out)).toBe(true);
        const { themes } = (await json("config/core/themes.json")) as {
            themes: { layers: { visible: boolean }[] }[];
        };
        expect(themes[0]?.layers.map((l) => l.visible)).toEqual([true, true]);
        expect(JSON.stringify(out).match(/"check\.plugin"/g)).toHaveLength(1);
    });

    it("takes the dates off", async () => {
        await embed("fires", FIRES);
        await date({ by: "field", layer: "fires", field: "day" });
        await date({ by: "none", layer: "fires" });
        expect(await timeOf("fires")).toBeUndefined();
    });

    it("refuses what the map would not show, and writes nothing", async () => {
        await embed("fires", FIRES);
        await add("photos", { kind: "rasterTiles", url: "https://t.example.org/{z}/{x}/{y}.png" });
        await add("roads", {
            kind: "vectorTiles",
            tilesUrl: "https://t.example.org/{z}/{x}/{y}.pbf",
            layerName: "roads",
        });
        const layer = "fires";
        expect(await refused({ by: "field", layer, field: "fr" })).toBe("unreadable-dates");
        expect(await refused({ by: "field", layer, field: "nope" })).toBe("no-property");
        expect(await refused({ by: "field", layer, field: "day", dates: ["2010"] })).toBe(
            "dates-not-needed"
        );
        expect(await refused({ by: "field", layer: "roads", field: "day" })).toBe("dates-needed");
        expect(await refused({ by: "field", layer: "photos", field: "day" })).toBe("not-features");
        expect(await refused({ by: "address", layer, dates: ["2010"] })).toBe("not-an-image");
        expect(await refused({ by: "address", layer: "photos", dates: ["2010"] })).toBe(
            "no-place-for-the-date"
        );
        expect(await refused({ by: "period", layer, from: "2010", to: "2009" })).toBe(
            "dates-reversed"
        );
        expect(await refused({ by: "columns", layer, prefix: "y", as: "v" })).toBe(
            "no-dated-column"
        );
        expect(await refused({ by: "columns", layer, as: "v" })).toBe("which-columns");
        expect(await refused({ by: "period", layer: "nope", from: "2010" })).toBe("no-layer");
        expect(await refused({ by: "period", from: "2010" })).toBe("which-target");
        const minutes = { from: "2010", to: "2020", step: "PT1M" };
        expect(await refused({ by: "address", layer: "photos", param: "t", dates: minutes })).toBe(
            "too-many-dates"
        );
        expect(await run({ settings: { start: "2020", end: "2010" } })).toMatchObject({
            ok: false,
            code: "dates-reversed",
        });
        // One wrong entry stops them all.
        expect(
            await refused(
                { by: "field", layer, field: "day" },
                { by: "field", layer: "nope", field: "day" }
            )
        ).toBe("no-layer");
        expect(await timeOf("fires")).toBeUndefined();
        expect(await run({})).toMatchObject({ ok: false, code: "nothing-asked" });
    });

    it("refuses a date the calendar has not, before the tool runs", () => {
        const parse = (from: string) =>
            setTimelineTool.input.safeParse({
                profile: "kourou",
                dated: [{ by: "period", layer: "a", from }],
            }).success;
        expect(parse("2010-02-28")).toBe(true);
        expect(parse("2010-02-30")).toBe(false);
        expect(parse("14/07/2010")).toBe(false);
    });
});

describe("set_timeline on basemaps", () => {
    it("dates one by its address or by a period", async () => {
        await embed("fires", FIRES);
        await addBasemap({ kind: "xyz", url: TILES });
        const dates = ["1950", "2000"];
        const out = await date({ by: "address", basemap: "photos", dates, hold: false });
        expect(out.ok, JSON.stringify(out)).toBe(true);
        expect((await basemapsOf())["photos"]?.time).toEqual({ dates, hold: false });
        await date({ by: "period", basemap: "photos", from: "1950", to: "1965" });
        expect((await basemapsOf())["photos"]?.time).toEqual({ from: "1950", to: "1965" });
        await date({ by: "none", basemap: "photos" });
        expect((await basemapsOf())["photos"]?.time).toBeUndefined();
    });

    it("refuses a style, a property and an unknown basemap", async () => {
        await embed("fires", FIRES);
        await addBasemap({ kind: "style", url: "https://style.example.org/a.json" });
        const basemap = "photos";
        expect(await refused({ by: "period", basemap, from: "2010" })).toBe("not-an-image");
        expect(await refused({ by: "period", basemap: "nope", from: "2010" })).toBe("no-basemap");
        await addBasemap({ kind: "xyz", url: TILES });
        expect(await refused({ by: "field", basemap, field: "day" })).toBe("not-features");
        expect(await refused({ by: "period", basemap, from: "2010", cumulative: true })).toBe(
            "one-basemap"
        );
    });
});

describe("a dated profile, exported", () => {
    it("names the timeline plugin for a layer, and for a basemap alone", async () => {
        const plugins = async (): Promise<unknown> => {
            const args = { profile: "kourou", embed: "auto" as const, licenceConfirmed: ["fires"] };
            const out = await exportProfile(root, args, fakeFetcher({}));
            expect(out.ok, JSON.stringify(out)).toBe(true);
            return out;
        };
        await embed("fires", FIRES);
        expect(JSON.stringify(await plugins())).not.toContain("timeline");
        await date({ by: "field", layer: "fires", field: "day" });
        expect(JSON.stringify(await plugins())).toContain("timeline");
        await date({ by: "none", layer: "fires" });
        await addBasemap({ kind: "xyz", url: TILES });
        await date({ by: "address", basemap: "photos", dates: ["1950", "2000"] });
        expect(JSON.stringify(await plugins())).toContain("timeline");
    });
});

describe("dates from now", () => {
    const WMS = { kind: "wms", url: "https://wms.example.org/wms", layers: "rain" } as const;
    const past = { from: "now-P7D", to: "now-P1D", step: "P1D" };
    const ahead = { from: "now+PT6H", to: "now+P5D", step: "PT6H" };

    it("are written as they are: the map reads them when it opens", async () => {
        await add("seen", { ...WMS, format: "image/png" });
        await add("ahead", { ...WMS, format: "image/png" });
        const out = await run({
            dated: [
                { by: "address", layer: "seen", dates: past, hold: false },
                { by: "address", layer: "ahead", dates: ahead, hold: false },
            ],
            settings: { initialDate: "now", start: "now-P7D", end: "now+P5D", showNow: false },
        });
        expect(out.ok, JSON.stringify(out)).toBe(true);
        expect(await timeOf("seen")).toEqual({ dates: past, param: "TIME", hold: false });
        expect(await timeOf("ahead")).toEqual({ dates: ahead, param: "TIME", hold: false });
        expect(await json("config/plugins/timeline.json")).toMatchObject({
            initialDate: "now",
            showNow: false,
        });
    });

    it("refuse a period that ends before it starts, or holds too many dates", async () => {
        const layer = "seen";
        await add(layer, { ...WMS, format: "image/png" });
        const by = "address";
        const reversed = { from: past.to, to: past.from, step: "P1D" };
        expect(await refused({ by, layer, dates: reversed })).toBe("dates-reversed");
        expect(await refused({ by, layer, dates: { ...past, to: "2020" } })).toBe("dates-reversed");
        const minutes = { from: "now-P9D", to: "now", step: "PT1M" };
        expect(await refused({ by, layer, dates: minutes })).toBe("too-many-dates");
        expect(await refused({ by: "period", layer, from: "now", to: "now-P1D" })).toBe(
            "dates-reversed"
        );
        expect((await run({ settings: { start: "now", end: "now-P1Y" } })).ok).toBe(false);
        // The year under way is not over.
        const year = String(new Date().getUTCFullYear());
        expect((await date({ by: "period", layer, from: "now", to: year })).ok).toBe(true);
    });

    it("take one unit, and never name a column", () => {
        const parse = (dated: object) =>
            setTimelineTool.input.safeParse({ profile: "kourou", dated: [dated] }).success;
        const period = (from: string) => parse({ by: "period", layer: "a", from });
        expect(["now", "now-P1M", "now+PT30M"].map(period)).toEqual([true, true, true]);
        expect(["now-7D", "now-PT1D", "now+P1DT6H", "nowhere"].map(period)).toEqual(
            Array.from({ length: 4 }, () => false)
        );
        const columns = [{ date: "now", column: "v" }];
        expect(parse({ by: "columns", layer: "a", columns, as: "b" })).toBe(false);
    });
});
