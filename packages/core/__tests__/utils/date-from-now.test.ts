/**
 * A date written from now: read at the opening of the map, on the grid of its step, in UTC.
 */
import { describe, expect, it } from "vitest";
import { Utils } from "../../src/kernel-exports.js";
import { dateFromNow } from "../../src/utils/general/date-from-now.js";

/** A Sunday evening. */
const NOW = Date.parse("2026-12-27T22:10:31.250Z");

describe("dateFromNow", () => {
    it.each([
        ["now", undefined, "2026-12-27T22:10:00Z"],
        ["now-P7D", undefined, "2026-12-20"],
        ["now-P1W", undefined, "2026-12-20"],
        ["now+PT6H", undefined, "2026-12-28T04:10:00Z"],
        ["now-PT30M", undefined, "2026-12-27T21:40:00Z"],
        ["now-P1Y", undefined, "2025-12-27"],
        [" now ", "P1D", "2026-12-27"],
        ["now+PT6H", "PT6H", "2026-12-28T00:00:00Z"],
        ["now+P5D", "PT6H", "2027-01-01T18:00:00Z"],
        ["now-PT6H", "PT30M", "2026-12-27T16:00:00Z"],
        ["now-P7D", "P1D", "2026-12-20"],
        ["now-P2W", "P1W", "2026-12-07"],
        ["now-P2M", "P1M", "2026-10"],
        ["now", "P3M", "2026-10"],
        ["now-P3M", "P6M", "2026-07"],
        ["now", "P5M", "2026-12"],
        ["now+P1Y", "P1Y", "2027"],
    ])("reads %s at the step %s as %s", (value, step, expected) => {
        expect(dateFromNow(value, step, NOW)).toBe(expected);
    });

    it("stays in the month it is moved to", () => {
        const last = Date.parse("2026-03-31T12:00:00Z");
        expect(dateFromNow("now-P1M", undefined, last)).toBe("2026-02-28");
        expect(dateFromNow("now-P1M", "P1M", last)).toBe("2026-02");
    });

    it("changes day at midnight UTC, whatever the clock of the visitor", () => {
        expect(dateFromNow("now", "P1D", Date.parse("2026-12-31T23:59:59Z"))).toBe("2026-12-31");
        expect(dateFromNow("now", "P1D", Date.parse("2027-01-01T00:00:00Z"))).toBe("2027-01-01");
    });

    it.each(["2010", 2010, null, "now-7D", "now+P1DT6H", "nowhere", "now-PT1D", "now-P0D", "Now"])(
        "leaves %j as it is",
        (value) => {
            expect(dateFromNow(value, "P1D", NOW)).toBe(value);
        }
    );

    it("does not write a year of five digits", () => {
        expect(dateFromNow("now+P9999Y", undefined, NOW)).toBe("now+P9999Y");
        expect(dateFromNow("now-P9999Y", undefined, NOW)).toBe("now-P9999Y");
    });

    it("is lent to the plugins", () => {
        expect(Utils.dateFromNow("2010")).toBe("2010");
    });
});
