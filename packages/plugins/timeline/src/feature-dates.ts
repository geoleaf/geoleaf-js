/*!
 * @geoleaf-plugins/timeline — Features by date
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Which features show at a step, as a filter the map engine runs.
 *
 * The raw values of the date property are read once, each distinct one a single time. A step's filter
 * then lists the raw values that belong to it: the data is neither changed nor copied, and any
 * spelling `readTime` knows works. Tiles never hand their features over; for them the filter compares
 * ISO dates as text, whose order is the order of time.
 */

import { isShownAt, type AxisStep } from "./axis.js";
import type { FeatureTime } from "./declaration.js";
import { readTime, shortIso, type Period } from "./time-value.js";

/** A filter expression of the map engine. */
export type FilterExpression = readonly unknown[];

/** The dates a layer's features carry. */
export interface FeatureDates {
    /** Each distinct value of the start property, as text, and its period. */
    readonly starts: ReadonlyMap<string, Period>;
    /** The same for the end property; empty when one property carries the whole date. */
    readonly ends: ReadonlyMap<string, Period>;
    /** Features without a readable start: never shown. */
    readonly unreadable: {
        readonly count: number;
        readonly property: string;
        readonly example: string;
    };
}

type Properties = Readonly<Record<string, unknown>> | null | undefined;

/**
 * A value as the engine's `to-string` writes it: the filter compares with that. An object is JSON
 * there; `String()` would run what it carries, and throw on `{ "toString": 1 }`.
 */
function asText(value: unknown): string {
    if (value === null || value === undefined) return "";
    if (typeof value !== "object") return String(value);
    try {
        return JSON.stringify(value) ?? "";
    } catch {
        return "";
    }
}

/** Reads one property over the features, each distinct value once. */
class Column {
    readonly read = new Map<string, Period>();
    private readonly refused = new Set<string>();

    constructor(private readonly property: string) {}

    /** The value as text — `""` when the feature has none — and whether it reads. */
    take(properties: Properties): { text: string; isRead: boolean } {
        const has = properties && Object.hasOwn(properties, this.property);
        const value = has ? properties[this.property] : null;
        const text = asText(value);
        if (this.read.has(text)) return { text, isRead: true };
        if (text === "" || this.refused.has(text)) return { text, isRead: false };
        const period = readTime(value);
        if (period) this.read.set(text, period);
        else this.refused.add(text);
        return { text, isRead: period !== null };
    }
}

/**
 * Reads the dates of a layer's features.
 *
 * @param features - The features the map holds.
 * @param declaration - What the layer declares.
 * @returns The dates met, and how many features have none that reads.
 */
export function readFeatureDates(
    features: readonly { readonly properties?: Properties }[],
    declaration: FeatureTime
): FeatureDates {
    const start = new Column(declaration.start);
    const end = declaration.end === null ? null : new Column(declaration.end);
    let count = 0;
    let property = declaration.start;
    let example = "";
    const refuse = (name: string, text: string): void => {
        count++;
        if (example !== "" || text === "") return;
        property = name;
        example = text.slice(0, 60);
    };
    for (const { properties } of features) {
        const from = start.take(properties);
        const to = end?.take(properties);
        if (!from.isRead) refuse(declaration.start, from.text);
        // No end is an answer — still going on. An end that does not read is not.
        else if (to && !to.isRead && to.text !== "") refuse(declaration.end ?? "", to.text);
    }
    return {
        starts: start.read,
        ends: end?.read ?? new Map(),
        unreadable: { count, property, example },
    };
}

/**
 * The periods a layer's features bring to the axis: where one appears, and where one goes.
 *
 * @param dates - What {@link readFeatureDates} read.
 * @returns The periods.
 */
export function axisPeriods(dates: FeatureDates): Period[] {
    const starts = [...dates.starts.values()];
    if (dates.ends.size === 0) return starts;
    const ends = [...dates.ends.values()];
    const last = [...starts, ...ends].reduce((max, p) => Math.max(max, p.end), -Infinity);
    const leaving = ends
        .filter((p) => p.end < last)
        .map((p) => ({ start: p.end, end: last, precision: p.precision }));
    // The last end closes the axis without opening a stop of its own.
    const closing = ends.filter((p) => p.end === last).slice(0, 1);
    return [
        ...starts,
        ...leaving,
        ...closing.map((p) => ({ ...p, start: starts[0]?.start ?? p.start })),
    ];
}

const text = (property: string): FilterExpression => ["to-string", ["get", property]];

function among(property: string, values: readonly string[]): FilterExpression {
    return values.length === 0
        ? ["==", ["literal", 0], 1]
        : ["match", text(property), values, true, false];
}

function matching(values: ReadonlyMap<string, Period>, keep: (p: Period) => boolean): string[] {
    return [...values].filter(([, period]) => keep(period)).map(([raw]) => raw);
}

/**
 * The filter of a step, over the values the features were read to carry.
 *
 * @param declaration - What the layer declares.
 * @param dates - What {@link readFeatureDates} read.
 * @param step - The step.
 * @returns The filter.
 */
export function listedFilter(
    declaration: FeatureTime,
    dates: FeatureDates,
    step: AxisStep
): FilterExpression {
    const { start, end, cumulative: isCumulative } = declaration;
    if (end === null) {
        return among(
            start,
            matching(dates.starts, (p) => isShownAt(p, step, isCumulative))
        );
    }
    const begun = among(
        start,
        matching(dates.starts, (p) => p.start < step.end)
    );
    // An end nobody could read is in neither list: with `cumulative` too, the feature stays out.
    const going = ["", ...matching(dates.ends, (p) => isCumulative || p.end > step.start)];
    return ["all", begun, among(end, going)];
}

/**
 * Whether one feature shows at a step — what {@link listedFilter} says, without the engine.
 *
 * @param declaration - What the layer declares.
 * @param dates - What {@link readFeatureDates} read.
 * @param step - The step.
 * @param properties - The feature's properties.
 * @returns `true` when it shows.
 */
export function isFeatureShown(
    declaration: FeatureTime,
    dates: FeatureDates,
    step: AxisStep,
    properties: Properties
): boolean {
    const { start, end, cumulative: isCumulative } = declaration;
    const from = dates.starts.get(asText(properties?.[start]));
    if (!from) return false;
    if (end === null) return isShownAt(from, step, isCumulative);
    if (from.start >= step.end) return false;
    const written = asText(properties?.[end]);
    if (written === "") return true;
    const to = dates.ends.get(written);
    return to !== undefined && (isCumulative || to.end > step.start);
}

/**
 * The filter of a step for features nobody read — tiles —, over ISO dates or years.
 *
 * @param declaration - What the layer declares.
 * @param step - The step.
 * @returns The filter.
 */
export function comparedFilter(declaration: FeatureTime, step: AxisStep): FilterExpression {
    const { start, end, cumulative: isCumulative } = declaration;
    const from = shortIso(step.start);
    const isDated: FilterExpression = ["!=", text(start), ""];
    const begun: FilterExpression = ["<", text(start), shortIso(step.end)];
    if (isCumulative) return ["all", isDated, begun];
    if (end === null) return ["all", isDated, begun, [">=", text(start), from]];
    return ["all", isDated, begun, ["any", ["==", text(end), ""], [">=", text(end), from]]];
}
