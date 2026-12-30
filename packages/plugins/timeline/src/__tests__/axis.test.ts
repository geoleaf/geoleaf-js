/*!
 * @geoleaf-plugins/timeline — Tests: the axis
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { describe, expect, it } from "vitest";
import {
    MAX_STEPS,
    WHOLE,
    buildAxis,
    isShownAt,
    presentOn,
    readStride,
    stateAt,
    stepIndexAt,
} from "../axis.js";
import { readTime, shortIso, type Period } from "../time-value.js";

const at = (value: string): Period => {
    const period = readTime(value);
    if (!period) throw new Error(value);
    return period;
};
const axis = (dates: string[], step: string | null = null) => {
    const outcome = buildAxis(dates.map(at), { ...WHOLE, step });
    if (!outcome.ok) throw new Error(outcome.reason);
    return outcome.steps;
};
const starts = (dates: string[], step: string | null = null) =>
    axis(dates, step).map((s) => shortIso(s.start));

describe("buildAxis", () => {
    it("holds each date once, in order, whatever the order they come in", () => {
        expect(starts(["2012", "2010", "2012", "2011"])).toEqual(["2010", "2011", "2012"]);
    });

    it("runs each step to the next one, and the last to the end of what it holds", () => {
        const steps = axis(["1950", "2000"]);
        expect(steps.map((s) => shortIso(s.end))).toEqual(["2000", "2001"]);
    });

    it("names a step by the finest date that starts there", () => {
        expect(axis(["2010", "2010-01", "2010-02"]).map((s) => s.precision)).toEqual([
            "month",
            "month",
        ]);
    });

    it("follows a regular step, in calendar months", () => {
        expect(starts(["2010-05-12", "2012"], "P1Y")).toEqual(["2010", "2011", "2012"]);
        expect(starts(["2010-11-30", "2011-01-02"], "P1M")).toEqual(["2010-11", "2010-12", "2011"]);
        expect(starts(["2010-01-01T05:10", "2010-01-01T12:00"], "PT6H")).toHaveLength(2);
    });

    it("cuts on the calendar: quarters, half-years, weeks from Monday", () => {
        expect(starts(["2010-05-12", "2010-12-01"], "P3M")).toEqual([
            "2010-04",
            "2010-07",
            "2010-10",
        ]);
        expect(starts(["2010-05-12", "2010-12-01"], "P6M")).toEqual(["2010", "2010-07"]);
        expect(starts(["2010-05-12", "2010-05-18"], "P1W")).toEqual(["2010-05-10", "2010-05-17"]);
        expect(axis(["2010-05-12"], "P3M")[0]?.unit).toBe("quarter");
    });

    it("runs between two dates, both included", () => {
        const between = (step: string | null, start: string | null, end: string | null) => {
            const outcome = buildAxis(["2010", "2011", "2012", "2013"].map(at), {
                step,
                start,
                end,
            });
            return outcome.ok ? outcome.steps.map((s) => shortIso(s.start)) : outcome.reason;
        };
        expect(between(null, "2011", "2012")).toEqual(["2011", "2012"]);
        expect(between(null, "2011-06", null)).toEqual(["2011", "2012", "2013"]);
        // A regular step goes beyond the data when asked to.
        expect(between("P1Y", "2008", "2011")).toEqual(["2008", "2009", "2010", "2011"]);
        expect(between("P6M", "2012-08", "2013-02")).toEqual(["2012-07", "2013"]);
        expect(between(null, "1990", "1995")).toBe("outside");
        expect(between("P1Y", "2013", "2010")).toBe("reversed");
        expect(between(null, "12/03/2010", null)).toBe("bad-bound");
    });

    it("says why there is none", () => {
        expect(buildAxis([])).toMatchObject({ ok: false, reason: "empty" });
        expect(buildAxis([at("2010")], { ...WHOLE, step: "1 year" })).toMatchObject({
            ok: false,
            reason: "bad-step",
        });
        expect(buildAxis([at("1900"), at("2020")], { ...WHOLE, step: "P1D" })).toMatchObject({
            ok: false,
            reason: "too-many",
            count: MAX_STEPS + 1,
        });
    });

    it.each(["P0D", "P1Y2M", "PT1S", "P1H", "PT1D", "", null, 1])("refuses the step %j", (step) => {
        expect(readStride(step)).toBeNull();
    });
});

describe("what shows at a step", () => {
    const months = axis(["2010", ...[..."123456789"].map((m) => `2010-0${m}`)]);

    it("keeps a year under each of its months", () => {
        expect(months.every((step) => isShownAt(at("2010"), step, false))).toBe(true);
        expect(months.map((step) => isShownAt(at("2010-03"), step, false)).indexOf(true)).toBe(2);
        expect(months.filter((step) => isShownAt(at("2010-03"), step, false))).toHaveLength(1);
    });

    it("keeps what appeared when it adds up", () => {
        expect(months.filter((step) => isShownAt(at("2010-03"), step, true))).toHaveLength(7);
    });

    it("holds a state until the next one, or only for its own period", () => {
        const states = [at("2000"), at("2005")];
        const steps = axis(["1999", "2000", "2003", "2005", "2009"]);
        expect(steps.map((s) => stateAt(states, s, true))).toEqual([-1, 0, 0, 1, 1]);
        expect(steps.map((s) => stateAt(states, s, false))).toEqual([-1, 0, -1, 1, -1]);
    });

    it("finds the step of an instant, and the nearest end outside the axis", () => {
        const steps = axis(["2000", "2010"]);
        const find = (date: string) => stepIndexAt(steps, at(date).start);
        expect([find("1990"), find("2004"), find("2010"), find("2030")]).toEqual([0, 0, 1, 1]);
    });
});

describe("presentOn", () => {
    const days = () => axis(["2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30"]);
    const on = (now: string) => presentOn(days(), Date.parse(now));

    it("falls between two dates, at its hour", () => {
        expect(on("2026-12-27T12:00:00Z")).toEqual({ share: 1.5 / 4, isWithin: true });
        expect(on("2026-12-26T00:00:00Z")).toEqual({ share: 0, isWithin: true });
    });

    it("has no place before the first date, where everything is still to come", () => {
        expect(on("2026-01-01T00:00:00Z")).toEqual({ share: 0, isWithin: false });
    });

    it("is not looked for when nothing is still to come", () => {
        expect(on("2026-12-30T00:00:00Z")).toBeNull();
        expect(on("2030-01-01T00:00:00Z")).toBeNull();
        expect(presentOn([], 0)).toBeNull();
    });
});
