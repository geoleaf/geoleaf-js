/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The layers drawn without the values they declare: their joined table could not be read, so every
 * feature carries `null` for each joined field.
 *
 * 🛑 A map drawn on absent values is wrong AND credible: a style whose rules read a joined field
 * matches none of them, and the whole layer takes the style's default colour — which reads as a
 * class like the others, and which the legend does not explain. While the values are missing, the
 * style gets one more rule: the features without a value are grey, and named « no data » in the
 * legend. A graduated style (`classes`) needs none, its « no data » rule is always there.
 *
 * Only a table that could NOT be read brings the rule: when the table answered, a feature without
 * a row takes the default its author chose, which may well mean something (« storm or less »).
 *
 * Written by the loader (`kernel/geojson/loader/layer-enrichment.ts`), read by the loader's style
 * step and by the legend, which draws from the same document.
 */

import { getLabel } from "../../utils/i18n/i18n.js";
import { NO_DATA_COLOR } from "../../utils/constants/constants.js";
import { styleRuleFieldKey } from "../../utils/general/style-rule-field.js";

/** A style document, as far as the loader reads it. */
export interface StyleDoc {
    styleRules?: unknown;
    classes?: unknown;
    proportional?: unknown;
    [key: string]: unknown;
}

/** A rule's condition: one test, or several that must all hold. */
interface Condition {
    field?: unknown;
    operator?: unknown;
    value?: unknown;
    all?: Condition[];
}

/** The members of a style rule read here. */
interface Rule {
    when?: Condition;
    style?: { fillColor?: unknown; color?: unknown; fill?: Colored; stroke?: Colored };
}

type Colored = { color?: unknown } | undefined;

/** The operators that ask for equality, among the shared ones. */
const _EQUALITY = /^(={2,3}|eq)$/;

/** Per layer, the joined fields it lacks. */
const _missing = new Map<string, ReadonlySet<string>>();

/**
 * Records which declared fields a layer lacks — or, with an empty list, that it lacks none.
 *
 * @param layerId - The layer's id.
 * @param fields - The joined fields whose table could not be read.
 */
export function recordMissingValues(layerId: string, fields: readonly string[]): void {
    if (fields.length > 0) _missing.set(layerId, new Set(fields));
    else _missing.delete(layerId);
}

/**
 * Whether a layer lacks a declared field: its circles are then not drawn, nor its classes.
 *
 * @param layerId - The layer's id.
 * @param field - The field, as a style names it.
 * @returns `true` only for a field recorded as missing.
 */
export function isValueMissing(layerId: string, field: unknown): boolean {
    const missing = typeof field === "string" && _missing.get(layerId);
    return missing ? missing.has(styleRuleFieldKey(field)) : false;
}

/** The single tests of a condition, whether it holds one or a list. */
function _tests(when: Condition | undefined): Condition[] {
    if (!when) return [];
    return Array.isArray(when.all) ? when.all.flatMap(_tests) : [when];
}

/** The first missing field a rule tests, or `null`. */
function _missingFieldOf(rule: Rule, missing: ReadonlySet<string>): string | null {
    for (const { field } of _tests(rule.when)) {
        const key = typeof field === "string" ? styleRuleFieldKey(field) : "";
        if (missing.has(key)) return key;
    }
    return null;
}

/** Whether a rule already singles out the features without a value. */
function _namesAbsence(rule: Rule): boolean {
    return _tests(rule.when).some(
        ({ operator, value }) => value === null && _EQUALITY.test(String(operator))
    );
}

/** The colours these rules vary, all set to the « no data » one: the others stay the layer's. */
function _greyOf(rules: readonly Rule[]): { fillColor?: string; color?: string } {
    const isVaried = (flat: "fillColor" | "color", nested: "fill" | "stroke"): boolean =>
        rules.some(({ style }) => (style?.[flat] ?? style?.[nested]?.color) !== undefined);
    return {
        ...(isVaried("fillColor", "fill") && { fillColor: NO_DATA_COLOR }),
        ...(isVaried("color", "stroke") && { color: NO_DATA_COLOR }),
    };
}

/**
 * The style document to draw a layer from while its values are missing: the same, with one rule
 * for the features without a value, placed before the first rule that reads a missing field.
 *
 * @param layerId - The layer's id.
 * @param doc - The style document, as read.
 * @returns A copy with the rule; the document itself when the layer lacks nothing, when no rule
 *   reads a missing field, or when one already names the absence.
 * @example
 * recordMissingValues("communes", ["acces"]);
 * withMissingValuesRule("communes", doc).styleRules; // → [{ when: { field: "acces", operator: "==", value: null }, … }, …]
 */
export function withMissingValuesRule<T extends StyleDoc | null | undefined>(
    layerId: string,
    doc: T
): T {
    const missing = _missing.get(layerId);
    if (!missing || !Array.isArray(doc?.styleRules)) return doc;
    const rules = doc.styleRules as Rule[];
    const reading = rules.filter((rule) => _missingFieldOf(rule, missing) !== null);
    const [first] = reading;
    if (!first || reading.some(_namesAbsence)) return doc;
    const rule = {
        when: { field: _missingFieldOf(first, missing), operator: "==", value: null },
        style: _greyOf(reading),
        legend: { label: getLabel("legend.classes.no_data"), order: Number.MAX_SAFE_INTEGER },
    };
    const at = rules.indexOf(first);
    return { ...doc, styleRules: [...rules.slice(0, at), rule, ...rules.slice(at)] };
}
