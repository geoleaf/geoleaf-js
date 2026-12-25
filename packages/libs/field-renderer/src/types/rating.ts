/*!
 * @geoleaf/field-renderer — rating component
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 *
 * fieldConfig extras:
 *   halfStars?: boolean  — enable half-star increments (step 0.5)
 *   maxStars?: number    — max stars count (default 5)
 * https://geoleaf.dev
 */
import type { ComponentDefinition, FieldConfig, RenderCtx } from "../contract.js";
import { required as vRequired, range as vRange } from "../validators.js";
import { _activeLang, _el, _getLabelWith } from "../helpers.js";

/**
 * Build a row of star <span> elements for read-only display.
 *
 * The row is ONE image named in words (« 3,5 sur 5 »): the stars are drawn glyphs a screen
 * reader would otherwise spell out one by one, and a bare « 3.5/5 » on a role-less span is a
 * name ARIA does not allow there, in no language.
 */
export function buildStarDisplay(rating: number, maxStars: number): HTMLElement {
    const wrap = _el("span", "gl-rating");
    wrap.setAttribute("role", "img");
    wrap.setAttribute(
        "aria-label",
        _getLabelWith("form.aria.stars", rating.toLocaleString(_activeLang()), maxStars)
    );
    for (let i = 1; i <= maxStars; i++) {
        const star = _el("span");
        star.className =
            i <= Math.floor(rating)
                ? "gl-rating__star gl-rating__star--filled"
                : rating >= i - 0.5 && rating < i
                  ? "gl-rating__star gl-rating__star--half"
                  : "gl-rating__star gl-rating__star--empty";
        star.textContent =
            i <= Math.floor(rating) ? "★" : rating >= i - 0.5 && rating < i ? "⯨" : "☆";
        wrap.appendChild(star);
    }
    return wrap;
}

/** What {@link buildStarRadios} needs to build a group of star radios. */
interface StarRadiosSpec {
    /** Shared `name` of the radios, and the prefix of their ids — unique in the page. */
    name: string;
    /** The group's name, shown as its legend. */
    legend: string;
    /** Number of stars. */
    maxStars: number;
    /** 1, or 0.5 for half stars. */
    step: number;
    /** The value checked at first, `0` for none. */
    value: number;
    /** Disables every radio. */
    readOnly?: boolean;
    /** Marks the legend required (the bridge adds the word). */
    required?: boolean;
    /** Language the step values are written in (« 1,5 » in French). */
    lang: string;
    /** Called with the value chosen. */
    onPick(value: number): void;
}

/**
 * A rating as a group of real radios under a legend: one radio per step, each labelled by its
 * star and named « 3 out of 5 » in the active language. The arrows move between them natively,
 * and a choice repaints the stars IN PLACE — rebuilt on each click and each hover, the old
 * buttons dropped the focus at the first press.
 *
 * @param spec - The group's name, size, value and callback.
 * @returns the `<fieldset>`, with its legend and radios.
 */
export function buildStarRadios(spec: StarRadiosSpec): HTMLFieldSetElement {
    const group = _el("fieldset", "gl-form-rating__group");
    const legend = _el("legend", "gl-form-label");
    legend.textContent = spec.legend;
    if (spec.required) legend.dataset.required = "true";
    group.appendChild(legend);

    const stars = _el("div", "gl-form-rating__stars");
    group.appendChild(stars);
    const labels: Array<{ label: HTMLLabelElement; val: number }> = [];

    function paint(shown: number): void {
        for (const { label, val } of labels) label.classList.toggle("is-active", val <= shown);
    }

    let current = spec.value;
    for (let val = spec.step; val <= spec.maxStars + 1e-9; val += spec.step) {
        const v = Math.round(val / spec.step) * spec.step;
        const input = _el("input", "gl-form-rating__radio");
        input.type = "radio";
        input.name = spec.name;
        input.id = `${spec.name}-${String(v).replace(".", "-")}`;
        input.value = String(v);
        input.checked = v === current;
        input.disabled = !!spec.readOnly;
        input.addEventListener("change", () => {
            if (!input.checked) return;
            current = v;
            paint(current);
            spec.onPick(current);
        });

        const label = _el("label", "gl-form-rating__star");
        label.htmlFor = input.id;
        label.dataset.val = String(v);
        if (spec.step < 1) {
            label.classList.add(
                Number.isInteger(v)
                    ? "gl-form-rating__star--full"
                    : "gl-form-rating__star--half-left"
            );
        }
        const glyph = _el("span");
        glyph.setAttribute("aria-hidden", "true");
        glyph.textContent = "★";
        const words = _el("span", "gl-form-sr-only");
        words.textContent = _getLabelWith(
            "form.aria.stars",
            v.toLocaleString(spec.lang),
            spec.maxStars
        );
        label.append(glyph, words);
        label.addEventListener("mouseover", () => paint(v));
        labels.push({ label, val: v });
        stars.append(input, label);
    }
    stars.addEventListener("mouseleave", () => paint(current));
    paint(current);
    return group;
}

function formRender(
    value: number | null | undefined,
    fieldConfig: FieldConfig,
    onChange: (v: number) => void,
    ctx: RenderCtx
): HTMLElement {
    const maxStars = fieldConfig.maxStars != null ? Number(fieldConfig.maxStars) : 5;
    const halfStars = !!fieldConfig.halfStars;

    const wrap = _el("div", "gl-form-field gl-form-rating");
    const group = buildStarRadios({
        name: `gl-field-${fieldConfig.id}`,
        legend: fieldConfig.label,
        maxStars,
        step: halfStars ? 0.5 : 1,
        value: value ?? 0,
        readOnly: !!ctx.readOnly,
        required: !!fieldConfig.required,
        lang: ctx.lang,
        onPick: onChange,
    });

    const errorEl = _el("span", "gl-form-error");
    errorEl.hidden = true;

    wrap.appendChild(group);
    wrap.appendChild(errorEl);
    return wrap;
}

function validator(value: number | null | undefined, fieldConfig: FieldConfig): string | null {
    if (fieldConfig.required) {
        const err = vRequired(value);
        if (err) return err;
    }
    const maxStars = fieldConfig.maxStars != null ? Number(fieldConfig.maxStars) : 5;
    return vRange(value, 0, maxStars);
}

/**
 * A numeric score, rendered as stars in the sidepanel and as a bounded input in the form.
 *
 * Registered under the id `rating`, and selected when a field declares `"type": "rating"`.
 * Like every component it exposes two surfaces: `formRender` (editable, honouring `ctx.readOnly`) and `validator`.
 */
export const ratingComponent: ComponentDefinition<number> = {
    id: "rating",
    defaults: 0,
    formRender,
    validator,
};
