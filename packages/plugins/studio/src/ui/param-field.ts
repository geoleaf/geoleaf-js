/*!
 * @geoleaf-plugins/studio — one parameter, with its switch
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A parameter of a form: a switch that says whether the key is written in the profile, the field
 * that edits its value, and what the integrator needs beside it — when the change applies, and
 * the help, the default and the status on demand.
 *
 * Switched off, the field shows the default the code applies, read-only. A value is committed
 * when the field is left (the `change` event), not at each keystroke, so one edit is one step of
 * the history; a value its component refuses is shown with its error and not committed.
 */

import {
    ComponentRegistry,
    _getLabel as fieldLabel,
    checkboxComponent,
    colorComponent,
    dropdownComponent,
    numberComponent,
    tagsComponent,
    textComponent,
    type FieldConfig,
    type RenderCtx,
} from "@geoleaf/field-renderer";
import { createEl, getActiveLang, tLabel } from "@geoleaf/host-runtime";

import type { JsonValue, Param } from "@geoleaf/profile-kit";

import { labelWith, textEl } from "./dom.js";
import { renderJsonField } from "./param-json.js";

/** Statuses the inventory gives a key the map no longer reads, or reads under another name. */
const DEPRECATED = new Set(["legacy", "dead", "alias", "orphan", "broken"]);

/** Components that report a change with no native `change` event to wait for. */
const IMMEDIATE = new Set(["tags"]);

/**
 * The field components a form can ask for — the widgets the descriptor generator emits, `url`
 * drawn as text (a profile URL may be relative, which the `url` component refuses). Registered
 * by name rather than with `registerBuiltinComponents()`: the studio draws no gallery, rating or
 * opening hours, and the other eighteen would weigh on its chunk for nothing. A test holds this
 * list to the widgets of the generated descriptor.
 */
export const FORM_COMPONENT_IDS: readonly string[] = [
    textComponent.id,
    numberComponent.id,
    checkboxComponent.id,
    dropdownComponent.id,
    tagsComponent.id,
    colorComponent.id,
];

/**
 * Registers the field components the forms are drawn with. Idempotent, and harmless beside a
 * plugin that registers the whole catalogue: a registration replaces an id with the same
 * definition.
 */
export function registerFormComponents(): void {
    ComponentRegistry.register(textComponent);
    ComponentRegistry.register(numberComponent);
    ComponentRegistry.register(checkboxComponent);
    ComponentRegistry.register(dropdownComponent);
    ComponentRegistry.register(tagsComponent);
    ComponentRegistry.register(colorComponent);
}

/** What a key currently is. */
export interface ParamState {
    readonly on: boolean;
    readonly value: JsonValue | undefined;
    readonly touched: boolean;
}

/** What a parameter row can ask for. */
interface ParamIntents {
    /** Switches the key on with this value. */
    readonly set: (value: JsonValue) => void;
    /** Switches the key off. */
    readonly off: () => void;
}

/** How a row is drawn. */
interface ParamOptions {
    /** A stable id: the row's controls are named after it, so focus survives a redraw. */
    readonly id: string;
    /** The text naming the key. */
    readonly label: string;
    /** A key the studio maintains itself: shown, never edited. */
    readonly readOnly?: boolean;
    /** Values offered while typing — the inspected attribute names, for a key that names one. */
    readonly suggestions?: readonly string[] | null;
}

/**
 * Tells whether the inventory marks a key as no longer read, or read under another name.
 *
 * @param param - The parameter.
 * @returns `true` for a deprecated key.
 */
export function isDeprecated(param: Param): boolean {
    return DEPRECATED.has(param.status);
}

/**
 * The switch that writes a key or leaves it out — on, the key is written; off, the default rules.
 *
 * @param id - The row's id; the switch takes `<id>-on`.
 * @param label - What the key is called, for its accessible name.
 * @param on - Whether the key is written.
 * @param readOnly - Whether the switch is shown without being usable.
 * @param change - Called with the new state when it is toggled.
 * @returns The checkbox.
 */
export function keySwitch(
    id: string,
    label: string,
    on: boolean,
    readOnly: boolean,
    change: (on: boolean) => void
): HTMLInputElement {
    const toggle = createEl("input", "gl-studio-param__switch", {
        type: "checkbox",
        id: `${id}-on`,
    });
    toggle.checked = on;
    toggle.disabled = readOnly;
    toggle.setAttribute("aria-label", tLabel("studio.param.switch").replace("{key}", label));
    toggle.addEventListener("change", () => change(toggle.checked));
    return toggle;
}

