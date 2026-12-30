import { describe, expect, it } from "vitest";

import { readCsv } from "../data/data-table.js";
import { countSteps, cutDate, datesIn, isMapDate, orderOf, toMapDate } from "../data/dates.js";
import { dates } from "../data/steps-dates.js";
import { sampleCsv } from "../net/sniff.js";

describe("isMapDate", () => {
    it.each([
        "2010",
        "2010-03",
        "2010-03-12",
        "2010-03-12T14:30",
        "2010-03-12 14:30:05.123+02:00",
        "2010-03-12T14:30Z",
        2010,
        1268352000000,
    ])("reads %j", (cell) => expect(isMapDate(cell)).toBe(true));

    it.each([
        "",
        null,
        "12/03/2010",
        "2010-13",
        "2010-02-30",
        "2010-03T14:30",
        "2010-03-12T4:30",
        "2010-03-12T25:00",
        "20100312",
        "1268352000000",
        12,
        1268352000,
        `2010-03-12T14:30:05.${"1".repeat(60)}`,
    ])("refuses %j", (cell) => expect(isMapDate(cell)).toBe(false));
});

describe("toMapDate", () => {
    it.each([
        ["12/03/2010", "DMY", "2010-03-12"],
        ["12/03/2010", "MDY", "2010-12-03"],
        ["1.4.1998", "DMY", "1998-04-01"],
        ["2010/03/12", "DMY", "2010-03-12"],
        ["12/03/2010 4:30", "DMY", "2010-03-12T04:30:00Z"],
        ["12/03/2010 14:30:05+02:00", "DMY", "2010-03-12T14:30:05+02:00"],
        ["20100312", "DMY", "2010-03-12"],
        ["201003", "DMY", "2010-03"],
        [1268352000, "DMY", "2010-03-12T00:00:00Z"],
        [1268352000000, "DMY", "2010-03-12T00:00:00Z"],
        ["2010", "DMY", "2010"],
    ] as const)("writes %j (%s) as %j", (cell, order, date) =>
        expect(toMapDate(cell, order)).toBe(date)
    );

    it.each(["31/02/2010", "12/03/10", "inconnu", "", "12/03-2010", "2010-03-12 at noon", "42"])(
        "reads no date in %j",
        (cell) => expect(toMapDate(cell, "DMY")).toBeNull()
    );

    it("writes only what the map reads", () => {
        for (const cell of ["12/03/2010 4:30", 1268352000, "201003", "20100312"]) {
            expect(isMapDate(toMapDate(cell, "DMY"))).toBe(true);
        }
    });
});

describe("orderOf", () => {
    it("tells the day from the month once one is past the twelfth", () => {
        expect(orderOf(["01/02/2010", "25/04/2011"])).toBe("DMY");
        expect(orderOf(["01/02/2010", "04/25/2011"])).toBe("MDY");
        expect(orderOf(["2010-03-12"])).toBe("YMD");
    });

    it("does not guess, nor choose between two dates that disagree", () => {
        expect(orderOf(["01/02/2010", "03/04/2011"])).toBeNull();
        expect(orderOf(["25/04/2010", "04/25/2011"])).toBeNull();
    });
});

describe("datesIn", () => {
    it("finds the columns of dates, and says which need rewriting", () => {
        const found = datesIn([
            { name: "date_iso", samples: ["2010-03-12", null] },
            { name: "debut", samples: ["12/03/2010", "25/04/2011"] },
            { name: "fin", samples: ["01/02/2010"] },
            { name: "annee", samples: [1990, 2000] },
            { name: "population", samples: [1990, 2000] },
            { name: "insee", samples: ["01001", "97302"] },
            { name: "nom", samples: ["Aix"] },
        ]);
        expect(found).toEqual({
            dates: [
                { column: "date_iso", ready: true },
                { column: "debut", ready: false, order: "DMY" },
                { column: "fin", ready: false },
                { column: "annee", ready: true },
            ],
        });
    });

    it("finds the columns named after a date, from two of them", () => {
        const names = ["code", "y2000", "y1990", "y2010", "pop_2020", "v2010_06", "v2010_07"];
        expect(datesIn(names.map((name) => ({ name, samples: [1] })))).toEqual({
            columnsPerDate: [
                { prefix: "y", from: "1990", to: "2010", count: 3 },
                { prefix: "v", from: "2010-06", to: "2010-07", count: 2 },
            ],
        });
    });

    it("tells them of a CSV as it is inspected", () => {
        const sample = sampleCsv("id;date_debut\n1;12/03/2010\n2;25/04/2011\n");
        expect(sample).toMatchObject({
            timeline: { dates: [{ column: "date_debut", ready: false, order: "DMY" }] },
        });
        expect(sampleCsv("id;nom\n1;a\n")).not.toHaveProperty("timeline");
    });
});

describe("cutDate and countSteps", () => {
    it("keeps no more than asked", () => {
        expect(cutDate("2010-03-12T14:30:00Z", "year")).toBe("2010");
        expect(cutDate("2010", "day")).toBe("2010");
    });

    it("counts the dates of a regular step", () => {
        expect(countSteps("2001", "2024", "P1Y")).toBe(24);
        expect(countSteps("2010-01-01", "2010-01-31", "P1D")).toBe(31);
        expect(countSteps("2010-01-01", "2010-01-02", "PT6H")).toBe(5);
    });
});

describe("the dates step", () => {
    const table = readCsv("id,debut\n1,12/03/2010\n2,25/04/2011\n3,\n4,inconnu\n");

    it("rewrites a column, empties what is no date and says so", () => {
        const out = dates(table, { op: "dates", column: "debut" });
        expect(out.table.rows.map((r) => r.cells.get("debut"))).toEqual([
            "2010-03-12",
            "2011-04-25",
            null,
            null,
        ]);
        expect(out.report).toEqual({
            dates: 2,
            empty: 1,
            unreadable: 1,
            firstUnreadable: "inconnu",
        });
    });

    it("writes a new column at a coarser precision, the source kept", () => {
        const out = dates(table, { op: "dates", column: "debut", precision: "year", to: "an" });
        expect(out.table.columns).toEqual(["id", "debut", "an"]);
        expect(out.table.rows[0]?.cells.get("an")).toBe("2010");
        expect(out.table.rows[0]?.cells.get("debut")).toBe("12/03/2010");
    });

    it("refuses to guess the order, then takes the one given", () => {
        const unclear = readCsv("d\n01/02/2010\n");
        expect(() => dates(unclear, { op: "dates", column: "d" })).toThrow(
            expect.objectContaining({ code: "ambiguous-dates" })
        );
        const out = dates(unclear, { op: "dates", column: "d", order: "MDY" });
        expect(out.table.rows[0]?.cells.get("d")).toBe("2010-01-02");
    });

    it("refuses a column without a date, a name taken, an unknown column", () => {
        const code = (step: object) => {
            try {
                dates(table, { op: "dates", column: "id", ...step });
            } catch (err) {
                return (err as { code: string }).code;
            }
            return null;
        };
        expect(code({})).toBe("no-date");
        expect(code({ to: "debut" })).toBe("column-exists");
        expect(code({ column: "nope" })).toBe("unknown-column");
    });
});
