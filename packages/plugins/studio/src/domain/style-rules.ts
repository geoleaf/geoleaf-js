/*!
 * @geoleaf-plugins/studio — what the style assistants write
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The two assistants of a style, as pure functions. A categorized style is one equality rule
 * per value the inspector kept; a graduated style is a `classes` block the map computes on its
 * own values when it loads — or, frozen, the rules that block would have drawn: a "no data"
 * rule first, then one `between` rule per class. Both outputs are ordinary keys of the style
 * file, which the rules form then edits like any other.
 *
 * Nothing here reads the data again: the categories come from the inspector's summary, the class
 * bounds from whoever classified the values, and the values from {@link numericValues}, which the
 * caller runs on a collection it already parsed.
 */

import { type JsonObject, type JsonValue } from "./json.js";

/** Most rules a categorized style is given — the values the inspector keeps per attribute. */
const MAX_CATEGORIES = 50;

/** Classification methods of a `classes` block, as the schema names them. */
export const CLASS_METHODS = ["quantile", "jenks", "equal"] as const;

/** A classification method. */
export type ClassMethod = (typeof CLASS_METHODS)[number];

/** Fewest and most classes a `classes` block may ask for. */
export const CLASS_COUNT = { min: 2, max: 9 } as const;

/** Fill of the features without a value, when the block names none — the map's own default. */
const NO_DATA_COLOR = "#cccccc";

/** Colours of the categories, in turn: twelve hues far enough apart to tell on a map. */
const CATEGORY_PALETTE = [
    "#1f77b4",
    "#ff7f0e",
    "#2ca02c",
    "#d62728",
    "#9467bd",
    "#8c564b",
    "#e377c2",
    "#7f7f7f",
    "#bcbd22",
    "#17becf",
    "#393b79",
    "#ad494a",
] as const;

/** How many categories get a colour of their own before the palette comes round again. */
export const CATEGORY_COLORS = CATEGORY_PALETTE.length;

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** An attribute, as far as the categorized assistant reads it. */
interface Categories {
    readonly name: string;
    /** Its first distinct values. */
    readonly values: ReadonlyArray<string | number | boolean>;
    /** Distinct values counted. */
    readonly distinct: number;
    /** Whether the count stopped at its cap. */
    readonly distinctCapped: boolean;
}

/**
 * One equality rule per value of an attribute, each in its own colour, labelled with the value.
 *
 * @param field - The attribute and its values, from the inspector.
 * @returns The rules, {@link MAX_CATEGORIES} at most, and whether values were left out.
 * @example
 * categorizedRules({ name: "kind", values: ["a", "b"], distinct: 2, distinctCapped: false });
 * // → { rules: [{ when: { field: "kind", operator: "==", value: "a" }, … }, …], truncated: false }
 */
export function categorizedRules(field: Categories): { rules: JsonObject[]; truncated: boolean } {
    const values = field.values.slice(0, MAX_CATEGORIES);
    const rules = values.map((value, i): JsonObject => {
        const color = CATEGORY_PALETTE[i % CATEGORY_PALETTE.length] ?? NO_DATA_COLOR;
        const label = String(value);
        return {
            when: { field: field.name, operator: "==", value },
            label,
            style: { fillColor: color, color },
            legend: { label, order: i + 1 },
        };
    });
    const truncated = field.distinctCapped || field.distinct > values.length;
    return { rules, truncated };
}

/** What the graduated assistant asks for. */
export interface ClassesRequest {
    readonly field: string;
    readonly method: ClassMethod;
    readonly count: number;
    /** Colour stops, lightest first: one per class, or interpolated into as many as needed. */
    readonly colors: readonly string[];
}

/**
 * The `classes` block of a graduated style.
 *
 * @param request - The field, method, count and colours.
 * @returns The block; the count is brought within {@link CLASS_COUNT}.
 * @throws {TypeError} When the field is empty or a colour is not a hex colour.
 */
export function classesBlock(request: ClassesRequest): JsonObject {
    const field = request.field.trim();
    if (!field) throw new TypeError("A graduated style needs a field.");
    for (const c of request.colors) if (!HEX.test(c)) throw new TypeError(`Not a hex colour: ${c}`);
    const count = Math.min(CLASS_COUNT.max, Math.max(CLASS_COUNT.min, Math.round(request.count)));
    return { field, method: request.method, count, colors: [...request.colors] };
}

/** What freezing a `classes` block needs beside the block. */
interface FreezeLabels {
    /** Legend label of the features without a value. */
    readonly noData: string;
    /** Writes a bound for the legend. */
    readonly format: (value: number, decimals: number) => string;
}

