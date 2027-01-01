/**
 * What « Export » writes: the displayed rows, under the titles of the table, in the reader's time.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildCSV } from "../export.js";
import { buildExcelBuffer } from "../lazy/export-excel.js";
import { exportRows, rowsToExport } from "../table-selection.js";
import { tableState } from "../table-state.js";
import * as viewModel from "../view-model.js";

const columns = [
    { field: "properties.nom", label: "Name" },
    { field: "height", label: "Height" },
    { field: "properties.seen", label: "Seen", type: "date" },
    { field: "properties.a", label: "Same" },
    { field: "properties.b", label: "Same" },
];
const zone = process.env["TZ"];

beforeEach(() => {
    process.env["TZ"] = "America/Cayenne";
});
afterEach(() => {
    if (zone === undefined) delete process.env["TZ"];
    else process.env["TZ"] = zone;
    vi.restoreAllMocks();
    tableState._selectedIds.clear();
});
const lines = (csv: string): string[] => csv.replace("\uFEFF", "").split("\r\n");

describe("the columns of a spreadsheet file", () => {
    const features = [{ properties: { nom: "x", height: 3, a: 1, b: 2, other: "o" } }];

    it("🛑 have the titles of the table; no two are alike, and the rest keeps its name", () => {
        expect(lines(buildCSV(features, { columns }))[0]).toBe("Name,Height,a,b,other");
        const sheet = new TextDecoder().decode(buildExcelBuffer(features, { columns }));
        expect(sheet).toContain("Height");
        expect(sheet).toContain(">3<");
        expect(sheet).not.toContain("nom");
    });

    it("keep the names of the source when the profile asks for them", () => {
        const csv = buildCSV(features, { columns, exportHeaders: "fields" });
        expect(lines(csv)[0]).toBe("nom,height,a,b,other");
    });

    it("a title already borne by another property gives way to it", () => {
        const clash = [{ properties: { nom: "x", Name: "y" } }];
        expect(lines(buildCSV(clash, { columns }))[0]).toBe("nom,Name");
    });
});

describe("the moments of a spreadsheet file", () => {
    const cell = (value: unknown): string | undefined =>
        lines(buildCSV([{ properties: { seen: value } }], { columns }))[1];

    it("🛑 are in the reader's time, with its offset", () => {
        expect(cell("2027-01-01T17:05:00.000Z")).toBe("2027-01-01 14:05 -03:00");
        expect(cell("2027-01-01T17:05:09+00:00")).toBe("2027-01-01 14:05:09 -03:00");
        expect(cell(Date.UTC(2027, 0, 1, 1, 0))).toBe("2026-12-31 22:00 -03:00");
    });

    it("a date alone, a time without a zone and a plain number are left alone", () => {
        expect(cell("2027-01-01")).toBe("2027-01-01");
        expect(cell("2027-01-01T17:05:00")).toBe("2027-01-01T17:05:00");
        expect(lines(buildCSV([{ properties: { height: 1798791907000 } }], { columns }))[1]).toBe(
            "1798791907000"
        );
    });
});

describe("« Export » without a ticked row", () => {
    const said = vi.fn((e: Event) => (e instanceof CustomEvent ? (e.detail as unknown) : null));
    beforeEach(() => {
        said.mockClear();
        vi.stubGlobal(
            "URL",
            Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: vi.fn() })
        );
        document.addEventListener("geoleaf:table:exportRows", said);
        tableState._currentLayerId = "l";
        const features = ["beach", "peak", "beach house"].map((nom, id) => ({
            id,
            properties: { nom },
        }));
        viewModel.syncTo(features, [{ field: "properties.nom" }], null);
        viewModel.applySearch("beach");
    });
    afterEach(() => {
        document.removeEventListener("geoleaf:table:exportRows", said);
        viewModel.applySearch("");
    });

    it("🛑 exports what the search keeps, and counts it", () => {
        expect(rowsToExport()).toEqual({ count: 2, isSelection: false });
        exportRows("csv");
        expect(said).toHaveReturnedWith({ layerId: "l", format: "csv", count: 2 });
    });

    it("says nothing of the displayed rows once one is ticked", () => {
        tableState._selectedIds.add("1");
        expect(rowsToExport().isSelection).toBe(true);
        exportRows("csv");
        expect(said).not.toHaveBeenCalled();
    });
});
