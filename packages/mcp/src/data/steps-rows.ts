/*!
 * @geoleaf/mcp — prepare_data steps on rows and cells: filter, extract, pivot
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The steps that keep some rows, cut a code out of a cell, rewrite values, or turn a long series into one column
 * per value. Like every step they are typed objects: a client names columns and gives values,
 * never a pattern or an expression — so a crafted step costs one pass over the table, and nothing
 * it holds is run.
 *
 * - `filter` — keep the rows whose column equals a value, is one of a list, or lies in a range;
 * - `extract` — the part of a code after a separator, a slice, zeros added in front
 *   (`FR_LFPG` → `LFPG`, `1001` → `01001`);
 * - `recode` — values rewritten by a table of correspondence;
 * - `pivot` — a long table (one row per place and year) made wide (one column per year).
 */

import { isUnsafeKey } from "@geoleaf/profile-kit";

import { MAX_PATH, boundedText, safeText } from "../net/sniff.js";
import {
    type Cell,
    MAX_COLUMNS,
    PrepareError,
    type Row,
    type Table,
    column,
    numberOf,
} from "./data-table.js";
import { PrepareRefusal, type Step, type StepReport } from "./steps.js";

/** The longest column name a pivot writes; a longer value is refused, not cut into a clash. */
const MAX_NAME = 128;

function textOf(cell: Cell | undefined): string {
    return cell === null || cell === undefined ? "" : String(cell).trim();
}

/**
 * The test one filter applies to a cell.
 *
 * @param step - The filter.
 * @returns The test: whether the filter selects the cell, `not` left to the caller. Refused, by a
 *   {@link PrepareError} `bad-step`, with no test, two tests, or `min > max`.
 */
export function matcher(
    step: Extract<Step, { op: "filter" }>
): (cell: Cell | undefined) => boolean {
    const forms = [
        step.equals !== undefined,
        step.in !== undefined,
        step.min !== undefined || step.max !== undefined,
    ];
    if (forms.filter(Boolean).length !== 1) {
        throw new PrepareError(
            "bad-step",
            "a filter takes exactly one of: equals, in, or a range (min and/or max)"
        );
    }
    if (step.equals !== undefined) {
        const wanted = String(step.equals).trim();
        return (cell) => textOf(cell) === wanted;
    }
    if (step.in !== undefined) {
        const wanted = new Set(step.in.map((v) => String(v).trim()));
        return (cell) => wanted.has(textOf(cell));
    }
    const { min, max } = step;
    if (min !== undefined && max !== undefined && min > max) {
        throw new PrepareError("bad-step", "a filter's min is greater than its max");
    }
    return (cell) => {
        const n = numberOf(cell ?? null);
        return n !== null && (min === undefined || n >= min) && (max === undefined || n <= max);
    };
}

/**
 * Keeps the rows a test on one column selects — or drops them, with `not`.
 *
 * @param table - The table.
 * @param step - The column and one test: `equals`, `in`, or a range `min`/`max` (a cell that is
 *   not a number is outside every range).
 * @returns The rows kept, and how many were dropped. Refused, by a {@link PrepareError}:
 *   `unknown-column`; `bad-step` with no test, two tests, or `min > max`.
 * @example
 * filter(table, { op: "filter", column: "dep", in: ["971", "972", "973", "974", "976"] });
 */
export function filter(
    table: Table,
    step: Extract<Step, { op: "filter" }>
): { table: Table; report: StepReport } {
    column(table, step.column);
    const test = matcher(step);
    const shouldMatch = step.not !== true;
    const rows = table.rows.filter((row) => test(row.cells.get(step.column)) === shouldMatch);
    return {
        table: { columns: table.columns, rows },
        report: { kept: rows.length, dropped: table.rows.length - rows.length },
    };
}

