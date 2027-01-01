/*!
 * @geoleaf-plugins/table — What a spreadsheet file says: its column titles and its moments
 * © 2026 Mattieu Pottier — MIT License
 *
 * A CSV or an Excel file is read by a person, next to the table it comes from: same column titles,
 * and moments in the reader's own time. The offset written beside each keeps it exact. The formats
 * made for other software (GeoJSON, KML, GPX) keep the names and the values of the source.
 * https://geoleaf.dev
 */
import type { ExportOptions } from "./export.js";

/** A moment whose zone is known: a date alone, or one without a zone, is left as it is written. */
const INSTANT = /^\d{4}-\d\d-\d\d[T ]\d\d:\d\d[\d:.,]*(?:Z|[+-]\d\d:?\d\d)$/i;

const two = (n: number): string => String(Math.trunc(n)).padStart(2, "0");

/** A moment in the reader's time, with its offset: `2027-01-01 14:05 -03:00`. */
function localInstant(date: Date): string {
    const offset = -date.getTimezoneOffset();
    const day = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
    const seconds = date.getSeconds() > 0 ? `:${two(date.getSeconds())}` : "";
    const size = Math.abs(offset);
    const zone = `${offset < 0 ? "-" : "+"}${two(size / 60)}:${two(size % 60)}`;
    return `${day} ${two(date.getHours())}:${two(date.getMinutes())}${seconds} ${zone}`;
}

/** The columns of a file, built once for all its rows. */
interface ExportColumns {
    /** The title of each key, in the same order. No two are alike. */
    readonly titles: string[];
    /** What a cell says: a moment in local time, any other value as it is. */
    cell(key: string, value: unknown): unknown;
}

/**
 * Prepares the columns of a spreadsheet file.
 *
 * A property the table does not show keeps its name, and so does one whose title is already taken:
 * two columns under one title could not be told apart.
 *
 * @param keys - The properties exported, in order.
 * @param options - The columns the table declares for the layer, and whether their titles are
 *   written or the names of the source.
 * @returns The titles, and what writes a cell.
 */
export function exportColumns(
    keys: readonly string[],
    options: Pick<ExportOptions, "columns" | "exportHeaders"> = {}
): ExportColumns {
    const { columns = [], exportHeaders } = options;
    const hasTitles = exportHeaders !== "fields";
    const byKey = new Map(columns.map((col) => [col.field.replace(/^properties\./, ""), col]));
    const wanted = keys.map((key) => (hasTitles && byKey.get(key)?.label?.trim()) || key);
    const titles = keys.map((key, i) => {
        const title = wanted[i] ?? key;
        const isTaken = wanted.indexOf(title) !== wanted.lastIndexOf(title);
        return isTaken || (title !== key && keys.includes(title)) ? key : title;
    });
    return {
        titles,
        cell(key, value) {
            const isNumber = typeof value === "number" && byKey.get(key)?.type === "date";
            const isText = typeof value === "string" && INSTANT.test(value.trim());
            if (!isNumber && !isText) return value;
            const date = new Date(typeof value === "string" ? value.trim() : value);
            return Number.isNaN(date.getTime()) ? value : localInstant(date);
        },
    };
}