/** What a field offers while typing: the names the caller gives, else the key's known values. */
function suggestionsOf(param: Param, options: ParamOptions): readonly string[] | null {
    return options.suggestions ?? param.choices?.map(String) ?? null;
}

/**
 * Renders one parameter row.
 *
 * @param param - The parameter.
 * @param state - Its current state.
 * @param intents - What its controls ask for.
 * @param options - Its id, its label, and whether it is read-only.
 * @returns The row.
 */
export function renderParam(
    param: Param,
    state: ParamState,
    intents: ParamIntents,
    options: ParamOptions
): HTMLElement {
    const { id, label } = options;
    const readOnly = !!options.readOnly;
    const row = createEl("div", "gl-studio-param", { "data-key": param.key });
    if (state.touched) row.classList.add("gl-studio-param--touched");
    if (param.widget === "checkbox") row.classList.add("gl-studio-param--checkbox");
    const shown = state.on ? state.value : param.default;

    const toggle = keySwitch(id, label, state.on, readOnly, (on) => {
        if (!on) intents.off();
        else intents.set(shown ?? emptyValue(param));
    });

    const field =
        param.widget === "json" || param.widget === "collection"
            ? renderJsonField({
                  id: `gl-field-${id}`,
                  label,
                  value: shown,
                  readOnly: readOnly || !state.on,
                  commit: (value) => intents.set(value),
              })
            : renderComponentField(param, shown, intents, {
                  id,
                  label,
                  readOnly: readOnly || !state.on,
                  suggestions: suggestionsOf(param, options),
              });

    row.append(toggle, field, metaLine(param, id));
    row.append(helpBlock(param, id));
    return row;
}

function renderComponentField(
    param: Param,
    shown: JsonValue | undefined,
    intents: ParamIntents,
    options: Required<ParamOptions>
): HTMLElement {
    const type = param.widget === "url" ? "text" : param.widget;
    const component = ComponentRegistry.get(type) ?? ComponentRegistry.get("text");
    if (!component) throw new Error("[Studio] form components are not registered");
    const config = fieldConfigOf(param, type, options);
    const ctx: RenderCtx = { lang: getActiveLang(), readOnly: options.readOnly };
    let latest: JsonValue | undefined;
    let pending = false;
    const field = component.formRender(
        toComponentValue(param, shown, options.readOnly),
        config,
        (value: unknown) => {
            latest = fromComponentValue(param, value);
            pending = true;
            if (IMMEDIATE.has(type)) commit();
        },
        ctx
    );
    const commit = (): void => {
        if (!pending) return;
        pending = false;
        const problem = latest === undefined ? null : component.validator?.(latest, config);
        showError(field, config.id, problem ?? null);
        if (!problem && latest !== undefined) intents.set(latest);
    };
    field.addEventListener("change", commit);
    // A colour field's sample placeholder reads as a default the code does not apply: the field
    // shows the real default when it is off, and nothing else.
    if (type === "color") {
        for (const input of field.querySelectorAll<HTMLInputElement>("input[placeholder]")) {
            input.placeholder = "";
        }
    }
    if (options.suggestions?.length) offer(field, options.id, options.suggestions);
    return field;
}

/**
 * Hangs a list of suggestions on the field's text input. The names come from a third-party file:
 * each is an option's value, set as a property, never parsed as markup.
 */
function offer(field: HTMLElement, id: string, names: readonly string[]): void {
    const input = field.querySelector<HTMLInputElement>('input:not([type]), input[type="text"]');
    if (!input) return;
    const list = createEl("datalist", undefined, { id: `${id}-names` });
    for (const name of names) {
        const option = document.createElement("option");
        option.value = name;
        list.append(option);
    }
    input.setAttribute("list", list.id);
    field.append(list);
}

function fieldConfigOf(param: Param, type: string, options: Required<ParamOptions>): FieldConfig {
    const config: FieldConfig = { id: options.id, type, label: options.label };
    if (param.enum) {
        config.options = param.enum.map((v) => ({ value: String(v), label: String(v) }));
    }
    if (param.min !== undefined) config.min = param.min;
    if (param.max !== undefined) config.max = param.max;
    return config;
}

