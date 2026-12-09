/**
 * Cell conversion of the attribute join — a cell becomes the declared type, or `null` and COUNTED.
 *
 * Silent numeric coercion is the defect guarded here: `"1 234,5"` read as `1`, `"12%"` as `12`,
 * `"N/A"` as `NaN` that a style compares false everywhere. None of them is guessed.
 */
import { describe, expect, it } from "vitest";

import { convertCell } from "../../../src/capabilities/join/cell-conversion.js";

const NUM = { column: "V", type: "number" } as const;
const TXT = { column: "V", type: "string" } as const;

describe("convertCell — numbers", () => {
    it("reads a dot decimal, a sign, an exponent", () => {
        expect(convertCell("12.5", NUM, ".")).toEqual({ value: 12.5, invalid: false });
        expect(convertCell("-3", NUM, ".")).toEqual({ value: -3, invalid: false });
        expect(convertCell("1e3", NUM, ".")).toEqual({ value: 1000, invalid: false });
        expect(convertCell(" 7 ", NUM, ".")).toEqual({ value: 7, invalid: false });
    });

    it("reads a comma decimal when declared, and refuses it otherwise", () => {
        expect(convertCell("12,5", NUM, ",")).toEqual({ value: 12.5, invalid: false });
        expect(convertCell("12,5", NUM, ".")).toEqual({ value: null, invalid: true });
    });

    it("refuses a dot decimal under a comma declaration — it would be a thousands separator", () => {
        expect(convertCell("1.234", NUM, ",")).toEqual({ value: null, invalid: true });
    });

    it("keeps a JSON number as it is", () => {
        expect(convertCell(876, NUM, ".")).toEqual({ value: 876, invalid: false });
    });

    it("🛑 never guesses: thousands separators, percent, placeholders become null, counted", () => {
        for (const raw of [
            "1 234,5",
            "1 234",
            "1,234.5",
            "12%",
            "N/A",
            "-",
            "",
            "  ",
            "0x10",
            "Infinity",
        ]) {
            expect(convertCell(raw, NUM, ".").invalid).toBe(true);
            expect(convertCell(raw, NUM, ",").invalid).toBe(true);
        }
    });

    it("refuses a non-finite number, a boolean, an object", () => {
        for (const raw of [Number.NaN, Number.POSITIVE_INFINITY, true, null, {}, []]) {
            expect(convertCell(raw, NUM, ".")).toEqual({ value: null, invalid: true });
        }
    });
});

describe("convertCell — text", () => {
    it("keeps text as it is, a formula included: a cell is never evaluated", () => {
        expect(convertCell("=1+1", TXT, ".")).toEqual({ value: "=1+1", invalid: false });
        expect(convertCell("<img src=x onerror=alert(1)>", TXT, ".").value).toBe(
            "<img src=x onerror=alert(1)>"
        );
    });

    it("writes a JSON number as text", () => {
        expect(convertCell(42, TXT, ".")).toEqual({ value: "42", invalid: false });
    });

    it("counts an empty cell", () => {
        expect(convertCell("", TXT, ".")).toEqual({ value: null, invalid: true });
        expect(convertCell(null, TXT, ".")).toEqual({ value: null, invalid: true });
    });
});
