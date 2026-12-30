/*!
 * @geoleaf-plugins/timeline — What a layer declares
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The `time` block of a layer, read and refused.
 *
 * Four forms, one at a time: a date per feature, a period for the whole layer, a column per date, a
 * date in the address of an image service. The profile's schema says the same thing, but a profile
 * reaches the map without having been validated: every key is checked here again, and a refusal names
 * the key at fault.
 */

import { isUnknownRecord } from "@geoleaf/host-runtime";

import { MAX_STEPS, finer, readStride, regularSteps } from "./axis.js";
import { fromNow } from "./host.js";
import { readTime, writtenAt, type Period, type Precision } from "./time-value.js";

/** A date as it was written, and the period it stands for. */
interface WrittenDate {
    readonly text: string;
    readonly period: Period;
}

/** Each feature carries its date, or its start and end. */
export interface FeatureTime {
    readonly kind: "features";
    readonly start: string;
    /** The property of the end; `null` when one property carries the whole date. */
    readonly end: string | null;
    readonly cumulative: boolean;
    /** The dates, declared when the source does not hand its features over (tiles). */
    readonly dates: readonly WrittenDate[];
}

/** The whole layer stands for one period. */
export interface LayerTime {
    readonly kind: "layer";
    readonly period: Period;
    readonly cumulative: boolean;
}

/** One property per date: the features stay, their value changes. */
export interface ColumnTime {
    readonly kind: "columns";
    /** The property a style, a legend and a card name; its value is the date's. */
    readonly as: string;
    readonly columns: readonly (WrittenDate & { readonly column: string })[];
    readonly hold: boolean;
}

/** The date is part of the address of an image. */
export interface AddressTime {
    readonly kind: "address";
    readonly dates: readonly WrittenDate[];
    /** The query parameter to set; `null` when the address holds `{time}`. */
    readonly param: string | null;
    readonly hold: boolean;
}

/** What a layer declares. */
export type TimeDeclaration = FeatureTime | LayerTime | ColumnTime | AddressTime;

/** The declaration, or the key at fault and why. */
type DeclarationOutcome =
    | { readonly ok: true; readonly declaration: TimeDeclaration }
    | { readonly ok: false; readonly key: string; readonly reason: string };

type Block = Readonly<Record<string, unknown>>;

const FORMS: Readonly<Record<string, readonly string[]>> = {
    features: ["field", "start", "end", "cumulative", "dates"],
    layer: ["from", "to", "cumulative"],
    columns: ["columns", "as", "hold"],
    address: ["dates", "param", "hold"],
};

const UNSAFE = new Set(["__proto__", "constructor", "prototype"]);
const PARAM = /^[A-Za-z][\w.-]{0,63}$/;

class Refusal extends Error {
    constructor(
        readonly key: string,
        reason: string
    ) {
        super(reason);
    }
}

function name(block: Block, key: string): string {
    const value = block[key];
    if (typeof value !== "string" || value === "" || UNSAFE.has(value)) {
        throw new Refusal(key, "names no property");
    }
    return value;
}

function flag(block: Block, key: string, isDefault: boolean): boolean {
    const value = block[key];
    if (value === undefined) return isDefault;
    if (typeof value !== "boolean") throw new Refusal(key, "is neither true nor false");
    return value;
}

function date(value: unknown, key: string, step?: unknown): WrittenDate {
    const read = fromNow(value, step);
    const period = readTime(read);
    if (!period) throw new Refusal(key, `is not a date: ${JSON.stringify(value)?.slice(0, 60)}`);
    return { text: String(read).trim(), period };
}

/** The first and the last date of a period, and the regular step they belong to. */
interface Ends {
    readonly from: unknown;
    readonly to: unknown;
    readonly step?: unknown;
}

/** The period from one written date to another, both included. */
function span(ends: Ends, keys: readonly [string, string]): Period {
    const { from, to, step } = ends;
    const start = date(from, keys[0], step).period;
    if (to === undefined) return start;
    const end = date(to, keys[1], step).period;
    if (end.end <= start.start) throw new Refusal(keys[1], "comes before the start");
    return { start: start.start, end: end.end, precision: start.precision };
}

function ordered<T extends WrittenDate>(dates: T[], key: string): T[] {
    dates.sort((a, b) => a.period.start - b.period.start);
    const twice = dates.find((d, i) => d.period.start === dates[i - 1]?.period.start);
    if (twice) throw new Refusal(key, `holds the same date twice: ${twice.text}`);
    return dates;
}

/** How finely the dates of a step are written: at least as finely as the first one is. */
function listPrecision(first: Period, step: Precision): Precision {
    const isRound = first.precision === "second" && first.start % 60_000 === 0;
    return finer(isRound ? "minute" : first.precision, step);
}

