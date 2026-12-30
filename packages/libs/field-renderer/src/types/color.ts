/*!
 * @geoleaf/field-renderer — color component
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 *
 * Stores a CSS colour as the string the profile writes: `#rgb`, `#rrggbb`, `#rrggbbaa`,
 * `rgb()`/`rgba()`, `hsl()`/`hsla()` or a colour name. The text field holds that string as
 * typed — an `rgba(…)` or a name is never rewritten — and a native colour picker beside it
 * follows the value whenever it is a hex colour, and writes `#rrggbb` when used.
 * https://geoleaf.dev
 */
import type { ComponentDefinition, FieldConfig } from "../contract.js";
import { _el, _getLabel } from "../helpers.js";
import { required as vRequired } from "../validators.js";

import { _renderSimpleField } from "./field-base.js";

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FUNCTION = /^(?:rgba?|hsla?)\(\s*[-+0-9.%\s,/a-z]+\)$/i;
const NAME = /^[a-z]{3,20}$/i;

/** `#rrggbb` for a hex colour the picker can show, `null` otherwise. */
function toPickerValue(value: string): string | null {
    const v = value.trim();
    if (!HEX.test(v)) return null;
    const digits = v.slice(1);
    const six =
        digits.length <= 4
            ? [...digits.slice(0, 3)].map((d) => d + d).join("")
            : digits.slice(0, 6);
    return `#${six.toLowerCase()}`;
}

function withPicker(input: HTMLInputElement, fieldConfig: FieldConfig): HTMLElement {
    const row = _el("div", "gl-form-color__row");
    const picker = _el("input", "gl-form-color__swatch");
    picker.type = "color";
    picker.disabled = input.disabled;
    picker.setAttribute(
        "aria-label",
        `${_getLabel("form.aria.colorPicker")} — ${fieldConfig.label}`
    );
    const follow = (): void => {
        const hex = toPickerValue(input.value);
        if (hex) picker.value = hex;
    };
    follow();
    input.addEventListener("input", follow);
    // The picker writes through the text field, so ONE listener reports every change.
    picker.addEventListener("input", () => {
        input.value = picker.value;
        input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    row.append(picker, input);
    return row;
}

const formRender = _renderSimpleField<string>({
    kind: "color",
    inputType: "text",
    setValue: (input, value) => {
        input.value = value ?? "";
    },
    read: (input) => input.value.trim(),
    applyAttrs: (input, fieldConfig) => {
        input.spellcheck = false;
        input.autocomplete = "off";
        // i18n-neutral: a colour as it is typed
        input.placeholder = fieldConfig.placeholder ? String(fieldConfig.placeholder) : "#3366cc";
    },
    wrapInput: withPicker,
});

function validator(value: string | null | undefined, fieldConfig: FieldConfig): string | null {
    if (fieldConfig.required) {
        const err = vRequired(value);
        if (err) return err;
    }
    const v = (value ?? "").trim();
    if (!v) return null;
    return HEX.test(v) || FUNCTION.test(v) || NAME.test(v) ? null : "form.error.color";
}

/**
 * A CSS colour, edited as text with a colour picker beside it.
 *
 * Registered under the id `color`, and selected when a field declares `"type": "color"`.
 * The value is the string as written — hex, `rgb()`/`rgba()`, `hsl()`/`hsla()` or a colour
 * name — so a value the picker cannot show (a transparency, a name) is kept as is; the picker
 * follows any hex value and writes `#rrggbb`. Like every component it exposes two surfaces:
 * `formRender` (editable, honouring `ctx.readOnly`) and `validator`, which refuses a string
 * that is none of those forms with the key `form.error.color`.
 */
export const colorComponent: ComponentDefinition<string> = {
    id: "color",
    defaults: "",
    formRender,
    validator,
};
