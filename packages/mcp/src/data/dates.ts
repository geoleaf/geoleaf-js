/*!
 * @geoleaf/mcp — dates, as data writes them and as a map reads them
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The timeline reads one way of writing a date: ISO 8601, a bare year, or milliseconds since 1970.
 * Public data writes a dozen others. This module tells which one a column uses, and writes it the
 * one way the map reads.
 *
 * `12/03/2010` is 12 March or 3 December: nothing in the cell says so. The whole column does as soon
 * as one of its dates has a day past the twelfth; when none has, the client says the order. It is
 * never guessed.
 */

import type { Cell } from "./data-table.js";

/** A regular step between two dates: the pattern of the profile's schema. */
export const DATE_STEP = /^P([1-9]\d{0,3}[YMWD]|T[1-9]\d{0,3}[HM])$/;

/** The order of the day, the month and the year. */
type DateOrder = "DMY" | "MDY" | "YMD";

/** How finely a date is kept. */
type DatePrecision = "year" | "month" | "day";

/** A number up to here is a year. */
const LAST_YEAR = 9999;

/** Seconds since 1970 of a date of the last fifty years hold nine or ten digits, milliseconds more. */
const FIRST_SECONDS = 1e8;
const FIRST_MILLIS = 1e10;
const LAST_MILLIS = 8.64e15;

/** The longest text read as a date: one with a time, its fraction and its offset. */
const MAX_DATE_LENGTH = 40;

/** `2010`, `2010-03`, `2010-03-12`. */
const ISO_DAY = /^\d{4}(-\d\d){0,2}$/;

/** `12/03/2010`, `12.03.2010`, `2010/03/12`: three numbers, one separator. */
const PARTS = /^(\d{1,4})([/.-])(\d{1,2})\2(\d{1,4})$/;

/** `20100312`, `201003`. */
const COMPACT = /^(\d\d\d\d)(\d\d)(\d\d)?$/;

/** `14:30`, `14:30:05`; its offset and the fraction of its second are cut off first. */
const CLOCK = /^(\d\d?):(\d\d)(:\d\d)?$/;
const OFFSET = /(Z|[+-]\d\d:?\d\d)$/;
const FRACTION = /\.\d{1,9}$/;

const two = (n: number): string => String(n).padStart(2, "0");

/** The day written in ISO 8601, or `null` when the calendar has none. */
function isoDay(year: number, month: number, day: number): string | null {
    const at = new Date(0);
    at.setUTCFullYear(year, month - 1, day);
    const isReal = month >= 1 && month <= 12 && day >= 1 && at.getUTCDate() === day;
    return isReal ? `${String(year).padStart(4, "0")}-${two(month)}-${two(day)}` : null;
}

function textOf(cell: Cell | undefined): string {
    return cell === null || cell === undefined ? "" : String(cell).trim();
}

/** The date and the time of a text, the time `undefined` without one; `null` for any longer one. */
function halvesOf(text: string): readonly [day: string, time: string | undefined] | null {
    const [day = "", time, ...more] = text.slice(0, MAX_DATE_LENGTH + 1).split(/[T ]/);
    return text.length > MAX_DATE_LENGTH || more.length > 0 ? null : [day, time];
}

/** A time of day in ISO 8601, `T` first: UTC without an offset; `null` when no clock shows it. */
function isoTime(text: string): string | null {
    const offset = OFFSET.exec(text)?.[0] ?? "";
    const clock = text.slice(0, text.length - offset.length).replace(FRACTION, "");
    const [, hour, minute, second = ":00"] = CLOCK.exec(clock) ?? [];
    if (Number(hour) > 23 || Number(minute) > 59 || Number(second.slice(1)) > 59) return null;
    return hour === undefined ? null : `T${two(Number(hour))}:${minute}${second}${offset || "Z"}`;
}

/** Whether a number is a year, or milliseconds since 1970. */
function isDateNumber(value: number): boolean {
    const isYear = value >= 1000 && value <= LAST_YEAR;
    return Number.isInteger(value) && (isYear || (value >= FIRST_MILLIS && value <= LAST_MILLIS));
}

/** Whether a time can follow a date: it needs its day, and two digits for its hour. */
const isTimeAfter = (date: string, time: string): boolean =>
    date.length === 10 && time.indexOf(":") === 2 && isoTime(time) !== null;

/**
 * Whether the map reads a cell as a date, as it is.
 *
 * @param cell - The cell.
 * @returns `true` for a real ISO 8601 date, a year, or milliseconds since 1970 held as a number.
 */
export function isMapDate(cell: Cell | undefined): boolean {
    if (typeof cell === "number") return isDateNumber(cell);
    const [date = "", time] = halvesOf(textOf(cell)) ?? [];
    if (!ISO_DAY.test(date)) return false;
    if (time !== undefined && !isTimeAfter(date, time)) return false;
    const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
    return isoDay(year, month, day) !== null;
}

