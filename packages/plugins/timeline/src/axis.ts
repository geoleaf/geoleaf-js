/*!
 * @geoleaf-plugins/timeline — The axis
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The dates every dated layer shares: one list of steps, whatever the layers' own rhythms.
 *
 * A step runs from one start to the next. Something is shown at a step when its period touches it, so
 * a yearly map stays under the twelve months of a monthly one.
 */

import { PRECISIONS, readTime, type Period, type Precision } from "./time-value.js";

/** A stretch of the calendar that a precision does not name. */
type CalendarUnit = "week" | "quarter" | "semester";

/** One stop of the timeline. */
export interface AxisStep extends Period {
    /** What it is called by, when it is neither a date nor a month nor a year. */
    readonly unit?: CalendarUnit;
}

/** How the axis is cut, and between which dates: as a profile writes it, or a reader chooses it. */
export interface AxisSettings {
    /** A regular step (`P1Y`, `P3M`, `P1W`…), or `null`: one stop per date met. */
    readonly step: string | null;
    /** The first date shown, or `null`: that of the data. */
    readonly start: string | number | null;
    /** The last date shown, included, or `null`: that of the data. */
    readonly end: string | number | null;
}

/** Beyond this many stops, a cursor no longer aims at one: a regular step is asked for. */
export const MAX_STEPS = 5000;

/** The axis, or why there is none. */
type AxisOutcome =
    | { readonly ok: true; readonly steps: readonly AxisStep[] }
    | { readonly ok: false; readonly reason: AxisRefusal; readonly count: number };

/** Why there is no axis: no date at all, none between the bounds, too many, or a setting that does not read. */
export type AxisRefusal = "empty" | "outside" | "too-many" | "bad-step" | "bad-bound" | "reversed";

const STEP = /^P(?:([1-9]\d{0,3})([YMWD])|T([1-9]\d{0,3})([HM]))$/;

/** A regular step: calendar months, or a fixed length. */
interface Stride {
    readonly months: number;
    readonly length: number;
    readonly precision: Precision;
    readonly unit?: CalendarUnit;
}

const UNITS: Readonly<Record<string, CalendarUnit>> = {
    P1W: "week",
    P3M: "quarter",
    P6M: "semester",
};

const FIXED: Record<string, readonly [number, Precision]> = {
    W: [7 * 86_400_000, "day"],
    D: [86_400_000, "day"],
    TH: [3_600_000, "minute"],
    TM: [60_000, "minute"],
};

/**
 * Reads a regular step.
 *
 * @param text - An ISO 8601 duration of one unit: `P1Y`, `P3M`, `P1W`, `P1D`, `PT6H`, `PT15M`.
 * @returns The step, or `null` when it is not one.
 */
export function readStride(text: unknown): Stride | null {
    const parts = typeof text === "string" ? STEP.exec(text) : null;
    if (!parts) return null;
    const count = Number(parts[1] ?? parts[3]);
    const unit = UNITS[parts[0]];
    const named = unit ? { unit } : {};
    if (parts[2] === "Y") return { months: 12 * count, length: 0, precision: "year" };
    if (parts[2] === "M") return { months: count, length: 0, precision: "month", ...named };
    const fixed = FIXED[parts[2] ?? `T${parts[4]}`];
    return fixed ? { months: 0, length: count * fixed[0], precision: fixed[1], ...named } : null;
}

/** The start of the unit an instant is in: a yearly grid starts on 1 January. */
function floorTo(instant: number, precision: Precision): number {
    const iso = new Date(instant).toISOString();
    const cut = { year: 4, month: 7, day: 10, minute: 16, second: 19 }[precision];
    return readTime(iso.slice(0, cut))?.start ?? instant;
}

/** Where the calendar cuts a step: a quarter starts in January, April, July or October, a week on Monday. */
function calendarStart(instant: number, stride: Stride): number {
    const start = floorTo(instant, stride.precision);
    const date = new Date(start);
    if (stride.months > 0 && 12 % stride.months === 0) {
        return addMonths(start, -(date.getUTCMonth() % stride.months));
    }
    const isWeekly = stride.length > 0 && stride.length % (7 * 86_400_000) === 0;
    return isWeekly ? start - ((date.getUTCDay() + 6) % 7) * 86_400_000 : start;
}

/** The same day some months away, or the last of its month: a month after 31 January is 28 February. */
function addMonths(instant: number, months: number): number {
    const date = new Date(instant);
    const day = date.getUTCDate();
    date.setUTCMonth(date.getUTCMonth() + months);
    return date.getUTCDate() === day ? date.getTime() : date.setUTCDate(0);
}

/**
 * The regular steps that cover a stretch of time, from the very instant it starts: a daily step from
 * 18:00 falls at 18:00 every day.
 *
 * @param start - Where it starts, in milliseconds.
 * @param end - Where it ends, excluded.
 * @param stride - The step.
 * @returns The steps; one more than {@link MAX_STEPS} at most, enough to know there are too many.
 */
export function regularSteps(start: number, end: number, stride: Stride): AxisStep[] {
    const steps: AxisStep[] = [];
    let at = start;
    while (at < end && steps.length <= MAX_STEPS) {
        // Counted from the start: a step from 31 January comes back to the 31st in March.
        const count = steps.length + 1;
        const next =
            stride.months > 0
                ? addMonths(start, count * stride.months)
                : start + count * stride.length;
        steps.push({ start: at, end: next, precision: stride.precision });
        at = next;
    }
    return steps;
}

