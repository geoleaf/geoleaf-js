/**
 * A column declared `type: "number"` sorts as numbers even when the source stores its values
 * as numeric strings — « 118 » must not come before « 15 ».
 */
import { describe, it, expect } from "vitest";
import { sortInPlace } from "../sort.js";
import * as viewModel from "../view-model.js";
import type { TableFeature } from "../types.js";

const read = (row: unknown, path: string): unknown => (row as Record<string, unknown>)[path];

function features(values: unknown[]): TableFeature[] {
    return values.map((wind, index) => ({ id: index, properties: { wind } }));
}

function winds(): unknown[] {
    return viewModel.orderedFeatures().map((feature) => feature.properties?.wind);
}

describe("sorting a column declared numeric", () => {
    it("compares numeric strings as numbers, in both directions", () => {
        const rows = [{ v: "118" }, { v: "15" }, { v: "20" }, { v: "9" }];
        sortInPlace(rows, { field: "v", direction: "asc" }, read, true);
        expect(rows.map((r) => r.v)).toEqual(["9", "15", "20", "118"]);
        sortInPlace(rows, { field: "v", direction: "desc" }, read, true);
        expect(rows.map((r) => r.v)).toEqual(["118", "20", "15", "9"]);
    });

    it("mixes numbers and numeric strings, and keeps empty cells last", () => {
        const rows = [{ v: "118" }, { v: "" }, { v: 15 }, { v: null }, { v: "20.5" }];
        sortInPlace(rows, { field: "v", direction: "asc" }, read, true);
        expect(rows.map((r) => r.v).slice(0, 3)).toEqual([15, "20.5", "118"]);
    });

    it("leaves a column that is not declared numeric sorted as text", () => {
        const rows = [{ v: "118" }, { v: "15" }, { v: "20" }];
        sortInPlace(rows, { field: "v", direction: "asc" }, read);
        expect(rows.map((r) => r.v)).toEqual(["118", "15", "20"]);
    });

    it("the view model reads the declared type of the sorted column", () => {
        const data = ["118", "15", "20", "25"];
        viewModel.rebuild(features(data), [{ field: "properties.wind", type: "number" }]);
        viewModel.sortRows({ field: "properties.wind", direction: "asc" });
        expect(winds()).toEqual(["15", "20", "25", "118"]);

        viewModel.rebuild(features(data), [{ field: "properties.wind" }]);
        viewModel.sortRows({ field: "properties.wind", direction: "asc" });
        expect(winds()).toEqual(["118", "15", "20", "25"]);
    });
});