/**
 * Rewrites the values of a column by a closed table of correspondence: a cell equal to a pair's
 * first value — compared as trimmed text — is written as its second. The step that makes the
 * codes of two sources agree (`GR` here, `EL` there) or translates a short list of categories.
 *
 * @param table - The table.
 * @param step - The column, the pairs, `others` for the cells no pair lists (kept by default, or
 *   emptied), and `to`, a new column, when the source must stay.
 * @returns The table, and how many cells a pair rewrote and how many none did. Refused, by a
 *   {@link PrepareError}: `unknown-column`; `column-exists` when `to` names a column the table
 *   has.
 * @example
 * recode(table, { op: "recode", column: "iso", values: [["GR", "EL"], ["GB", "UK"]] });
 */
export function recode(
    table: Table,
    step: Extract<Step, { op: "recode" }>
): { table: Table; report: StepReport } {
    column(table, step.column);
    const target = step.to ?? step.column;
    if (step.to !== undefined && table.columns.includes(step.to)) {
        throw new PrepareRefusal(
            "column-exists",
            "the new column is one the table already has (see details.column)",
            { column: safeText(step.to) }
        );
    }
    const pairs = new Map<string, Cell>();
    for (const [from, to] of step.values) pairs.set(String(from).trim(), to);
    let recoded = 0;
    const rows = table.rows.map((row) => {
        const cell = row.cells.get(step.column);
        const key = textOf(cell);
        const isListed = pairs.has(key);
        if (isListed) recoded++;
        const cells = new Map(row.cells);
        cells.set(
            target,
            isListed ? (pairs.get(key) ?? null) : step.others === "empty" ? null : (cell ?? null)
        );
        return row.geometry === undefined ? { cells } : { cells, geometry: row.geometry };
    });
    const columns = step.to === undefined ? table.columns : [...table.columns, step.to];
    return { table: { columns, rows }, report: { recoded, unchanged: rows.length - recoded } };
}

/** One cell cut as an extract step says; `null` stays `null`. */
function cut(cell: Cell | undefined, step: Extract<Step, { op: "extract" }>): Cell {
    if (cell === null || cell === undefined) return null;
    let text = String(cell).trim();
    if (step.after !== undefined) {
        const at = text.indexOf(step.after);
        text = at < 0 ? text : text.slice(at + step.after.length);
    }
    if (step.from !== undefined || step.length !== undefined) {
        const from = step.from ?? 0;
        text = text.slice(from, step.length === undefined ? undefined : from + step.length);
    }
    if (step.pad !== undefined) text = text.padStart(step.pad, "0");
    return text;
}

/**
 * Cuts a code out of each cell of a column: the part after a separator, then a slice, then zeros
 * in front. The result is text — `01001` must keep its zero to join.
 *
 * @param table - The table.
 * @param step - The column, the cuts (at least one), and `to`, a new column, when the source must
 *   stay.
 * @returns The table, the column cut in place or added.
 * @throws {PrepareError} `unknown-column`; `bad-step` without a cut; `column-exists` when `to`
 *   names a column the table has.
 * @example
 * extract(table, { op: "extract", column: "rep_airp", after: "_" }); // "FR_LFPG" → "LFPG"
 * extract(table, { op: "extract", column: "insee", pad: 5 }); // "1001" → "01001"
 */
export function extract(table: Table, step: Extract<Step, { op: "extract" }>): Table {
    column(table, step.column);
    if ([step.after, step.from, step.length, step.pad].every((v) => v === undefined)) {
        throw new PrepareError("bad-step", "an extract takes after, from, length or pad");
    }
    const target = step.to ?? step.column;
    if (step.to !== undefined && table.columns.includes(step.to)) {
        throw new PrepareRefusal(
            "column-exists",
            "the extract's new column is one the table already has (see details.column)",
            { column: safeText(step.to) }
        );
    }
    const rows = table.rows.map((row): Row => {
        const cells = new Map(row.cells);
        cells.set(target, cut(row.cells.get(step.column), step));
        return row.geometry === undefined ? { cells } : { cells, geometry: row.geometry };
    });
    const columns = step.to === undefined ? table.columns : [...table.columns, step.to];
    return { columns, rows };
}