/** The finer of two precisions. */
export function finer(a: Precision, b: Precision): Precision {
    return PRECISIONS.indexOf(a) >= PRECISIONS.indexOf(b) ? a : b;
}

/** One step per distinct start; each runs to the next one, the last to the end of what it holds. */
function stepsOf(periods: readonly Period[], last: number): AxisStep[] {
    const starts = new Map<number, Precision>();
    for (const { start, precision } of periods) {
        starts.set(start, finer(precision, starts.get(start) ?? "year"));
    }
    const sorted = [...starts].sort((a, b) => a[0] - b[0]);
    return sorted.map(([start, precision], i) => ({
        start,
        end: sorted[i + 1]?.[0] ?? last,
        precision,
    }));
}

/** One bound asked for, `open` without one; `null` when it does not read. */
function boundAt(
    written: AxisSettings["start"],
    side: "start" | "end",
    open: number
): number | null {
    return written === null ? open : (readTime(written)?.[side] ?? null);
}

/** The bounds asked for, in milliseconds; `null` when one does not read. */
function boundsOf({ start, end }: AxisSettings): { from: number; to: number } | null {
    const from = boundAt(start, "start", -Infinity);
    const to = boundAt(end, "end", Infinity);
    return from === null || to === null ? null : { from, to };
}

function refused(reason: AxisRefusal, count = 0): AxisOutcome {
    return { ok: false, reason, count };
}

/** Every date, by default. */
export const WHOLE: AxisSettings = { step: null, start: null, end: null };

/**
 * Builds the axis.
 *
 * With a regular step, a bound beyond the data lengthens the axis: a year can start in January
 * whatever its first event. Without one, the axis only holds dates the data has.
 *
 * @param periods - Every period of every dated layer.
 * @param settings - A regular step and the bounds, or nothing: one stop per date met.
 * @returns The steps in order, or why there is no axis.
 */
export function buildAxis(periods: readonly Period[], settings: AxisSettings = WHOLE): AxisOutcome {
    if (periods.length === 0) return refused("empty");
    const bounds = boundsOf(settings);
    if (!bounds) return refused("bad-bound");
    const { from, to } = bounds;
    if (to <= from) return refused("reversed");
    let first = Infinity;
    let last = -Infinity;
    for (const { start, end } of periods) {
        if (start < first) first = start;
        if (end > last) last = end;
    }
    const isWithin = (period: Period): boolean => period.start < to && period.end > from;
    if (!periods.some(isWithin)) return refused("outside");
    let steps: AxisStep[];
    if (settings.step === null) {
        steps = stepsOf(periods, last).filter(isWithin);
    } else {
        const stride = readStride(settings.step);
        if (!stride) return refused("bad-step");
        const start = calendarStart(Number.isFinite(from) ? from : first, stride);
        const { unit } = stride;
        steps = regularSteps(start, Number.isFinite(to) ? to : last, stride);
        if (unit) steps = steps.map((step) => ({ ...step, unit }));
    }
    return steps.length > MAX_STEPS ? refused("too-many", steps.length) : { ok: true, steps };
}

/**
 * Whether something is shown at a step.
 *
 * @param period - Its own period.
 * @param step - The step.
 * @param isCumulative - Whether what appeared stays.
 * @returns `true` when it is.
 */
export function isShownAt(period: Period, step: AxisStep, isCumulative: boolean): boolean {
    return period.start < step.end && (isCumulative || period.end > step.start);
}

/**
 * The index of the last item that answers, or `-1`.
 *
 * @param items - The items.
 * @param answers - The question.
 * @returns The index.
 */
export function lastIndexWhere<T>(items: readonly T[], answers: (item: T) => boolean): number {
    return items.reduce((found, item, i) => (answers(item) ? i : found), -1);
}

/**
 * The state in force at a step, among states that replace one another — a column, an image.
 *
 * @param states - Their periods, in order.
 * @param step - The step.
 * @param isHeld - Whether a state lasts until the next one, or only for its own period.
 * @returns Its index, or `-1` when none is.
 */
export function stateAt(states: readonly Period[], step: AxisStep, isHeld: boolean): number {
    const index = lastIndexWhere(states, (state) => state.start < step.end);
    const state = states[index];
    return state && (isHeld || state.end > step.start) ? index : -1;
}

/**
 * The step an instant falls in, brought back to the nearest end outside the axis.
 *
 * @param steps - The axis.
 * @param instant - Milliseconds since 1970.
 * @returns Its index.
 */
export function stepIndexAt(steps: readonly AxisStep[], instant: number): number {
    return Math.max(
        0,
        lastIndexWhere(steps, (step) => step.start <= instant)
    );
}

/** Where the present is among the steps of an axis that goes beyond it. */
export interface Present {
    /** From 0, the first step, to 1, the last one. */
    readonly share: number;
    /** Whether the axis starts before it; otherwise every step is still to come. */
    readonly isWithin: boolean;
}

/**
 * Finds the present on an axis.
 *
 * @param steps - The axis.
 * @param now - The present, in milliseconds since 1970.
 * @returns Where it is, between two steps; `null` when no step is still to come.
 */
export function presentOn(steps: readonly AxisStep[], now: number): Present | null {
    const next = steps.findIndex((step) => step.start > now);
    if (next < 0) return null;
    const [step, after] = [steps[next - 1], steps[next]];
    if (!step || !after) return { share: 0, isWithin: false };
    const part = (now - step.start) / (after.start - step.start);
    return { share: (next - 1 + part) / (steps.length - 1), isWithin: true };
}
