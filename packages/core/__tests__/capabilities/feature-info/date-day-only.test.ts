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

    it("still shows an instant in the reader's own time zone", () => {
        process.env.TZ = "America/Cayenne";
        expect(formatFieldTextEscaped(field, "2025-01-09T01:30:00Z")).toBe("8 janv. 2025");
    });
});
