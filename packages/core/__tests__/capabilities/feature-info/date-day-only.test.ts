/**
 * A `date` field given without a time names a DAY, not an instant.
 *
 * Parsed as midnight UTC and shown in local time, « 2025-01-09 » read « 8 janv. 2025 » on a
 * card opened west of Greenwich, one day early, with nothing to say so.
 */
import { afterEach, describe, expect, it } from "vitest";
import { formatFieldTextEscaped } from "../../../src/capabilities/feature-info/render/widget-dispatch.js";
import type { RenderField } from "../../../src/capabilities/feature-info/render/dom.js";

const hostZone = process.env.TZ;
const field = { type: "date", locale: "fr" } as unknown as RenderField;

afterEach(() => {
    if (hostZone === undefined) delete process.env.TZ;
    else process.env.TZ = hostZone;
});

describe("date field — a day is not an instant", () => {
    it("shows a date-only value as the day it names, west of Greenwich", () => {
        process.env.TZ = "America/Cayenne";
        expect(formatFieldTextEscaped(field, "2025-01-09")).toBe("9 janv. 2025");
    });

    it("shows it as the same day east of Greenwich", () => {
        process.env.TZ = "Indian/Reunion";
        expect(formatFieldTextEscaped(field, "2025-01-09")).toBe("9 janv. 2025");
    });

    it("shows an instant with its time, in the reader's own time zone", () => {
        process.env.TZ = "America/Cayenne";
        expect(formatFieldTextEscaped(field, "2025-01-09T01:30:00Z")).toBe("8 janv. 2025, 22:30");
    });

    it("shows the time of a timestamp, and of a reading taken at midnight", () => {
        process.env.TZ = "Indian/Reunion";
        const at = Date.UTC(2025, 0, 9, 11, 30);
        expect(formatFieldTextEscaped(field, at)).toBe("9 janv. 2025, 15:30");
        expect(formatFieldTextEscaped(field, "2025-01-09T00:00:00Z")).toBe("9 janv. 2025, 04:00");
        expect(formatFieldTextEscaped(field, "2025-01-09 08:15")).toBe("9 janv. 2025, 08:15");
    });

    it("writes the time as the language does", () => {
        process.env.TZ = "UTC";
        const english = { type: "date", locale: "en" } as unknown as RenderField;
        expect(formatFieldTextEscaped(english, "2025-01-09T15:30:00Z")).toMatch(
            /^Jan 9, 2025, 3:30\sPM$/
        );
    });

    it("adds no time to a date written without one, whatever its form", () => {
        process.env.TZ = "UTC";
        expect(formatFieldTextEscaped(field, "January 9, 2025")).toBe("9 janv. 2025");
    });

    it("takes a midnight written without a zone for a day", () => {
        process.env.TZ = "America/Cayenne";
        expect(formatFieldTextEscaped(field, "2025-01-09T00:00:00")).toBe("9 janv. 2025");
    });

    it("says a year or a month as they are given, without inventing a day", () => {
        process.env.TZ = "America/Cayenne";
        expect(formatFieldTextEscaped(field, "2025")).toBe("2025");
        expect(formatFieldTextEscaped(field, "2025-05")).toBe("mai 2025");
    });
});
