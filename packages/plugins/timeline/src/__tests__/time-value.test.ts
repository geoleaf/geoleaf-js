/*!
 * @geoleaf-plugins/timeline — Tests: reading a date
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { describe, expect, it } from "vitest";
import { readTime, shortIso } from "../time-value.js";

const span = (value: unknown): string[] | null => {
    const period = readTime(value);
    return period && [period.start, period.end].map((t) => new Date(t).toISOString().slice(0, 19));
};

describe("readTime", () => {
    it("takes the precision written as the length of the period", () => {
        expect(span("2010")).toEqual(["2010-01-01T00:00:00", "2011-01-01T00:00:00"]);
        expect(span("2010-12")).toEqual(["2010-12-01T00:00:00", "2011-01-01T00:00:00"]);
        expect(span("2012-02-29")).toEqual(["2012-02-29T00:00:00", "2012-03-01T00:00:00"]);
        expect(span("2010-03-05T14:30")).toEqual(["2010-03-05T14:30:00", "2010-03-05T14:31:00"]);
        expect(span("2010-03-05 14:30:10.5Z")).toEqual([
            "2010-03-05T14:30:10",
            "2010-03-05T14:30:11",
        ]);
    });

    it("reads a year and milliseconds as numbers", () => {
        expect(span(1950)).toEqual(span("1950"));
        expect(readTime(1_267_747_200_000)?.start).toBe(Date.UTC(2010, 2, 5));
        expect(readTime(-631_152_000_000)?.start).toBe(Date.UTC(1950, 0, 1));
    });

    it("applies an offset, and reads a time without one as UTC", () => {
        expect(span("2010-01-01T00:30:00+02:00")?.[0]).toBe("2009-12-31T22:30:00");
        expect(span("2010-01-01T00:30:00-0300")?.[0]).toBe("2010-01-01T03:30:00");
        expect(span("2010-01-01T00:30:00")?.[0]).toBe("2010-01-01T00:30:00");
    });

    it("keeps the first century where it is", () => {
        expect(span("0079")?.[0]).toBe("0079-01-01T00:00:00");
    });

    it.each([
        "12/03/2010", // 12 March, or 3 December
        "2010-02-31",
        "2010-00",
        "2010-13",
        "2010-01-00",
        "2010-01-01T24:00",
        "2010-01-01T10:60",
        "2010-01-01T10:00+15:00",
        "20100305",
        "2010-3",
        "10",
        "",
        "n/a",
        "2010; DROP",
        2010.5,
        12_345,
        1_267_747_200, // seconds
        1e17,
        NaN,
        null,
        undefined,
        true,
        ["2010"],
        { toString: () => "2010" },
    ])("refuses %j", (value) => {
        expect(readTime(value)).toBeNull();
    });
});

describe("shortIso", () => {
    it("writes the shortest date that names the instant", () => {
        expect(shortIso(Date.UTC(2010, 0, 1))).toBe("2010");
        expect(shortIso(Date.UTC(2010, 2, 1))).toBe("2010-03");
        expect(shortIso(Date.UTC(2010, 2, 5))).toBe("2010-03-05");
        expect(shortIso(Date.UTC(2010, 2, 5, 14, 30))).toBe("2010-03-05T14:30:00Z");
    });
});
