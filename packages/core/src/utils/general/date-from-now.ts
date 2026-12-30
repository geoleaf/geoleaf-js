/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Utils — a date written from now
 *
 * « The last seven days » cannot be written as dates: the profile would be out of date the next
 * morning. It writes `now-P7D`, and the map reads it when it opens.
 */

const NOW = "now";
/** An ISO 8601 duration of one unit. */
const DURATION = /^P(T?)([1-9]\d{0,3})([YMWDH])$/;

/** A duration read: its unit as {@link LENGTHS} and {@link MONTHS} name it, and how many. */
interface Duration {
    readonly unit: string;
    readonly count: number;
}

const DAY = 86_400_000;
/** The units of a fixed length, by the way a duration writes them. */
const LENGTHS: Readonly<Record<string, number>> = {
    W: 7 * DAY,
    D: DAY,
    TH: 3_600_000,
    TM: 60_000,
};
/** The units the calendar gives a length to, in months. */
const MONTHS: Readonly<Record<string, number>> = { Y: 12, M: 1 };

/** How much of an ISO date a unit keeps; an hour or a minute keeps the whole of it. */
const KEPT: Readonly<Record<string, number>> = { Y: 4, M: 7, W: 10, D: 10 };

/** The same day some months away, or the last of its month: a month after 31 January is 28 February. */
function _addMonths(instant: number, months: number): number {
    const date = new Date(instant);
    const day = date.getUTCDate();
    date.setUTCMonth(date.getUTCMonth() + months);
    return date.getUTCDate() === day ? date.getTime() : date.setUTCDate(0);
}

/** Midnight UTC of the day an instant is in. */
const _midnight = (instant: number): number => Math.floor(instant / DAY) * DAY;

/** The start of the step an instant is in: a Monday, the first of a quarter, a round hour. */
function _startOf(instant: number, unit: string, count: number): number {
    const day = _midnight(instant);
    const date = new Date(day);
    if (unit === "Y") return date.setUTCMonth(0, 1);
    if (unit === "M") {
        const month = date.getUTCMonth();
        return date.setUTCMonth(12 % count === 0 ? month - (month % count) : month, 1);
    }
    if (unit === "W") return day - ((date.getUTCDay() + 6) % 7) * DAY;
    if (unit === "D") return day;
    const length = count * (LENGTHS[unit] ?? DAY);
    return day + Math.floor((instant - day) / length) * length;
}

/** Reads a duration, or `null`: `PT1D` and `P1H` are not any. */
function _duration(text: unknown): Duration | null {
    const parts = typeof text === "string" ? DURATION.exec(text) : null;
    if (!parts) return null;
    const unit = `${parts[1] ?? ""}${parts[3] ?? ""}`;
    return unit in MONTHS || unit in LENGTHS ? { unit, count: Number(parts[2]) } : null;
}

/** An instant moved by what follows `now`: a sign and a duration. `null` when it does not read. */
function _moved(now: number, move: string): { at: number; unit: string } | null {
    if (move === "") return { at: now, unit: "TM" };
    const by = _duration(move.slice(1));
    if (!by || !/^[+-]/.test(move)) return null;
    const count = move.startsWith("-") ? -by.count : by.count;
    const months = MONTHS[by.unit];
    const at =
        months === undefined
            ? now + count * (LENGTHS[by.unit] ?? 0)
            : _addMonths(now, count * months);
    return { at, unit: by.unit.startsWith("T") ? "TM" : "D" };
}

/** An instant as the date of its unit, or `null` when its year does not hold in four digits. */
function _written(instant: number, unit: string): string | null {
    const date = new Date(instant);
    const iso = Number.isNaN(date.getTime()) ? "" : date.toISOString();
    if (!/^\d{4}-/.test(iso)) return null;
    const kept = KEPT[unit];
    return kept === undefined ? iso.replace(".000Z", "Z") : iso.slice(0, kept);
}

/**
 * Reads a date written from now — `now`, `now-P7D`, `now+PT6H` — as the date it stands for, in UTC.
 *
 * With a step, the date is the start of the step it falls in: a round hour for `PT6H`, a Monday for
 * `P1W`, the day alone for `P1D`. Without one, a move by days or more gives a day, and `now` or a
 * move by hours or minutes gives a date and time.
 *
 * @param value - The date as a profile writes it.
 * @param step - The regular step the date belongs to, an ISO 8601 duration of one unit.
 * @param now - The present, in milliseconds since 1970.
 * @returns The date in ISO 8601; the value as it is when it is not written from now.
 * @example
 * dateFromNow("now-P7D"); // → "2026-12-20" on 27 December 2026
 * dateFromNow("now+PT6H", "PT6H"); // → "2026-12-28T00:00:00Z" at 22:10 UTC the same day
 * dateFromNow("2010"); // → "2010"
 */
export function dateFromNow(value: unknown, step?: unknown, now: number = Date.now()): unknown {
    const text = typeof value === "string" ? value.trim() : "";
    const moved = text.startsWith(NOW) ? _moved(now, text.slice(NOW.length)) : null;
    if (!moved) return value;
    const { unit, count } = _duration(step) ?? { unit: moved.unit, count: 1 };
    return _written(_startOf(moved.at, unit, count), unit) ?? value;
}
