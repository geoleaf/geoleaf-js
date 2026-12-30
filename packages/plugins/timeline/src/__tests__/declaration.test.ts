/*!
 * @geoleaf-plugins/timeline — Tests: what a layer declares
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { readDeclaration } from "../declaration.js";
import { shortIso } from "../time-value.js";

const read = (block: unknown) => {
    const outcome = readDeclaration(block);
    if (!outcome.ok) throw new Error(`${outcome.key} ${outcome.reason}`);
    return outcome.declaration;
};

afterEach(() => vi.unstubAllGlobals());

describe("readDeclaration", () => {
    it("reads a date per feature", () => {
        expect(read({ field: "date" })).toEqual({
            kind: "features",
            start: "date",
            end: null,
            cumulative: false,
            dates: [],
        });
        expect(read({ start: "a", end: "b", cumulative: true })).toMatchObject({
            start: "a",
            end: "b",
            cumulative: true,
        });
    });

    it("reads a period for the whole layer, both ends included", () => {
        const layer = read({ from: "1950", to: 1965 });
        if (layer.kind !== "layer") throw new Error(layer.kind);
        expect([shortIso(layer.period.start), shortIso(layer.period.end)]).toEqual([
            "1950",
            "1966",
        ]);
        expect(read({ from: "1950" })).toMatchObject({ kind: "layer", cumulative: false });
    });

    it("reads a column per date, in the order of time", () => {
        const columns = read({ columns: { "2010": "y2010", "1990": "y1990" }, as: "surface" });
        if (columns.kind !== "columns") throw new Error(columns.kind);
        expect(columns.columns.map((c) => c.column)).toEqual(["y1990", "y2010"]);
        expect(columns.hold).toBe(true);
    });

    it("reads dates of an address, listed or regular", () => {
        expect(read({ dates: ["2020-01", "2019-01"], param: "TIME", hold: false })).toMatchObject({
            kind: "address",
            param: "TIME",
            hold: false,
            dates: [{ text: "2019-01" }, { text: "2020-01" }],
        });
        const regular = read({ dates: { from: "2019-11", to: "2020-01", step: "P1M" } });
        expect(regular).toMatchObject({
            dates: [{ text: "2019-11" }, { text: "2019-12" }, { text: "2020-01" }],
        });
    });

    it("keeps the hour a step starts at", () => {
        const texts = (dates: object) => {
            const time = read({ dates });
            return time.kind === "address" ? time.dates.map((d) => d.text) : [];
        };
        const from = "2026-12-28T18:00:00Z";
        expect(texts({ from, to: "2026-12-30", step: "P1D" })).toEqual([
            from,
            "2026-12-29T18:00:00Z",
            "2026-12-30T18:00:00Z",
        ]);
        expect(texts({ from: "2026-01-31", to: "2026-04-01", step: "P1M" })).toEqual([
            "2026-01-31",
            "2026-02-28",
            "2026-03-31",
        ]);
        expect(texts({ from: "2010", to: "2010", step: "P6M" })).toEqual(["2010-01", "2010-07"]);
    });

    it("writes a round hour without its seconds", () => {
        const dates = { from: "2026-12-28T06:00:00Z", to: "2026-12-28T12:00:00Z", step: "PT6H" };
        expect(read({ dates })).toMatchObject({
            dates: [{ period: { precision: "minute" } }, { period: { precision: "minute" } }],
        });
    });

    it("hands a date from now to the core, with the step it belongs to", () => {
        const dateFromNow = vi.fn((value: unknown) =>
            value === "now-P2D" ? "2026-12-25" : value === "now-P1D" ? "2026-12-26" : value
        );
        vi.stubGlobal("GeoLeaf", { Utils: { dateFromNow } });
        const dates = { from: "now-P2D", to: "now-P1D", step: "P1D" };
        expect(read({ dates })).toMatchObject({
            dates: [{ text: "2026-12-25" }, { text: "2026-12-26" }],
        });
        expect(dateFromNow).toHaveBeenCalledWith("now-P2D", "P1D");
        expect(read({ from: "now-P2D" })).toMatchObject({ kind: "layer" });
        expect(readDeclaration({ dates: ["now-2D"] })).toMatchObject({ ok: false, key: "dates" });
    });

    it.each([
        ["time", null],
        ["time", "2010"],
        ["time", {}],
        ["field", { field: "" }],
        ["field", { field: "__proto__" }],
        ["field", { field: "a", end: "b" }],
        ["end", { start: "a" }],
        ["cumulative", { field: "a", cumulative: "yes" }],
        ["from", { to: "2010" }],
        ["from", { from: "01/02/2010" }],
        ["to", { from: "2010", to: "2009" }],
        ["field", { from: "2010", field: "a" }],
        ["columns", { columns: [], as: "v" }],
        ["columns", { columns: {}, as: "v" }],
        ["columns", { columns: { later: "a" }, as: "v" }],
        ["columns", { columns: { "2010": "a", "2010-01": "b" }, as: "v" }],
        ["as", { columns: { "2010": "a" } }],
        ["dates", { dates: [] }],
        ["dates", { dates: "2010" }],
        ["dates", { dates: ["soon"] }],
        ["dates", { dates: { from: "1900", to: "2020", step: "P1D" } }],
        ["dates.step", { dates: { from: "1900", to: "2020" } }],
        ["dates.to", { dates: { from: "1900", step: "P1Y" } }],
        ["param", { dates: ["2010"], param: "a&b" }],
        ["typo", { field: "a", typo: 1 }],
    ])("refuses, naming %s: %j", (key, block) => {
        expect(readDeclaration(block)).toMatchObject({ ok: false, key });
    });

    it("takes the comments a profile may carry", () => {
        expect(readDeclaration({ _comment: "x", field: "a" }).ok).toBe(true);
    });
});