/** The pivot's column names, in a stable order: numerically when every value is a number. */
function pivotColumns(values: readonly string[]): string[] {
    const areNumbers = values.every((v) => numberOf(v) !== null);
    return [...values].sort((a, b) =>
        areNumbers ? (numberOf(a) ?? 0) - (numberOf(b) ?? 0) : a < b ? -1 : a > b ? 1 : 0
    );
}

/** Refuses a column name a pivot would write when it is unsafe, too long, or the index's. */
function checkPivotName(name: string, index: string): void {
    if (name.length > MAX_NAME || isUnsafeKey(name) || name === index) {
        throw new PrepareRefusal(
            "bad-column-name",
            "a value of the pivot's columns cannot be a column name: too long, reserved, or the index's (see details.value); add a prefix",
            { value: boundedText(name, MAX_PATH) }
        );
    }
}

/**
 * Makes a long table wide: one row per value of `index`, one column per value of `columns`,
 * holding `values` — a number when it reads as one. The other columns are dropped; a row's
 * geometry is the first its index met.
 *
 * @param table - The long table.
 * @param step - The index, the column whose values become columns, the column of values, and a
 *   `prefix` for the new names (`y` gives `y2021`).
 * @returns The wide table, and how many rows were skipped (an empty index or column) or written
 *   over (a second value for the same cell: the last one is kept).
 * @throws {PrepareError} `unknown-column`; `too-many-columns` past {@link MAX_COLUMNS}, counted
 *   before any row is built; `bad-column-name`.
 * @example
 * // geo, TIME_PERIOD, OBS_VALUE → geo, y2005 … y2024
 * pivot(table, { op: "pivot", index: "geo", columns: "TIME_PERIOD", values: "OBS_VALUE", prefix: "y" });
 */
export function pivot(
    table: Table,
    step: Extract<Step, { op: "pivot" }>
): { table: Table; report: StepReport } {
    for (const c of [step.index, step.columns, step.values]) column(table, c);
    const prefix = step.prefix ?? "";
    const seen = new Set<string>();
    for (const row of table.rows) {
        const value = textOf(row.cells.get(step.columns));
        if (value === "" || seen.has(value)) continue;
        seen.add(value);
        if (seen.size + 1 > MAX_COLUMNS) {
            throw new PrepareError(
                "too-many-columns",
                `the pivot would make more than ${MAX_COLUMNS} columns: filter the rows first`
            );
        }
    }
    const names = new Map(pivotColumns([...seen]).map((v) => [v, `${prefix}${v}`]));
    for (const name of names.values()) checkPivotName(name, step.index);
    const out = new Map<string, { cells: Map<string, Cell>; geometry?: unknown }>();
    let skipped = 0;
    let overwritten = 0;
    for (const row of table.rows) {
        const key = textOf(row.cells.get(step.index));
        const name = names.get(textOf(row.cells.get(step.columns)));
        if (key === "" || name === undefined) {
            skipped++;
            continue;
        }
        let target = out.get(key);
        if (target === undefined) {
            target = {
                cells: new Map<string, Cell>([[step.index, row.cells.get(step.index) ?? null]]),
            };
            if (row.geometry !== undefined) target.geometry = row.geometry;
            out.set(key, target);
        }
        if (target.cells.has(name)) overwritten++;
        const raw = row.cells.get(step.values) ?? null;
        target.cells.set(name, numberOf(raw) ?? raw);
    }
    const rows = [...out.values()].map((r): Row =>
        r.geometry === undefined ? { cells: r.cells } : { cells: r.cells, geometry: r.geometry }
    );
    return {
        table: { columns: [step.index, ...names.values()], rows },
        report: { columns: names.size, skipped, overwritten },
    };
}
