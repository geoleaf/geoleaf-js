/*!
 * @geoleaf-plugins/studio — a value edited as JSON
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The fallback field, for a value no form can describe: a polymorphic key, an open object, a
 * list of scalars with no shape. The text is parsed when the field is left, and what reaches
 * the draft is the SANITIZED value — a `__proto__` key typed by hand is dropped there, as it is
 * from a stored draft.
 */

import { createEl, tLabel } from "@geoleaf/host-runtime";

import { type JsonValue, sanitizeJson } from "@geoleaf/profile-kit";

import { textEl } from "./dom.js";

/** The JSON field's options. */
interface JsonFieldOptions {
    /** Id of the text area; its label and error are named after it. */
    readonly id: string;
    readonly label: string;
    readonly value: JsonValue | undefined;
    readonly readOnly: boolean;
    /** Called with the parsed value when the field is left with valid JSON. */
    readonly commit: (value: JsonValue) => void;
}

/**
 * Renders a JSON text area with its label and error line.
 *
 * @param options - The field.
 * @returns The field's element.
 */
export function renderJsonField(options: JsonFieldOptions): HTMLElement {
    const { id, label, value, readOnly, commit } = options;
    const wrap = createEl("div", "gl-form-field gl-studio-json");
    const labelEl = textEl("label", "gl-form-label", label);
    labelEl.htmlFor = id;
    const area = createEl("textarea", "gl-form-input gl-studio-json__text", {
        id,
        rows: "3",
        spellcheck: "false",
        autocomplete: "off",
    });
    area.value = value === undefined ? "" : JSON.stringify(value, null, 2);
    area.rows = Math.min(12, Math.max(3, area.value.split("\n").length));
    area.disabled = readOnly;
    const error = textEl("span", "gl-form-error", "");
    error.id = `${id}-error`;
    error.hidden = true;
    area.addEventListener("change", () => {
        const parsed = parse(area.value);
        error.hidden = parsed !== undefined;
        error.textContent = parsed === undefined ? tLabel("studio.param.jsonInvalid") : "";
        area.setAttribute("aria-invalid", String(parsed === undefined));
        if (parsed === undefined) area.setAttribute("aria-describedby", error.id);
        else area.removeAttribute("aria-describedby");
        if (parsed !== undefined) commit(parsed);
    });
    wrap.append(labelEl, area, error);
    return wrap;
}

function parse(text: string): JsonValue | undefined {
    try {
        return sanitizeJson(JSON.parse(text));
    } catch {
        return undefined;
    }
}
