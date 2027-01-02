/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Core (feature-info capability) — Field label and number text
 *
 * Two small projections every reading surface shares:
 *
 *  - a field that declares `display.presentation.label` shows its label beside its value. A bare
 *    value reads well when the title says what it is (a name, an address); a measure does not —
 *    « 16,8 » alone says neither what nor in which unit. Opt-in per field, so no existing surface
 *    changes;
 *  - a `number` value is written in the active language (« 16,8 » in French), as the legend and
 *    the attribute table already write it. A string value is left as declared: a code or an
 *    identifier typed as text must not gain separators.
 */

import { safeHtml, type SafeHtml } from "../../../kernel/security/index.js";
import { getActiveLang } from "../../../utils/i18n/i18n.js";
import { el, escapeHtml, type RenderField } from "./dom.js";
import { valueText } from "../../../utils/general/value-text.js";

/**
 * Whether a field asks for its label on the reading surfaces.
 *
 * @param field - Field descriptor, projected from `attributes.fields`.
 * @returns `true` when the field declares `display.presentation.label` and has a label.
 */
function wantsFieldLabel(field: RenderField): boolean {
    return field["showLabel"] === true && typeof field.label === "string" && field.label !== "";
}

/**
 * Wraps a rendered field node with its label, when the field asks for it.
 *
 * @param field - Field descriptor.
 * @param node - The rendered value, or `null` when the field rendered nothing.
 * @returns The labelled node, the node itself, or `null`.
 * @example
 * withFieldLabel({ field: "rate", label: "Rate (%)", showLabel: true }, valueNode);
 * // → <div class="gl-poi-field gl-poi-field--labelled">
 * //     <span class="gl-poi-field__label">Rate (%)</span>{valueNode}</div>
 */
export function withFieldLabel(field: RenderField, node: HTMLElement | null): HTMLElement | null {
    if (!node || !wantsFieldLabel(field)) return node;
    const wrap = el("div", "gl-poi-field gl-poi-field--labelled");
    const label = el("span", "gl-poi-field__label");
    label.textContent = String(field.label);
    wrap.append(label, node);
    return wrap;
}

/**
 * Prefixes a field's escaped text with its escaped label, for the HTML text surface (the
 * tooltip), when the field asks for it. The label is a profile string: it is escaped here, as
 * the value already is.
 *
 * @param field - Field descriptor.
 * @param html - The field's text projection, already HTML-escaped; `""` when it has none.
 * @returns `"<label> : <html>"`, or `html` unchanged.
 * @example
 * labelledHtml({ field: "rate", label: "Rate <%>", showLabel: true }, "16.8");
 * // → "Rate &lt;%&gt; : 16.8"
 */
export function labelledHtml(field: RenderField, html: SafeHtml): SafeHtml {
    return html && wantsFieldLabel(field)
        ? safeHtml`${escapeHtml(String(field.label))} : ${html}`
        : html;
}

/**
 * The text of a `number` value, in the active language.
 *
 * @param value - Already-resolved value, never empty.
 * @returns The localized number for a finite number, its text otherwise.
 * @example
 * textOfNumber(16.8); // → "16,8" when the active language is French
 */
export function textOfNumber(value: unknown): string {
    return typeof value === "number" && Number.isFinite(value)
        ? value.toLocaleString(getActiveLang())
        : valueText(value);
}
