/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Legend capability — what the map draws of a layer, read from its features.
 *
 * A style document says what its rules draw. It does not say what the map shows when no rule
 * matches, nor that the taxonomy gave the points a colour and an icon of its own: a legend
 * written from the document alone showed a disc nobody saw on the map, and left entities
 * unexplained. This module reads the loaded features to tell both.
 */

import { getLabel } from "../../utils/i18n/i18n.js";
import { STYLE_OPERATORS } from "../../kernel/shared/index.js";
import { styleRuleFieldKey } from "../../utils/general/style-rule-field.js";
import type { StyleRule } from "./types.js";
import type { TaxonomyCategory } from "../taxonomy/types.js";
import { resolveMarker, type ResolvedMarker } from "../taxonomy/marker-paint.js";

/** A feature's properties, all the legend reads of it. */
export type DrawnFeature = { properties?: Record<string, unknown> | null };

/** The categories a feature lands on, as its markers resolve them. */
interface DrawnEntry {
    category: TaxonomyCategory | null;
    sub: TaxonomyCategory | null;
}

/** A layer as the map draws it, for the legend. */
export interface DrawnLayer {
    /** The features the layer holds. */
    features: readonly DrawnFeature[];
    /** Resolves a feature's categories; absent for a layer bound to no taxonomy. */
    entryOf?: (feature: DrawnFeature) => DrawnEntry | null;
    /** Whether the map draws the layer's icons. */
    hasIcons: boolean;
    /** The icon of a feature whose categories carry none. */
    defaultIcon?: string;
}

/** One look the map gives to some features of a layer, and what it says of them. */
export interface DrawnLook {
    /** The name of the category giving the look, or `null` for features of no category. */
    label: string | null;
    marker: ResolvedMarker;
    /** The icon's id, without its prefix. */
    icon: string | null;
    iconColor: string;
}

type Condition = { field?: string; operator?: string; value?: unknown; all?: Condition[] };

/** The operators that read their value as text, whatever its type. */
const _ON_TEXT = /^(contains|startsWith|endsWith)$/;

/**
 * Judges one condition as the expression the map paints with does.
 *
 * The operators are the shared ones, which coerce their operands; the engine does not: a text
 * never equals a number, and no order stands between them. A value of another type is therefore
 * handed over as `NaN`, which equals nothing and is above or below nothing.
 */
function _isMet(condition: Condition, feature: DrawnFeature): boolean {
    const { operator = "", value: expected = null } = condition;
    const test = STYLE_OPERATORS[operator];
    const actual = _valueOf(condition, feature);
    if (!test) return false;
    if (_ON_TEXT.test(operator)) return test(_text(actual), _text(expected));
    // A list is a set of values, compared by identity, or a pair of bounds, of one type.
    const isIn = Array.isArray(expected) && expected.includes(actual);
    const like: unknown = Array.isArray(expected) ? expected[0] : expected;
    return test(isIn || typeof actual === typeof like ? actual : Number.NaN, expected);
}

/** A value as the operators on texts read it. */
function _text(value: unknown): string {
    return String(value ?? "");
}

/** `true` for an order asked on texts: the engine has one, the shared operators do not. */
function _isTextOrder(test: (a: unknown, b: unknown) => boolean, value: unknown): boolean {
    const like: unknown = Array.isArray(value) ? value[0] : value;
    if (typeof like !== "string") return false;
    const against = (b: string): unknown => (Array.isArray(value) ? [b, b] : b);
    return !test("a", against("a")) && !test("a", against("b"));
}

/** The conditions a rule sets, or `null` when the legend cannot judge them. */
function _conditionsOf(rule: StyleRule): Condition[] | null {
    const when = rule.when as Condition | undefined;
    const list = Array.isArray(when?.all) ? when.all : when ? [when] : [];
    const isJudged =
        list.length > 0 &&
        list.every((c) => {
            const test = STYLE_OPERATORS[c.operator ?? ""];
            return !!c.field && !!test && !_isTextOrder(test, c.value);
        });
    return isJudged ? list : null;
}

/** The value a condition reads on a feature; `null` when the feature carries none. */
function _valueOf(condition: Condition, feature: DrawnFeature): unknown {
    return feature.properties?.[styleRuleFieldKey(condition.field ?? "")] ?? null;
}

/** The features each rule draws — the first that matches wins — and those no rule does. */
interface RuleShare {
    byRule: DrawnFeature[][];
    rest: DrawnFeature[];
    /** `true` when none of `rest` carries a value the rules test. */
    isRestWithoutValue: boolean;
}

/**
 * Shares a layer's features among its style's rules.
 *
 * @param rules - The style's rules, in their order.
 * @param features - The layer's features.
 * @returns The shares, or `null` when a rule cannot be judged: nothing is said then.
 */
export function shareByRule(
    rules: readonly StyleRule[],
    features: readonly DrawnFeature[]
): RuleShare | null {
    const judged = rules.map(_conditionsOf).filter((list) => list !== null);
    if (judged.length !== rules.length) return null;
    const byRule: DrawnFeature[][] = rules.map(() => []);
    const rest: DrawnFeature[] = [];
    for (const feature of features) {
        const rank = judged.findIndex((list) => list.every((c) => _isMet(c, feature)));
        (byRule[rank] ?? rest).push(feature);
    }
    const isRestWithoutValue = rest.every((feature) =>
        judged.flat().every((c) => _valueOf(c, feature) === null)
    );
    return { byRule, rest, isRestWithoutValue };
}

/** The icon the map draws for these categories, the sub-category's first. */
function _iconOf(
    layer: DrawnLayer,
    category: TaxonomyCategory | null,
    sub: TaxonomyCategory | null
): Pick<DrawnLook, "icon" | "iconColor"> {
    const { svgId = layer.defaultIcon ?? null, iconColor = "#ffffff" } = { ...category };
    return {
        icon: layer.hasIcons ? (sub?.svgId ?? svgId) : null,
        iconColor: sub?.iconColor ?? iconColor,
    };
}

/** The look one feature's categories give it. */
function _lookOf(layer: DrawnLayer, feature: DrawnFeature): DrawnLook {
    const { category, sub } = layer.entryOf?.(feature) ?? { category: null, sub: null };
    // A sub-category is named when it changes the look; otherwise its category is.
    const isSubSeen = !!sub && (sub.marker !== undefined || (layer.hasIcons && !!sub.svgId));
    const label = (isSubSeen ? sub.label : undefined) ?? category?.label ?? null;
    return {
        label,
        marker: resolveMarker(category, sub),
        ..._iconOf(layer, category, sub),
    };
}

/**
 * The looks the taxonomy gives to these features, each once, in the order they are met.
 *
 * @param layer - The layer.
 * @param features - Those of its features to read.
 * @returns The looks; a layer bound to no taxonomy has one, without category.
 */
export function looksOf(layer: DrawnLayer, features: readonly DrawnFeature[]): DrawnLook[] {
    const looks = new Map<string, DrawnLook>();
    for (const feature of features) {
        const look = _lookOf(layer, feature);
        const key = JSON.stringify(look);
        if (!looks.has(key)) looks.set(key, look);
        if (!layer.entryOf) break;
    }
    return [...looks.values()];
}

/** What the legend calls the features no rule draws. */
export function restLabel(isWithoutValue: boolean): string {
    return getLabel(isWithoutValue ? "legend.classes.no_data" : "legend.classes.other");
}
