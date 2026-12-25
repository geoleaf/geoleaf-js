/**
 * Tests for formatValue's locale — CAPACITÉS B.26 remainder.
 *
 * Number and date cells were formatted with a hard-coded `"fr-FR"`, so an English or
 * German user read French-grouped numbers and `JJ/MM/AAAA` dates. These are DATA cells:
 * unlike a scale denominator (see `plugin-print/scale-format.ts`, where B.26 settled on a
 * locale-independent space), they must follow the profile's language.
 */
import { resolve } from "node:path";

import { describe, it, expect, afterEach } from "vitest";
import { formatValue } from "../format-value.js";

// The core's own source, imported by a path the compiler does not follow: it lies outside this
// package's root.
const SHEET = resolve(
    import.meta.dirname,
    "../../../../core/src/capabilities/feature-info/render/widget-dispatch.ts"
);
const { formatFieldTextEscaped } = (await import(/* @vite-ignore */ SHEET)) as {
    formatFieldTextEscaped(field: { type: string; field: string }, value: unknown): unknown;
};

const g = globalThis as { GeoLeaf?: unknown };

function withLang(lang: string | undefined): void {
    g.GeoLeaf = lang === undefined ? {} : { I18n: { getActiveLang: () => lang } };
}

const hostZone = process.env.TZ;

afterEach(() => {
    delete g.GeoLeaf;
    if (hostZone === undefined) delete process.env.TZ;
    else process.env.TZ = hostZone;
});

describe("formatValue — locale of data cells", () => {
    it("groups a number in the profile language, not in French", () => {
        withLang("en");
        const en = formatValue(1234567, "number");
        withLang("de");
        const de = formatValue(1234567, "number");
        // Discriminating: a hard-coded "fr-FR" returns the SAME string for both.
        expect(en).not.toBe(de);
        expect(en).toBe("1,234,567");
        expect(de).toBe("1.234.567");
    });

    // A date without a time names a DAY, not an instant. Parsed as midnight UTC and shown in
    // local time, « 2025-01-09 » read « 08/01/2025 » anywhere west of Greenwich.
    it("shows a date-only value as the day it names, west of Greenwich", () => {
        process.env.TZ = "America/Cayenne";
        withLang("fr");
        expect(formatValue("2025-01-09", "date")).toBe("09/01/2025");
    });

    it("still shows an instant in the reader's own time zone", () => {
        process.env.TZ = "America/Cayenne";
        withLang("fr");
        expect(formatValue("2025-01-09T01:30:00Z", "date")).toBe("08/01/2025 22:30");
    });

    it("🛑 shows the time of a value that carries one, and none of a value that does not", () => {
        withLang("fr");
        expect(formatValue("2025-01-09 15:30", "date")).toBe("09/01/2025 15:30");
        expect(formatValue(new Date(2025, 0, 9, 15, 30).getTime(), "date")).toBe(
            "09/01/2025 15:30"
        );
        // What a source writes for a day whose time it does not know.
        expect(formatValue("2025-01-09T00:00:00", "date")).toBe("09/01/2025");
        // Known to the month or to the year only: a first day would be an invention.
        expect(formatValue("2025-01", "date")).toBe("janvier 2025");
        expect(formatValue("2025", "date")).toBe("2025");
    });

    // The cell and the sheet of one feature must not disagree on what the value says.
    it.each([
        "2025-01-09",
        "2025-01-09T15:30:00Z",
        "2025-01-09 15:30",
        "2025-01-09T00:00:00",
        "2025-01-09T00:00",
        "2025-01-09T00:00:00Z",
        "2025-01",
        "2025",
        1736436600000,
    ])("says as much of %s as the feature sheet does", (value) => {
        process.env.TZ = "America/Cayenne";
        withLang("fr");
        const sheet = String(formatFieldTextEscaped({ type: "date", field: "d" }, value));
        const cell = formatValue(value, "date");
        const said = (text: string) => ({
            time: /\d{1,2}:\d{2}/.exec(text)?.[0],
            day: /^0?(\d{1,2})[ /]/.exec(text)?.[1],
            year: /\d{4}/.exec(text)?.[0],
        });
        expect(said(cell)).toEqual(said(sheet));
    });

    it("formats a date in the profile language", () => {
        const d = "2026-07-23";
        withLang("en");
        const en = formatValue(d, "date");
        withLang("fr");
        const fr = formatValue(d, "date");
        // Discriminating: a hard-coded "fr-FR" returns the SAME string for both.
        expect(en).not.toBe(fr);
        expect(fr).toBe("23/07/2026");
        expect(en).toBe("7/23/2026");
    });

    it.each(["fr", "en", "de", "es", "it", "pt"])("writes a date in digits — %s", (lang) => {
        withLang(lang);
        expect(formatValue("2026-07-23", "date")).toMatch(/^[\d./]+$/);
    });

    it("falls back to French when the core is absent", () => {
        withLang(undefined);
        expect(formatValue(1234567, "number")).toBe((1234567).toLocaleString("fr"));
    });

    it("leaves non-numeric and empty values untouched", () => {
        withLang("en");
        expect(formatValue(null, "number")).toBe("—");
        expect(formatValue("", "number")).toBe("—");
        expect(formatValue("abc", "number")).toBe("abc");
        expect(formatValue("not-a-date", "date")).toBe("not-a-date");
    });
});