/** The three numbers of a date by their order, or `null` when the year is not where it should be. */
function inOrder(match: RegExpExecArray, order: DateOrder): [number, number, number] | null {
    const [, first = "", , second = "", third = ""] = match;
    if (first.length === 4) return [Number(first), Number(second), Number(third)];
    if (third.length !== 4) return null;
    return order === "MDY"
        ? [Number(third), Number(first), Number(second)]
        : [Number(third), Number(second), Number(first)];
}

function numberDate(value: number): string | null {
    if (value >= 1000 && value <= LAST_YEAR) return String(value);
    const millis = value >= FIRST_MILLIS ? value : value >= FIRST_SECONDS ? value * 1000 : null;
    if (millis === null || millis > LAST_MILLIS) return null;
    return new Date(millis).toISOString().replace(/\.\d{3}Z$/, "Z");
}

/** `20100312` or `201003`, in ISO 8601; `null` when it is neither. */
function compactDate(text: string): string | null {
    const [, year = "", month = "", day] = COMPACT.exec(text) ?? [];
    const iso = isoDay(Number(year), Number(month), Number(day ?? 1));
    return iso === null || day !== undefined ? iso : iso.slice(0, 7);
}

/** A date written with separators, and its time, in ISO 8601; `null` when it is neither. */
function separatedDate(text: string, order: DateOrder): string | null {
    const [date = "", clock] = halvesOf(text) ?? [];
    const match = PARTS.exec(date);
    const parts = match && inOrder(match, order);
    const day = parts && isoDay(...parts);
    const time = clock === undefined ? "" : isoTime(clock);
    return day === null || time === null ? null : `${day}${time}`;
}

/**
 * Writes a cell the way the map reads a date.
 *
 * @param cell - The cell, as the data writes it.
 * @param order - The order of a day, a month and a year written with a separator.
 * @returns The date in ISO 8601, or `null` when the cell holds no date.
 * @example
 * toMapDate("12/03/2010 14:30", "DMY"); // "2010-03-12T14:30:00Z"
 * toMapDate(1268352000, "DMY"); // "2010-03-12T00:00:00Z"
 */
export function toMapDate(cell: Cell | undefined, order: DateOrder): string | null {
    const text = textOf(cell);
    if (isMapDate(text)) return text;
    const compact = compactDate(text);
    if (compact !== null) return compact;
    return /^\d{4,16}$/.test(text) ? numberDate(Number(text)) : separatedDate(text, order);
}

/** The three numbers of a date written with separators, its time left out. */
const partsOf = (cell: Cell | undefined): RegExpExecArray | null =>
    PARTS.exec(halvesOf(textOf(cell))?.[0] ?? "");

/**
 * The order the dates of a column are written in, when the column tells.
 *
 * @param cells - Its cells.
 * @returns The order; `null` when no date has a day past the twelfth, or when two dates disagree.
 */
export function orderOf(cells: Iterable<Cell | undefined>): DateOrder | null {
    let first = 0;
    let second = 0;
    let isSplit = false;
    for (const cell of cells) {
        const match = partsOf(cell);
        if (match === null || match[1]?.length === 4) continue;
        isSplit = true;
        first = Math.max(first, Number(match[1]));
        second = Math.max(second, Number(match[3]));
    }
    if (!isSplit) return "YMD";
    if (first > 12) return second > 12 ? null : "DMY";
    return second > 12 ? "MDY" : null;
}

const LENGTHS: Readonly<Record<DatePrecision, number>> = { year: 4, month: 7, day: 10 };

/**
 * Cuts a date to a precision.
 *
 * @param date - A date in ISO 8601.
 * @param precision - What is kept.
 * @returns The date, no finer than asked.
 */
export function cutDate(date: string, precision: DatePrecision): string {
    return date.slice(0, LENGTHS[precision]);
}

const DAY_MS = 86_400_000;

const NOW = "now";

/**
 * Whether a text is a date from now, as the map reads it when it opens: `now`, `now-P7D`, `now+PT6H`.
 *
 * @param text - The text.
 * @returns `true` for `now`, alone or moved by a duration of one unit.
 */
export function isFromNow(text: string): boolean {
    if (!text.startsWith(NOW)) return false;
    const move = text.slice(NOW.length);
    return move === "" || (/^[+-]/.test(move) && DATE_STEP.test(move.slice(1)));
}

/** The length of each unit of a step, in milliseconds: a month and a year by their mean. */
const UNITS: Readonly<Record<string, number>> = {
    Y: 365.2425 * DAY_MS,
    M: 30.436875 * DAY_MS,
    W: 7 * DAY_MS,
    D: DAY_MS,
    TH: 3_600_000,
    TM: 60_000,
};

/** The length of a duration of one unit, in milliseconds. */
function lengthOf(step: string): number {
    const [, isTime, count = "1", unit = ""] = /^P(T?)(\d+)([A-Z])$/.exec(step) ?? [];
    return Number(count) * (UNITS[`${isTime ?? ""}${unit}`] ?? DAY_MS);
}

/** The instant a date starts at; one from now is counted from the present. */
function instantOf(date: string): number {
    if (!isFromNow(date)) return Date.parse(date);
    const move = date.slice(NOW.length);
    const length = move === "" ? 0 : lengthOf(move.slice(1));
    return Date.now() + (move.startsWith("-") ? -length : length);
}

