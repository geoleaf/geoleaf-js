/*!
 * @geoleaf/mcp — one row per value of a key
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The `aggregate` step of `prepare_data`: the rows that share a key become one, each other column
 * reduced by the function the step names for it. A closed list of functions, nothing evaluated.
 */

import { safeText } from "../net/sniff.js";
import { type Cell, type Table, column, numberOf } from "./data-table.js";
import { PrepareRefusal, type Step, exact, rounded, sumOf } from "./steps.js";

/** The functions, in the order their columns are written. */
const FUNCTIONS = ["sum", "max", "min", "mean", "first", "last"] as const;

type Reducer = (typeof FUNCTIONS)[number];

/** One result column: where it reads, how it reduces, the name it is written under. */
interface Result {
    readonly from: string;
    readonly by: Reducer;
    readonly name: string;
}

/** The numbers of a group reduced; `null` when the group holds none — but a sum, which is 0. */
function reduced(by: Exclude<Reducer, "first" | "last">, values: readonly number[]): Cell {
    if (by === "sum") return exact(sumOf(values));
    if (values.length === 0) return null;
    if (by === "mean") return rounded(sumOf(values) / values.length);
    let found = values[0] ?? 0;
    for (const v of values) if (by === "max" ? v > found : v < found) found = v;
    return found;
}

/** Whether a cell holds something: neither absent nor blank. */
function filled(cell: Cell | undefined): cell is Cell {
    return cell !== null && cell !== undefined && String(cell).trim() !== "";
}

/**
 * The result columns of a step. A column asked once keeps its name; asked by several functions,
 * each result is named `column_function`.
 */
function resultsOf(table: Table, step: Extract<Step, { op: "aggregate" }>): Result[] {
    const asked = FUNCTIONS.flatMap((by) => (step[by] ?? []).map((from) => ({ from, by })));
    const times = new Map<string, number>();
    for (const { from } of asked) times.set(column(table, from), (times.get(from) ?? 0) + 1);
    const results = asked.map(({ from, by }) => ({
        from,
        by,
        name: (times.get(from) ?? 0) > 1 ? `${from}_${by}` : from,
    }));
    const taken = new Set<string>([step.by]);
    for (const name of [...results.map((r) => r.name), ...(step.count ? [step.count] : [])]) {
        if (taken.has(name)) {
            throw new PrepareRefusal(
                "column-exists",
                "two columns of the result would bear the same name (see details.column)",
                { column: safeText(name) }
            );
        }
        taken.add(name);
    }
    return results;
}

/**
 * Groups the rows by a key. The geometry is dropped: a group of rows has no single geometry.
 *
 * @param table - The table.
 * @param step - The key, the columns each function takes — `sum`, `max`, `min`, `mean` over the
 *   cells that read as numbers, `first`, `last` over the filled cells, as written — and `count`,
 *   the name of a column holding the rows of each group.
 * @returns One row per key value, in order of first appearance: the key, the results in the order
 *   sum, max, min, mean, first, last, then the count. A group without a number has an empty
 *   maximum, minimum and mean, and a sum of 0. Refused, by a `PrepareError`: `unknown-column`;
 *   `column-exists` when two result columns would bear the same name.
 * @example
 * // The highest category each cyclone reached, and how many points its track has
 * aggregate(table, { op: "aggregate", by: "SID", max: ["USA_SSHS"], count: "points" });
 */
export function aggregate(table: Table, step: Extract<Step, { op: "aggregate" }>): Table {
    column(table, step.by);
    const results = resultsOf(table, step);
    const groups = new Map<string, { key: Cell; count: number; cells: Cell[][] }>();
    for (const row of table.rows) {
        const key = String(row.cells.get(step.by) ?? "");
        let group = groups.get(key);
        if (group === undefined) {
            group = { key: row.cells.get(step.by) ?? null, count: 0, cells: results.map(() => []) };
            groups.set(key, group);
        }
        group.count++;
        results.forEach((r, i) => {
            const cell = row.cells.get(r.from);
            if (filled(cell)) group.cells[i]?.push(cell);
        });
    }
    const rows = [...groups.values()].map((group) => {
        const cells = new Map<string, Cell>([[step.by, group.key]]);
        results.forEach((r, i) => {
            const held = group.cells[i] ?? [];
            if (r.by === "first") cells.set(r.name, held[0] ?? null);
            else if (r.by === "last") cells.set(r.name, held[held.length - 1] ?? null);
            else {
                const numbers = held.map((c) => numberOf(c)).filter((n): n is number => n !== null);
                cells.set(r.name, reduced(r.by, numbers));
            }
        });
        if (step.count !== undefined) cells.set(step.count, group.count);
        return { cells };
    });
    const columns = [step.by, ...results.map((r) => r.name), ...(step.count ? [step.count] : [])];
    return { columns, rows };
}
