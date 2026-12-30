/*!
 * @geoleaf/mcp — prepare_data step on dates
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * `dates` — a column of dates, whatever the way its source writes them, rewritten the one way the
 * timeline reads. A cell that holds no date is emptied and counted, never kept as it was: the map
 * would leave its feature out without a word.
 */

import { MAX_PATH, boundedText, safeText } from "../net/sniff.js";
import { type Cell, PrepareError, type Table, column } from "./data-table.js";
import { cutDate, orderOf, toMapDate } from "./dates.js";
import { PrepareRefusal, type Step, type StepReport } from "./steps.js";

/**
 * Rewrites a column of dates in ISO 8601.
 *
 * @param table - The table.
 * @param step - The column, the `order` of a day and a month when the column cannot tell, the
 *   `precision` kept, and `to`, a new column, when the source must stay.
 * @returns The table, and how many dates were read, how many cells hold none, with the first of
 *   them. Refused, by a {@link PrepareError}: `unknown-column`; `column-exists`;
 *   `ambiguous-dates` when nothing tells the day from the month; `no-date` when no cell reads.
 * @example
 * dates(table, { op: "dates", column: "debut", order: "DMY" }); // "12/03/2010" → "2010-03-12"
 */
export function dates(
    table: Table,
    step: Extract<Step, { op: "dates" }>
): { table: Table; report: StepReport } {
    column(table, step.column);
    if (step.to !== undefined && table.columns.includes(step.to)) {
        throw new PrepareRefusal(
            "column-exists",
            "the new column is one the table already has (see details.column)",
            { column: safeText(step.to) }
        );
    }
    const cells = table.rows.map((row) => row.cells.get(step.column));
    const order = step.order ?? orderOf(cells);
    if (order === null) {
        throw new PrepareError(
            "ambiguous-dates",
            "nothing tells the day from the month in these dates: read the source's documentation, then give order, DMY or MDY"
        );
    }
    let read = 0;
    let unreadable = "";
    let unread = 0;
    const written = cells.map((cell): Cell => {
        const date = toMapDate(cell, order);
        if (date !== null) {
            read++;
            return step.precision === undefined ? date : cutDate(date, step.precision);
        }
        const text = String(cell ?? "").trim();
        if (text !== "") {
            unread++;
            unreadable ||= text;
        }
        return null;
    });
    if (read === 0) {
        throw new PrepareRefusal(
            "no-date",
            "no cell of this column reads as a date (see details.value, its first one)",
            { value: boundedText(unreadable, MAX_PATH) }
        );
    }
    const target = step.to ?? step.column;
    const rows = table.rows.map((row, i) => {
        const next = new Map(row.cells);
        next.set(target, written[i] ?? null);
        return row.geometry === undefined
            ? { cells: next }
            : { cells: next, geometry: row.geometry };
    });
    return {
        table: {
            columns: step.to === undefined ? table.columns : [...table.columns, step.to],
            rows,
        },
        report: {
            dates: read,
            empty: rows.length - read - unread,
            unreadable: unread,
            ...(unread > 0 ? { firstUnreadable: boundedText(unreadable, MAX_PATH) } : {}),
        },
    };
}