function dateList(value: unknown): WrittenDate[] {
    let list: WrittenDate[];
    if (Array.isArray(value)) {
        list = value.slice(0, MAX_STEPS + 1).map((item: unknown) => date(item, "dates"));
    } else if (isUnknownRecord(value)) {
        const { from, to, step } = value;
        const stride = readStride(step);
        if (!stride) throw new Refusal("dates.step", "is not a duration such as P1Y, P1M or P1D");
        if (to === undefined) throw new Refusal("dates.to", "is missing");
        const whole = span({ from, to, step }, ["dates.from", "dates.to"]);
        const precision = listPrecision(whole, stride.precision);
        list = regularSteps(whole.start, whole.end, stride).map((regular) => {
            const period = { ...regular, precision };
            return { text: writtenAt(period), period };
        });
    } else {
        throw new Refusal("dates", "is neither a list nor { from, to, step }");
    }
    if (list.length === 0) throw new Refusal("dates", "is empty");
    if (list.length > MAX_STEPS) throw new Refusal("dates", `holds more than ${MAX_STEPS} dates`);
    return ordered(list, "dates");
}

function readFeatures(block: Block): FeatureTime {
    if (block["field"] !== undefined && (block["start"] ?? block["end"]) !== undefined) {
        throw new Refusal("field", "stands alone, without start or end");
    }
    const isSingle = block["field"] !== undefined;
    return {
        kind: "features",
        start: name(block, isSingle ? "field" : "start"),
        end: isSingle ? null : name(block, "end"),
        cumulative: flag(block, "cumulative", false),
        dates: block["dates"] === undefined ? [] : dateList(block["dates"]),
    };
}

function readColumns(block: Block): ColumnTime {
    const raw = block["columns"];
    if (!isUnknownRecord(raw)) {
        throw new Refusal("columns", "is not a list of dates and their properties");
    }
    const entries = Object.entries(raw);
    if (entries.length === 0) throw new Refusal("columns", "is empty");
    if (entries.length > MAX_STEPS) throw new Refusal("columns", `holds more than ${MAX_STEPS}`);
    const columns = entries.map(([text]) => ({
        ...date(text, "columns"),
        column: name(raw, text),
    }));
    return {
        kind: "columns",
        as: name(block, "as"),
        columns: ordered(columns, "columns"),
        hold: flag(block, "hold", true),
    };
}

function readAddress(block: Block): AddressTime {
    const param = block["param"];
    if (param !== undefined && (typeof param !== "string" || !PARAM.test(param))) {
        throw new Refusal("param", "is not the name of a query parameter");
    }
    return {
        kind: "address",
        dates: dateList(block["dates"]),
        param: param ?? null,
        hold: flag(block, "hold", true),
    };
}

/** Which form a block takes, from the key only that form has. */
function formOf(block: Block): keyof typeof FORMS {
    if (block["columns"] !== undefined) return "columns";
    if (block["from"] !== undefined || block["to"] !== undefined) return "layer";
    if ((block["field"] ?? block["start"] ?? block["end"]) !== undefined) return "features";
    if (block["dates"] !== undefined) return "address";
    throw new Refusal("time", "says neither field, start, from, columns nor dates");
}

function read(block: Block): TimeDeclaration {
    const form = formOf(block);
    const stray = Object.keys(block).find(
        (key) => !FORMS[form]?.includes(key) && !key.startsWith("_comment")
    );
    if (stray !== undefined) throw new Refusal(stray, `does not go with the "${form}" form`);
    if (form === "columns") return readColumns(block);
    if (form === "features") return readFeatures(block);
    if (form === "address") return readAddress(block);
    return {
        kind: "layer",
        period: span({ from: block["from"], to: block["to"] }, ["from", "to"]),
        cumulative: flag(block, "cumulative", false),
    };
}

/**
 * Reads a layer's `time` block.
 *
 * @param block - The block, as the profile holds it.
 * @returns What it declares, or the key at fault and why.
 * @example
 * readDeclaration({ field: "date" }); // → each feature carries its date
 * readDeclaration({ from: "1950", to: "1965" }); // → the layer stands for those sixteen years
 */
export function readDeclaration(block: unknown): DeclarationOutcome {
    if (!isUnknownRecord(block)) {
        return { ok: false, key: "time", reason: "is not a block" };
    }
    try {
        return { ok: true, declaration: read(block) };
    } catch (error) {
        if (error instanceof Refusal) return { ok: false, key: error.key, reason: error.message };
        throw error;
    }
}
