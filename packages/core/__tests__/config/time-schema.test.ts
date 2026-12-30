/**
 * A dated layer or basemap declares one form of `time`, with that form's own keys. The schema
 * refuses what the timeline would refuse at run time — a mixed form, a date nobody can read, a key
 * misspelt —, so that a profile says so before it is drawn.
 */
import { describe, it, expect } from "vitest";
import Ajv from "ajv";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const compile = (name: string) =>
    new Ajv({ allErrors: true, allowUnionTypes: true }).compile(
        JSON.parse(readFileSync(resolve(ROOT, `profiles/schemas/${name}`), "utf8"))
    );
const layerSchema = compile("layer-config.schema.json");
const basemapsSchema = compile("basemaps.schema.json");

const layer = (time: unknown) =>
    layerSchema({ id: "d", zIndex: 10, data: { file: "data/d.geojson" }, time });
const basemap = (time: unknown) =>
    basemapsSchema({
        basemaps: { b: { id: "b", label: "B", url: "https://t.example.test/{z}/{x}/{y}", time } },
    });

const STEP = { from: "2000", to: "2020", step: "P1Y" };

describe("layer-config — `time`", () => {
    it.each([
        [{ field: "date" }],
        [{ field: "date", cumulative: true, dates: ["2010", 2011] }],
        [{ start: "opened", end: "closed" }],
        [{ from: "1950" }],
        [{ from: "2010-03", to: "2010-05-12", cumulative: false }],
        [{ columns: { 1990: "f90", "2020-06": "f20" }, as: "forest", hold: false }],
        [{ dates: STEP, param: "TIME" }],
        [{ dates: ["2010-03-05T14:30Z"] }],
    ])("admits %j", (time) => {
        expect(layer(time)).toBe(true);
    });

    it.each([
        ["no form", {}],
        ["a start alone", { start: "opened" }],
        ["two forms", { field: "date", from: "1950" }],
        ["a date by feature and a start", { field: "date", start: "opened", end: "closed" }],
        ["columns without a name", { columns: { 1990: "f90" } }],
        ["a date nobody can read", { from: "12/03/2010" }],
        ["a column under no date", { columns: { before: "f90" }, as: "forest" }],
        ["a misspelt key", { fields: "date" }],
        ["a parameter without dates", { param: "TIME" }],
        ["a step that is not one", { dates: { ...STEP, step: "yearly" } }],
    ])("refuses %s", (_name, time) => {
        expect(layer(time)).toBe(false);
    });
});

describe("basemaps — `time`", () => {
    it("admits a period and dates in the address", () => {
        expect(basemap({ from: "1950", to: "1965" })).toBe(true);
        expect(basemap({ dates: STEP })).toBe(true);
    });

    it("refuses what only features carry", () => {
        expect(basemap({ field: "date" })).toBe(false);
        expect(basemap({ columns: { 1990: "a" }, as: "v" })).toBe(false);
    });
});