/**
 * A dropdown speaks strings; the profile keeps the enum's own value. A field switched off shows
 * the default the code applies — and, when there is none, nothing rather than a made-up `0`.
 */
function toComponentValue(param: Param, value: JsonValue | undefined, off: boolean): unknown {
    if (param.widget === "dropdown") return value === undefined ? "" : String(value);
    // `null` is how the descriptor writes « no default ».
    if (off && value == null && (param.widget === "number" || param.widget === "color")) {
        return undefined;
    }
    return value ?? emptyValue(param);
}

function fromComponentValue(param: Param, value: unknown): JsonValue | undefined {
    if (param.widget === "dropdown") return param.enum?.find((v) => String(v) === value);
    if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
    if (typeof value === "string" || typeof value === "boolean") return value;
    if (Array.isArray(value) && value.every((v) => typeof v === "string")) return value;
    return undefined;
}

function emptyValue(param: Param): JsonValue {
    if (param.widget === "checkbox") return false;
    if (param.widget === "tags") return [];
    if (param.widget === "number") return param.min ?? 0;
    if (param.widget === "collection") return param.collection === "map" ? {} : [];
    if (param.widget === "json") return param.type === "array" ? [] : {};
    return param.enum?.[0] ?? "";
}

function showError(field: HTMLElement, id: string, problem: string | null): void {
    const error = field.querySelector<HTMLElement>(".gl-form-error");
    const input = field.querySelector<HTMLElement>(`#gl-field-${CSS.escape(id)}`);
    if (!error) return;
    error.id = `gl-field-${id}-error`;
    error.textContent = problem ? fieldLabel(problem) : "";
    error.hidden = !problem;
    input?.setAttribute("aria-invalid", String(!!problem));
    if (problem) input?.setAttribute("aria-describedby", error.id);
    else input?.removeAttribute("aria-describedby");
}

function metaLine(param: Param, id: string): HTMLElement {
    const meta = createEl("div", "gl-studio-param__meta");
    const when = param.live ? "studio.param.live" : "studio.param.reload";
    meta.append(
        textEl(
            "span",
            param.live ? "gl-studio-badge gl-studio-badge--live" : "gl-studio-badge",
            tLabel(when)
        )
    );
    if (param.advanced)
        meta.append(textEl("span", "gl-studio-badge", tLabel("studio.param.advanced")));
    if (isDeprecated(param)) {
        meta.append(
            textEl(
                "span",
                "gl-studio-badge gl-studio-badge--warn",
                tLabel("studio.param.deprecated")
            )
        );
    }
    const more = textEl("button", "gl-studio-link", tLabel("studio.param.help"));
    more.type = "button";
    more.setAttribute("aria-expanded", "false");
    more.setAttribute("aria-controls", `${id}-help`);
    more.addEventListener("click", () => {
        const help = document.getElementById(`${id}-help`);
        if (!help) return;
        help.hidden = !help.hidden;
        more.setAttribute("aria-expanded", String(!help.hidden));
    });
    meta.append(more);
    return meta;
}

/**
 * A help text whose `back-quoted` segments read as code. The text comes from the parameter
 * inventory: every segment is set as text, never parsed as markup.
 */
function withCode(text: string): HTMLElement {
    const p = createEl("p");
    text.split("`").forEach((part, i) => {
        if (!part) return;
        p.append(i % 2 ? textEl("code", undefined, part) : document.createTextNode(part));
    });
    return p;
}

function helpBlock(param: Param, id: string): HTMLElement {
    const help = createEl("div", "gl-studio-param__help", { id: `${id}-help` });
    help.hidden = true;
    if (param.help) help.append(withCode(param.help));
    if (param.choices) {
        const values = param.choices.map((value) => `\`${String(value)}\``).join(", ");
        help.append(withCode(labelWith("studio.param.choices", { values })));
    }
    const facts = createEl("p", "gl-studio-param__facts");
    facts.append(textEl("span", undefined, tLabel("studio.param.default")), " ");
    facts.append(
        param.default === undefined
            ? textEl("span", undefined, tLabel("studio.param.noDefault"))
            : textEl("code", undefined, JSON.stringify(param.default))
    );
    facts.append(" · ", textEl("span", undefined, tLabel(`studio.paramStatus.${param.status}`)));
    help.append(facts);
    return help;
}
