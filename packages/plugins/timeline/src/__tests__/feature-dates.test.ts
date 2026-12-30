/*!
 * @geoleaf-plugins/timeline — Tests: features by date
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { featureFilter } from "@maplibre/maplibre-gl-style-spec";
import { describe, expect, it } from "vitest";
import { buildAxis, type AxisStep } from "../axis.js";
import { readDeclaration, type FeatureTime } from "../declaration.js";
import {
    axisPeriods,
    comparedFilter,
    listedFilter,
    readFeatureDates,
    type FilterExpression,
} from "../feature-dates.js";
import { shortIso } from "../time-value.js";

type Row = Record<string, unknown>;

const declare = (block: Row): FeatureTime => {
    const outcome = readDeclaration(block);
    if (!outcome.ok || outcome.declaration.kind !== "features") throw new Error("not features");
    return outcome.declaration;
};

/** The ids the map engine itself keeps: the filter is judged by what runs it. */
const kept = (filter: FilterExpression, rows: Row[]): unknown[] => {
    const compiled = featureFilter(filter as Parameters<typeof featureFilter>[0], "test");
    return rows
        .filter((properties) => compiled.filter({ zoom: 5 }, { type: 1, properties } as never))
        .map((row) => row["id"]);
};

const timeline = (rows: Row[], block: Row) => {
    const declaration = declare(block);
    const dates = readFeatureDates(
        rows.map((properties) => ({ properties })),
        declaration
    );
    const axis = buildAxis(axisPeriods(dates));
    if (!axis.ok) throw new Error(axis.reason);
    const show = (filterOf: (step: AxisStep) => FilterExpression) =>
        Object.fromEntries(axis.steps.map((s) => [shortIso(s.start), kept(filterOf(s), rows)]));
    return {
        dates,
        listed: show((step) => listedFilter(declaration, dates, step)),
        compared: show((step) => comparedFilter(declaration, step)),
    };
};

describe("features that carry one date", () => {
    const rows = [
        { id: 1, date: "2010-05-01" },
        { id: 2, date: "2010-05-01" },
        { id: 3, date: "2010-06" },
        { id: 4, date: "" },
        { id: 5, date: null },
        { id: 6 },
        { id: 7, date: "05/07/2010" },
    ];

    it("shows every feature of the date, and none that has no readable one", () => {
        const { listed, compared, dates } = timeline(rows.slice(0, 6), { field: "date" });
        expect(listed).toEqual({ "2010-05": [1, 2], "2010-06": [3] });
        expect(compared).toEqual(listed);
        expect(dates.unreadable.count).toBe(3);
    });

    it("counts what does not read, with an example", () => {
        const { dates, listed } = timeline(rows, { field: "date" });
        expect(dates.unreadable).toEqual({ count: 4, property: "date", example: "05/07/2010" });
        expect(Object.values(listed).flat()).not.toContain(7);
    });

    it("adds up when asked", () => {
        const { listed, compared } = timeline(rows.slice(0, 6), {
            field: "date",
            cumulative: true,
        });
        expect(listed).toEqual({ "2010-05": [1, 2], "2010-06": [1, 2, 3] });
        expect(compared).toEqual(listed);
    });

    it("reads years and milliseconds written as numbers", () => {
        const years = [
            { id: 1, y: 2010 },
            { id: 2, y: 2011 },
        ];
        expect(timeline(years, { field: "y" }).listed).toEqual({ "2010": [1], "2011": [2] });
        expect(timeline(years, { field: "y" }).compared).toEqual({ "2010": [1], "2011": [2] });
        const ms = [{ id: 1, t: Date.UTC(2010, 0, 1) }];
        expect(timeline(ms, { field: "t" }).listed).toEqual({ "2010": [1] });
    });
});

describe("features with a start and an end", () => {
    const rows = [
        { id: 1, a: "2010", b: "2011" },
        { id: 2, a: "2011", b: "2014" },
        { id: 3, a: "2012", b: null },
        { id: 4, a: "2010", b: "someday" },
    ];

    it("shows each from its start to its end, and one without an end to the last stop", () => {
        const { listed, compared, dates } = timeline(rows, { start: "a", end: "b" });
        expect(listed).toEqual({ "2010": [1], "2011": [1, 2], "2012": [2, 3] });
        expect(dates.unreadable).toEqual({ count: 1, property: "b", example: "someday" });
        expect(timeline(rows.slice(0, 3), { start: "a", end: "b" }).compared).toEqual(listed);
        expect(compared["2010"]).toContain(1);
    });

    it("stops where something goes", () => {
        const { listed } = timeline(
            [
                { id: 1, a: "2010", b: "2010" },
                { id: 2, a: "2010", b: "2020" },
            ],
            { start: "a", end: "b" }
        );
        expect(listed).toEqual({ "2010": [1, 2], "2011": [2] });
    });
});

it("hides everything, without an engine error, at a step no feature has", () => {
    const declaration = declare({ field: "date" });
    const dates = readFeatureDates([], declaration);
    const step = { start: 0, end: 1, precision: "day" } as const;
    expect(kept(listedFilter(declaration, dates, step), [{ id: 1, date: "2010" }])).toEqual([]);
});