/** How long what a date names lasts: `2026` is the whole year. */
const spanOf = (date: string): number =>
    isFromNow(date) ? 0 : ({ 4: UNITS["Y"], 7: UNITS["M"], 10: DAY_MS }[date.length] ?? 0);

/**
 * Whether a period ends before it starts.
 *
 * @param from - Its first date.
 * @param to - Its last one, included: `2010` runs to the 31 December.
 * @returns `true` when the last date comes before the first.
 * @example
 * isReversed("now", "now-P7D"); // → true
 */
export function isReversed(from: string, to: string): boolean {
    if (isFromNow(from) || isFromNow(to)) return instantOf(to) + spanOf(to) < instantOf(from);
    return to < from.slice(0, to.length);
}

/**
 * About how many dates a regular step makes, both ends included.
 *
 * @param from - The first date.
 * @param to - The last one.
 * @param step - The step, `P1Y` or `PT6H`.
 * @returns The count, right to one or two.
 */
export function countSteps(from: string, to: string, step: string): number {
    return Math.round((instantOf(to) - instantOf(from)) / lengthOf(step)) + 1;
}

/** What a year alone needs before it is called a date: a population is a number too. */
const YEAR_NAME = /(^|[^a-z])(an|annee|année|year|yr|date|millesime|millésime|période|period)/i;

/** The years a column name or a lone number may stand for. */
const isLikelyYear = (year: number): boolean => year >= 1000 && year <= 2100;

/** A column, by its name and a few of its values. */
interface Sampled {
    readonly name: string;
    readonly samples: readonly Cell[];
}

/** What a column of dates needs before a map reads it. */
interface DateColumn {
    readonly column: string;
    /** Whether the map reads it as it is; otherwise `prepare_data` rewrites it (`dates` step). */
    readonly ready: boolean;
    /** The order to give that step, when the values seen tell it. */
    readonly order?: DateOrder;
}

/** Columns named after dates: one value per date. */
interface ColumnsPerDate {
    readonly prefix: string;
    readonly from: string;
    readonly to: string;
    readonly count: number;
}

function dateColumn({ name, samples }: Sampled): DateColumn | null {
    const filled = samples.filter((cell) => textOf(cell) !== "");
    if (filled.length === 0) return null;
    // Four digits are a year only when the name says so.
    if (filled.every((cell) => /^\d{4}$/.test(textOf(cell)))) {
        const isYear = YEAR_NAME.test(name) && filled.every((c) => isLikelyYear(Number(c)));
        return isYear ? { column: name, ready: true } : null;
    }
    if (filled.every(isMapDate)) return { column: name, ready: true };
    const isPlain = filled.every((cell) => /^\d+$/.test(textOf(cell)));
    if (isPlain && !YEAR_NAME.test(name)) return null;
    const order = orderOf(filled);
    if (filled.some((cell) => toMapDate(cell, order ?? "DMY") === null)) return null;
    return { column: name, ready: false, ...(order === null ? {} : { order }) };
}

/** The date a column is named after, and what comes before it; `null` for any other name. */
export function dateInName(name: string): { prefix: string; date: string } | null {
    const [, prefix = "", year = "", month] =
        /^(\D{0,64})(\d\d\d\d)(?:[-_](\d\d))?$/.exec(name) ?? [];
    if (!isLikelyYear(Number(year)) || (month !== undefined && !isMapDate(`${year}-${month}`))) {
        return null;
    }
    return { prefix, date: month === undefined ? year : `${year}-${month}` };
}

function columnsPerDate(names: readonly string[]): ColumnsPerDate[] {
    const groups = new Map<string, string[]>();
    for (const name of names) {
        const found = dateInName(name);
        if (found) groups.set(found.prefix, [...(groups.get(found.prefix) ?? []), found.date]);
    }
    return [...groups].flatMap(([prefix, dates]) => {
        const [from = "", ...rest] = [...dates].sort();
        return rest.length === 0
            ? []
            : [{ prefix, from, to: rest.at(-1) ?? from, count: dates.length }];
    });
}

/** What of a table's columns a timeline can use. */
interface DatesFound {
    readonly dates?: DateColumn[];
    readonly columnsPerDate?: ColumnsPerDate[];
}

/**
 * Finds the dates of a table: columns that hold one, and columns named after one.
 *
 * @param columns - The columns, with a few values each.
 * @returns What was found; empty when nothing reads as a date.
 * @example
 * datesIn([{ name: "debut", samples: ["12/03/2010", "25/04/2011"] }]);
 * // { dates: [{ column: "debut", ready: false, order: "DMY" }] }
 */
export function datesIn(columns: readonly Sampled[]): DatesFound {
    const dates = columns.flatMap((column) => dateColumn(column) ?? []);
    const wide = columnsPerDate(columns.map((column) => column.name));
    return {
        ...(dates.length > 0 ? { dates } : {}),
        ...(wide.length > 0 ? { columnsPerDate: wide } : {}),
    };
}
