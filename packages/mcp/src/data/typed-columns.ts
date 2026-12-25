/*!
 * @geoleaf/mcp — the numbers of a table read from text, written as numbers
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A CSV holds text only, and a map needs numbers to grade a colour, size a circle or compare a
 * value: a feature file written from a CSV types the columns that are numbers.
 *
 * A column is a number when every cell it fills is one, written plainly. A code is not: `01001`
 * keeps its zero, `2A004` and `+33` their letters and sign, and a number of more than fifteen
 * digits would lose its last ones. A column of codes that happen to be plain numbers (`75001`) IS
 * typed — a map's join compares keys as text either way — unless the call names it.
 */

import type { Cell, Table } from "./data-table.js";

/** Up to fifteen digits: past them a number no longer holds every digit it is written with. */
const DIGITS = /^\d{1,15}$/;

/**
 * The number a text cell writes, or `undefined` when it is not a plain number: digits, a minus
 * at most, no leading zero, a point or a comma as decimal mark.
 */
function plainNumber(cell: string): number | undefined {
    const text = cell.trim().replace(",", ".");
    const [whole = "", fraction, ...rest] = text.split(".");
    if (rest.length > 0) return undefined;
    const digits = whole.startsWith("-") ? whole.slice(1) : whole;
    if (!DIGITS.test(digits) || (digits.length > 1 && digits.startsWith("0"))) return undefined;
    if (fraction !== undefined && !DIGITS.test(fraction)) return undefined;
    const n = Number(text);
    return Number.isFinite(n) ? n : undefined;
}

/** Whether a column is one of numbers written as text: every filled cell, and at least one. */
function isNumeric(table: Table, name: string): boolean {
    let wasSeen = false;
    for (const row of table.rows) {
        const cell = row.cells.get(name);
        if (cell === null || cell === undefined || cell === "") continue;
        if (typeof cell !== "string" || plainNumber(cell) === undefined) return false;
        wasSeen = true;
    }
    return wasSeen;
}

/**
 * Types the columns of numbers a table holds as text.
 *
 * @param table - The table, as the steps left it.
 * @param text - The columns to leave as text, whatever they hold.
 * @returns The table — in a typed column a number for each filled cell, `null` for an empty one —
 *   and the names of the columns typed, in order.
 * @example
 * typedColumns(readCsv("code;mw\n01001;12,5\n"), []).numbers; // ["mw"]
 */
export function typedColumns(
    table: Table,
    text: readonly string[]
): { table: Table; numbers: string[] } {
    const kept = new Set(text);
    const numbers = table.columns.filter((c) => !kept.has(c) && isNumeric(table, c));
    if (numbers.length === 0) return { table, numbers };
    const rows = table.rows.map((row) => {
        const cells = new Map<string, Cell>(row.cells);
        for (const name of numbers) {
            const cell = cells.get(name);
            if (cell === undefined) continue;
            cells.set(name, typeof cell === "string" ? (plainNumber(cell) ?? null) : cell);
        }
        return row.geometry === undefined ? { cells } : { cells, geometry: row.geometry };
    });
    return { table: { columns: table.columns, rows }, numbers };
}