/**
 * The rules a `classes` block draws, for bounds computed on the layer's values: the "no data"
 * rule first — on a feature without the value, a `between` comparison is an evaluation error
 * that would skip every later rule — then one `between` rule per class.
 *
 * @param block - The style's `classes` block, as written.
 * @param breaks - Ascending bounds, one more than the classes.
 * @param labels - The "no data" label and the bound format.
 * @returns The rules, or `null` when the block or the bounds are not usable.
 */
export function frozenRules(
    block: JsonValue | undefined,
    breaks: readonly number[],
    labels: FreezeLabels
): JsonObject[] | null {
    if (!isObject(block) || typeof block.field !== "string" || !Array.isArray(block.colors)) {
        return null;
    }
    const stops = block.colors.filter((c): c is string => typeof c === "string" && HEX.test(c));
    const classes = breaks.length - 1;
    if (!stops.length || classes < 1) return null;
    const noData =
        typeof block.noDataColor === "string" && HEX.test(block.noDataColor)
            ? block.noDataColor
            : NO_DATA_COLOR;
    const decimals =
        typeof block.decimals === "number"
            ? block.decimals
            : breaks.every(Number.isInteger)
              ? 0
              : 2;
    const fills = spread(stops, classes);
    const field = block.field;
    const rules: JsonObject[] = [
        {
            when: { field, operator: "==", value: null },
            style: { fillColor: noData },
            legend: { label: labels.noData, order: classes + 1 },
        },
    ];
    breaks.slice(0, -1).forEach((lo, i) => {
        const hi = breaks[i + 1] ?? lo;
        const label = `${labels.format(lo, decimals)} – ${labels.format(hi, decimals)}`;
        rules.push({
            when: { field, operator: "between", value: [lo, hi] },
            style: { fillColor: fills[i] ?? noData },
            legend: { label, order: i + 1 },
        });
    });
    return rules;
}

/** `n` colours: the stops themselves when there are `n`, else an even blend through them. */
function spread(stops: readonly string[], n: number): string[] {
    if (stops.length === n) return [...stops];
    const first = stops[0] ?? NO_DATA_COLOR;
    if (stops.length === 1 || n === 1) return Array.from({ length: n }, () => first);
    const channels = stops.map(toChannels);
    return Array.from({ length: n }, (_, i) => {
        const at = (i / (n - 1)) * (channels.length - 1);
        const k = Math.min(Math.floor(at), channels.length - 2);
        const from = channels[k] ?? [0, 0, 0];
        const to = channels[k + 1] ?? from;
        const mixed = from.map((c, j) => c + ((to[j] ?? c) - c) * (at - k));
        return `#${mixed.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;
    });
}

function toChannels(hex: string): number[] {
    const d = hex.slice(1);
    const six = d.length === 3 ? `${d[0]}${d[0]}${d[1]}${d[1]}${d[2]}${d[2]}` : d;
    return [0, 2, 4].map((at) => Number.parseInt(six.slice(at, at + 2), 16));
}

/**
 * The values of an attribute across a collection, for a classification. A dotted name reads a
 * nested property, as the map's rules do; only own properties are read.
 *
 * @param collection - A parsed feature collection.
 * @param field - The attribute, possibly dotted (`stats.rate`).
 * @returns One value per feature — `undefined` where the feature has none.
 */
export function numericValues(collection: JsonValue, field: string): unknown[] {
    if (!isObject(collection) || !Array.isArray(collection.features)) return [];
    const path = field.split(".");
    return collection.features.map((feature) => {
        let at: JsonValue | undefined = isObject(feature) ? feature.properties : undefined;
        for (const key of path) at = isObject(at) && Object.hasOwn(at, key) ? at[key] : undefined;
        return at;
    });
}

function isObject(value: JsonValue | undefined): value is JsonObject {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * The flat style the map's style path takes from a style file: its paint keys, and its rules —
 * those given, for a `classes` block the caller resolved, else those the file holds. Labels,
 * scales and the legend are not in it: the map applies them when it loads the profile.
 *
 * @param file - The style file, as it will be written.
 * @param rules - Rules resolved from a `classes` block, if any.
 * @returns The flat style.
 * @example
 * flatStyle({ id: "a", style: { fillColor: "#fff" }, styleRules: [] });
 * // → { fillColor: "#fff", styleRules: [] }
 */
export function flatStyle(file: JsonObject, rules?: readonly JsonObject[] | null): JsonObject {
    const paint = isObject(file.style) ? { ...file.style } : {};
    const held = Array.isArray(file.styleRules) ? file.styleRules : null;
    const drawn = rules ? [...rules] : held;
    return drawn ? { ...paint, styleRules: drawn } : paint;
}
