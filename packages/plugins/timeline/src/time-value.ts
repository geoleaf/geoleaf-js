/*!
 * @geoleaf-plugins/timeline — Reading a date
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * One date as data writes it → the period it stands for. « 2010 » is the whole year, « 2010-03 » the
 * whole month: that is what lets a yearly layer and a monthly one share an axis with no setting.
 *
 * Everything is UTC, and a time without an offset is read as UTC: a map must not move by a day with
 * the clock of whoever opens it. `DD/MM/YYYY` is refused — nothing tells it from `MM/DD/YYYY`.
 */

/** How finely a date is written, coarsest first. */
export const PRECISIONS = ["year", "month", "day", "minute", "second"] as const;

/** How finely a date is written. */
export type Precision = (typeof PRECISIONS)[number];

/** A stretch of time, in milliseconds since 1970: `start` included, `end` excluded. */
export interface Period {
    readonly start: number;
    readonly end: number;
    readonly precision: Precision;
}

const ZONE = /(Z|[+-]\d{2}:?\d{2})$/;
const FRACTION = /\.\d{1,9}$/;
/** How long a date is before its time of day: `2010-03-05`. */
const DAY_LENGTH = 10;

const MINUTE = 60_000;
/** A number up to here is a year; from {@link FIRST_EPOCH} on, milliseconds; between, neither. */
const LAST_YEAR = 9999;
/** April 1970. Epoch SECONDS of any recent date fall below it, and are refused rather than misread. */
const FIRST_EPOCH = 1e10;
/** The last instant a `Date` holds. */
const LAST_EPOCH = 8.64e15;

/** UTC midnight of a day. `Date.UTC` alone reads the years 0 to 99 as 1900 to 1999. */
function utcDay(year: number, month: number, day: number): number {
    return new Date(0).setUTCFullYear(year, month, day);
}

function offsetMinutes(zone: string | undefined): number | null {
    if (zone === undefined || zone === "Z") return 0;
    const hours = Number(zone.slice(1, 3));
    const minutes = Number(zone.slice(-2));
    if (hours > 14 || minutes > 59) return null;
    return (zone.startsWith("-") ? -1 : 1) * (hours * 60 + minutes);
}

/** Numbers written with a fixed count of digits — 4, then 2 each —, or `null`. */
function numbers(text: string, separator: string, first: number): number[] | null {
    const parts = text.split(separator);
    const isWritten = parts.every((part, i) =>
        i === 0 && first === 4 ? /^\d{4}$/.test(part) : /^\d{2}$/.test(part)
    );
    return isWritten && parts.length <= 3 ? parts.map(Number) : null;
}

function readTimeOfDay(text: string, midnight: number): Period | null {
    const zone = ZONE.exec(text)?.[1];
    const local = zone === undefined ? text : text.slice(0, -zone.length);
    const whole = local.replace(FRACTION, "");
    const parts = numbers(whole, ":", 2);
    // A fraction belongs to seconds.
    if (!parts || parts.length < 2 || (whole !== local && parts.length < 3)) return null;
    const [hour = 0, minute = 0, second = 0] = parts;
    const offset = offsetMinutes(zone);
    if (hour > 23 || minute > 59 || second > 59 || offset === null) return null;
    const start = midnight + (hour * 60 + minute - offset) * MINUTE + second * 1000;
    const isSecond = parts.length === 3;
    return {
        start,
        end: start + (isSecond ? 1000 : MINUTE),
        precision: isSecond ? "second" : "minute",
    };
}

function readText(text: string): Period | null {
    const time = text.slice(DAY_LENGTH);
    const parts = numbers(text.slice(0, DAY_LENGTH), "-", 4);
    if (!parts || (time !== "" && !/^[T ]/.test(time))) return null;
    const [year = 0, written = 1, day = 1] = parts;
    const month = written - 1;
    if (month < 0 || month > 11) return null;
    if (parts.length === 1) {
        return { start: utcDay(year, 0, 1), end: utcDay(year + 1, 0, 1), precision: "year" };
    }
    if (parts.length === 2) {
        return {
            start: utcDay(year, month, 1),
            end: utcDay(year, month + 1, 1),
            precision: "month",
        };
    }
    const start = utcDay(year, month, day);
    // 31 February rolls over to March: the day read back is another one.
    if (day < 1 || new Date(start).getUTCDate() !== day) return null;
    if (time !== "") return readTimeOfDay(time.slice(1), start);
    return { start, end: utcDay(year, month, day + 1), precision: "day" };
}

/**
 * Reads a date.
 *
 * @param value - A year, `YYYY-MM`, `YYYY-MM-DD`, an ISO 8601 date and time, or milliseconds since 1970.
 * @returns The period it stands for, or `null` when it cannot be read for certain.
 * @example
 * readTime("2010"); // → the whole of 2010
 * readTime("12/03/2010"); // → null: 12 March, or 3 December
 */
export function readTime(value: unknown): Period | null {
    if (typeof value === "string") return readText(value.trim());
    if (typeof value !== "number" || !Number.isInteger(value)) return null;
    if (value >= 1000 && value <= LAST_YEAR) return readText(String(value));
    if (Math.abs(value) < FIRST_EPOCH || Math.abs(value) > LAST_EPOCH) return null;
    return { start: value, end: value + 1000, precision: "second" };
}

/**
 * Writes an instant as the shortest ISO date that names it: the form dates of a tile are compared to.
 *
 * @param instant - Milliseconds since 1970.
 * @returns `2010`, `2010-03`, `2010-03-05` or `2010-03-05T14:30:00Z`.
 */
export function shortIso(instant: number): string {
    const iso = new Date(instant).toISOString();
    if (!iso.endsWith("T00:00:00.000Z")) return iso.replace(/\.\d{3}Z$/, "Z");
    const day = iso.slice(0, 10);
    if (!day.endsWith("-01")) return day;
    return day.endsWith("-01-01") ? day.slice(0, 4) : day.slice(0, 7);
}

/** How a precision cuts an ISO date; a time keeps it whole. */
const LENGTHS: Readonly<Record<Precision, number>> = {
    year: 4,
    month: 7,
    day: 10,
    minute: 0,
    second: 0,
};

/**
 * Writes the start of a period at its own precision.
 *
 * @param period - The period.
 * @returns `2010`, `2010-03`, `2010-03-05`, or a date and time in UTC.
 */
export function writtenAt(period: Period): string {
    const iso = new Date(period.start).toISOString();
    const length = LENGTHS[period.precision];
    return length > 0 ? iso.slice(0, length) : iso.replace(/\.\d{3}Z$/, "Z");
}
