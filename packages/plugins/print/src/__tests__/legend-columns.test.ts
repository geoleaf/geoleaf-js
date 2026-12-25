/*!
 * @geoleaf-plugins/print — Printed legend: columns
 */
import { describe, it, expect } from "vitest";
import { packColumns, type LegendRow } from "../overlays/legend-columns.js";

interface Named extends LegendRow {
    name: string;
}
const row = (name: string, heightMm = 5): Named => ({
    name,
    heightMm,
    gapMm: 1,
    isHeading: false,
});
const heading = (name: string): Named => ({ ...row(name, 3), isHeading: true });
/** A layer of `n` entries under its name. */
const layer = (name: string, n: number): Named[] => [
    heading(name),
    ...Array.from({ length: n }, (_, i) => row(`${name}${i + 1}`)),
];

/** The names in each column, from top to bottom. */
function columnsOf(blocks: Named[][], columns: number, maxMm = 1000): string[] {
    const { rows } = packColumns(blocks, columns, maxMm);
    return Array.from({ length: columns }, (_, c) =>
        rows
            .filter((r) => r.column === c)
            .map((r) => r.row.name)
            .join(" ")
    );
}

describe("packColumns", () => {
    it("shares layers out between the columns, none cut", () => {
        const blocks = [layer("a", 2), layer("b", 2), layer("c", 2)];
        expect(columnsOf(blocks, 3)).toEqual(["a a1 a2", "b b1 b2", "c c1 c2"]);
    });

    it("cuts a long layer when it spares much height, never after its name", () => {
        const [first = "", second = ""] = columnsOf([layer("a", 10)], 2);
        expect(first.split(" ")).toHaveLength(6);
        expect(second).toBe("a6 a7 a8 a9 a10");
        expect(columnsOf([layer("a", 1), layer("b", 1)], 2, 9.5)).toEqual(["a a1", "b b1"]);
    });

    it("says how many entries the height does not hold, headings aside", () => {
        const packed = packColumns([layer("a", 3), layer("b", 3)], 1, 21);
        expect(packed.rows.map((r) => r.row.name)).toEqual(["a", "a1", "a2", "a3"]);
        expect(packed.left).toBe(3);
        expect(packed.heightMm).toBe(21);
    });

    // Whatever the legend: nothing lost, nothing over the bound, nothing over anything else.
    it("🛑 loses no row, passes no bound and overlaps nothing, over 400 legends", () => {
        let seed = 7;
        const random = (n: number): number => {
            seed = (seed * 48271) % 2147483647;
            return seed % n;
        };
        for (let run = 0; run < 400; run++) {
            const blocks = Array.from({ length: 1 + random(9) }, (_, b) => [
                heading(`h${b}`),
                ...Array.from({ length: 1 + random(12) }, () => row("e", 2 + random(9))),
            ]);
            const max = 12 + random(120);
            const columns = 1 + random(6);
            const { rows, left, heightMm } = packColumns(blocks, columns, max);
            const all = blocks.flat().filter((r) => !r.isHeading).length;
            expect(rows.filter((r) => !r.row.isHeading).length + left).toBe(all);
            expect(heightMm).toBeLessThanOrEqual(max);
            const bottoms = new Map<number, number>();
            for (const [i, { row: r, column, topMm }] of rows.entries()) {
                expect(column).toBeLessThan(columns);
                expect(topMm).toBeGreaterThanOrEqual(bottoms.get(column) ?? 0);
                expect(topMm + r.heightMm).toBeLessThanOrEqual(heightMm + 1e-9);
                bottoms.set(column, topMm + r.heightMm);
                if (r.isHeading) expect(rows[i + 1]?.column).toBe(column);
            }
        }
    });
});
