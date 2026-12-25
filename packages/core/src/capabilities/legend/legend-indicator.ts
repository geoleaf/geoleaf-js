/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The name a legend gives to the indicator a style maps — the one its sections are titled with,
 * instead of the raw name of the field.
 *
 * In order: the label the style declares (`legend.label`), then the label the layer declares for
 * the field (`attributes.fields[].label`), then nothing — the caller keeps the field's name.
 * A style has ONE `legend.label`: when it draws both classes and proportional circles, the label
 * names the classes, and the circles are named by their field.
 */

import { isUnsafeKey } from "../../utils/general/object-path-guard.js";

/** The part of a layer's config the indicator's name is read from. */
interface LayerFieldLabelsSource {
    attributes?: { fields?: { field?: unknown; label?: unknown }[] };
}

/** The names of the indicators of one style, as its legend titles them. */
interface LegendIndicators {
    /** The indicator of the `classes` block, when one can be named. */
    classes?: string;
    /** The indicator of the `proportional` block, when one can be named. */
    proportional?: string;
}

/** A field's name without its `properties.` prefix: styles and attributes write it both ways. */
function bareField(field: string): string {
    return field.startsWith("properties.") ? field.slice("properties.".length) : field;
}

/**
 * The labels a layer declares for its fields, keyed by bare field name. A field declared twice
 * keeps its first label.
 *
 * @param layerConfig - The layer's config.
 * @returns The labels — empty when the layer declares none.
 * @example
 * fieldLabelsOf({ attributes: { fields: [{ field: "properties.pop", label: "Population" }] } });
 * // → { pop: "Population" }
 */
export function fieldLabelsOf(layerConfig: LayerFieldLabelsSource): Record<string, string> {
    const labels: Record<string, string> = {};
    const fields = layerConfig.attributes?.fields;
    if (!Array.isArray(fields)) return labels;
    for (const entry of fields) {
        if (typeof entry?.field !== "string" || typeof entry.label !== "string") continue;
        const key = bareField(entry.field);
        // A field name comes from a profile: `__proto__` must never be written as a key.
        if (isUnsafeKey(key)) continue;
        if (entry.label.trim() !== "" && labels[key] === undefined) labels[key] = entry.label;
    }
    return labels;
}

function fieldOf(block: unknown): string | undefined {
    const field = (block as { field?: unknown } | null | undefined)?.field;
    return typeof field === "string" ? bareField(field) : undefined;
}

/** The members of a style document that hold an indicator, or name it. */
interface IndicatedStyle {
    legend?: unknown;
    classes?: unknown;
    proportional?: unknown;
    styleRules?: unknown;
}

/**
 * Names the indicators of a style document.
 *
 * @param styleData - The style document.
 * @param fieldLabels - The layer's field labels, from {@link fieldLabelsOf}.
 * @returns The name of each block's indicator; a key is absent when nothing names it.
 * @example
 * legendIndicators({ classes: { field: "rate" }, legend: { label: "Rate (%)" } }, {});
 * // → { classes: "Rate (%)" }
 */
export function legendIndicators(
    styleData: IndicatedStyle,
    fieldLabels: Record<string, string>
): LegendIndicators {
    const declared = (styleData.legend as { label?: unknown } | undefined)?.label;
    const styleLabel =
        typeof declared === "string" && declared.trim() !== "" ? declared : undefined;
    const labelOf = (block: unknown): string | undefined => {
        const field = fieldOf(block);
        // Own keys only: a field named `constructor` must not read the object's own member.
        return field !== undefined && Object.hasOwn(fieldLabels, field)
            ? fieldLabels[field]
            : undefined;
    };
    const hasClasses = styleData.classes !== undefined;
    // The style's label titles its rules: the circles beside them take their field's name first.
    const hasRules = Array.isArray(styleData.styleRules) && styleData.styleRules.length > 0;
    const classes = hasClasses ? (styleLabel ?? labelOf(styleData.classes)) : undefined;
    const proportional =
        styleData.proportional === undefined
            ? undefined
            : hasClasses
              ? labelOf(styleData.proportional)
              : hasRules
                ? (labelOf(styleData.proportional) ?? styleLabel)
                : (styleLabel ?? labelOf(styleData.proportional));
    return {
        ...(classes !== undefined && { classes }),
        ...(proportional !== undefined && { proportional }),
    };
}
