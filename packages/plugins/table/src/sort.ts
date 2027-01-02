/*!
 * @geoleaf-plugins/table
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Table – Sort Utilities
 * Pure sort helpers extracted from geoleaf.table.js
 */

import { _str } from "./feature-id.js";

/** The column the rows are sorted by, and the way; both `null` when they are not sorted. */
export interface SortState {
    field: string | null;
    direction: string | null;
}

/** An empty cell — what the table writes « — » for. */
function isEmptyCell(value: unknown): boolean {
    return value == null || value === "";
}

/**
 * The number a cell compares as, or `null` when it compares as text: a number always, a
 * numeric string only in a column declared numeric.
 */
function asNumber(value: unknown, numeric: boolean): number | null {
    if (typeof value === "number") return Number.isNaN(value) ? null : value;
    if (!numeric || typeof value !== "string" || value.trim() === "") return null;
    const parsed = Number(value);
    return Number.isNaN(parsed) ? null : parsed;
}

/**
 * Sorts `cachedData` in place according to `sortState`.
 *
 * Empty values (`null`, `undefined`, `""`) stay LAST whatever the direction: they are not « the
 * largest » values, they are none. A joined field is often empty (no table row), and a
 * descending sort used to open on a block of « — » rows.
 *
 * Two numbers compare as numbers. With `numeric` — a column declared `type: "number"` — two
 * numeric strings do too: a source that stores « 118 » and « 15 » as text still sorts 15 first.
 * Any other pair compares as text.
 *
 * @param cachedData - The rows, reordered in place.
 * @param sortState - Field and direction; a null field or direction leaves the order alone.
 * @param getNestedValue - Reads the sorted field of a row.
 * @param numeric - Whether the sorted column is declared numeric.
 */
export function sortInPlace(
    cachedData: unknown[],
    sortState: SortState,
    getNestedValue: (obj: unknown, path: string) => unknown,
    numeric = false
): void {
    if (!sortState.field || !sortState.direction) return;

    const { field, direction } = sortState;

    cachedData.sort((a, b) => {
        const valA = getNestedValue(a, field);
        const valB = getNestedValue(b, field);

        const emptyA = isEmptyCell(valA);
        const emptyB = isEmptyCell(valB);
        if (emptyA || emptyB) return Number(emptyA) - Number(emptyB);

        const numA = asNumber(valA, numeric);
        const numB = asNumber(valB, numeric);
        const result =
            numA !== null && numB !== null ? numA - numB : _str(valA).localeCompare(_str(valB));

        return direction === "asc" ? result : -result;
    });
}

/**
 * Computes the next sort state after a click on a column.
 * Cycle: (none) → asc → desc → (none).
 */
export function nextSortState(sortState: SortState, field: string): SortState {
    if (sortState.field === field) {
        if (sortState.direction === "asc") return { field, direction: "desc" };
        if (sortState.direction === "desc") return { field: null, direction: null };
        return { field, direction: "asc" };
    }
    return { field, direction: "asc" };
}
