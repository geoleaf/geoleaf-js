/*!
 * @geoleaf-plugins/studio — a collection edited element by element
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A list of objects (themes, sections, columns…) or a map of objects keyed by id (basemaps) is
 * edited as a repeatable group: one fieldset per element, its keys as fields, and buttons to add,
 * remove and — for a list — move an element. The collection is written WHOLE: every gesture
 * builds the next collection from the current one and hands it to the draft as one value, so a
 * key the studio does not know inside an element is carried along untouched.
 */

import { createEl, tLabel } from "@geoleaf/host-runtime";

import { getAt, removeAt, setAt } from "../domain/json-pointer.js";
import { type JsonObject, type JsonValue, isJsonObject } from "../domain/json.js";
import type { Param } from "../services/descriptor.js";

import { actionButton, textEl } from "./dom.js";
import { renderParam, type ParamState } from "./param-field.js";

/** A collection to draw. */
interface CollectionOptions {
    /** Stable id the controls are named after. */
    readonly id: string;
    readonly param: Param;
    /** Every parameter under the collection's key — its elements' keys, at any depth. */
    readonly under: readonly Param[];
    readonly state: ParamState;
    readonly readOnly: boolean;
    /** Hands the next collection to the draft; `focusId` is focused after the redraw. */
    readonly commit: (next: JsonValue, focusId?: string) => void;
    /** Switches the collection off. */
    readonly off: () => void;
    /** Whether an element's key is drawn — the advanced and deprecated keys stay hidden until
     * the filter bar asks for them, inside an element as at the root. Every key when absent. */
    readonly visible?: (param: Param) => boolean;
    /** What to offer while a key is typed, by its full key. */
    readonly suggest?: (key: string) => readonly string[] | null;
}

/**
 * Renders a collection as a repeatable group.
 *
 * @param options - The collection.
 * @returns Its fieldset.
 */
export function renderCollection(options: CollectionOptions): HTMLElement {
    const { id, param, state, readOnly } = options;
    const box = createEl("fieldset", "gl-studio-collection", { "data-key": param.key });
    box.append(textEl("legend", "gl-studio-collection__title", param.key));
    const toggle = createEl("input", "gl-studio-param__switch", {
        type: "checkbox",
        id: `${id}-on`,
    });
    toggle.checked = state.on;
    toggle.disabled = readOnly;
    toggle.setAttribute("aria-label", tLabel("studio.param.switch").replace("{key}", param.key));
    toggle.addEventListener("change", () => {
        if (toggle.checked) options.commit(param.collection === "map" ? {} : [], `${id}-on`);
        else options.off();
    });
    box.append(toggle);
    if (param.help) box.append(textEl("p", "gl-studio-help", param.help));
    if (!state.on) return box;

    const value = state.value;
    const entries = elementsOf(param, value);
    if (!entries.length) box.append(textEl("p", "gl-studio-help", tLabel("studio.param.empty")));
    entries.forEach(([name, element], index) => {
        box.append(renderElement(options, entries, name, element, index));
    });
    if (!readOnly) box.append(addControl(options, entries));
    return box;
}

type Entry = [name: string, element: JsonObject];

function elementsOf(param: Param, value: JsonValue | undefined): Entry[] {
    if (param.collection === "map") {
        return isJsonObject(value)
            ? Object.entries(value).map(([k, v]): Entry => [k, isJsonObject(v) ? v : {}])
            : [];
    }
    return Array.isArray(value)
        ? value.map((v, i): Entry => [String(i), isJsonObject(v) ? v : {}])
        : [];
}

function rebuild(param: Param, entries: readonly Entry[]): JsonValue {
    if (param.collection !== "map") return entries.map(([, element]) => element);
    const out: JsonObject = {};
    for (const [name, element] of entries) {
        Object.defineProperty(out, name, {
            value: element,
            enumerable: true,
            writable: true,
            configurable: true,
        });
    }
    return out;
}

function renderElement(
    options: CollectionOptions,
    entries: readonly Entry[],
    name: string,
    element: JsonObject,
    index: number
): HTMLElement {
    const { id, param, readOnly } = options;
    const elementId = `${id}-${index}`;
    const group = createEl("fieldset", "gl-studio-element");
    const title =
        param.collection === "map" ? name : `${tLabel("studio.param.element")} ${index + 1}`;
    group.append(textEl("legend", "gl-studio-element__title", title));
    const replace = (next: JsonObject, focusId?: string): void => {
        const copy = entries.map((e, i): Entry => (i === index ? [e[0], next] : e));
        options.commit(rebuild(param, copy), focusId);
    };
    const prefix = `${param.key}[].`;
    const direct = options.under.filter(
        (p) => p.key.startsWith(prefix) && !p.key.slice(prefix.length).includes("[]")
    );
    direct.forEach((child, j) => {
        const rest = child.key.slice(prefix.length);
        if (direct.some((other) => other.key.startsWith(`${child.key}.`))) return;
        if (options.visible && !options.visible(child)) return;
        const keys = rest.split(".");
        const childId = `${elementId}-${j}`;
        const value = getAt(element, keys);
        const state: ParamState = { on: value !== undefined, value, touched: false };
        if (child.widget === "collection") {
            group.append(
                renderCollection({
                    id: childId,
                    param: { ...child, key: rest },
                    under: options.under
                        .filter((p) => p.key.startsWith(`${child.key}[]`))
                        .map((p) => ({ ...p, key: p.key.slice(prefix.length) })),
                    state,
                    readOnly,
                    commit: (next, focusId) => replace(setAt(element, keys, next), focusId),
                    off: () => replace(removeAt(element, keys), `${childId}-on`),
                    ...(options.visible ? { visible: options.visible } : {}),
                })
            );
            return;
        }
        group.append(
            renderParam(
                child,
                state,
                {
                    set: (v) => replace(setAt(element, keys, v)),
                    off: () => replace(removeAt(element, keys), `${childId}-on`),
                },
                {
                    id: childId,
                    label: rest,
                    readOnly,
                    suggestions: options.suggest?.(child.key) ?? null,
                }
            )
        );
    });
    if (!readOnly) group.append(elementActions(options, entries, index, elementId));
    return group;
}

function elementActions(
    options: CollectionOptions,
    entries: readonly Entry[],
    index: number,
    elementId: string
): HTMLElement {
    const { id, param } = options;
    const bar = createEl("div", "gl-studio-element__actions");
    const move = (to: number, key: string): void => {
        const copy = [...entries];
        const [moved] = copy.splice(index, 1);
        copy.splice(to, 0, moved as Entry);
        options.commit(rebuild(param, copy), `${id}-${to}-${key}`);
    };
    if (param.collection !== "map") {
        const up = actionButton("studio.param.moveUp", () => move(index - 1, "up"));
        up.id = `${elementId}-up`;
        up.disabled = index === 0;
        const down = actionButton("studio.param.moveDown", () => move(index + 1, "down"));
        down.id = `${elementId}-down`;
        down.disabled = index === entries.length - 1;
        bar.append(up, down);
    }
    const remove = actionButton(
        "studio.param.removeElement",
        () => {
            const copy = entries.filter((_, i) => i !== index);
            options.commit(rebuild(param, copy), `${id}-add`);
        },
        "gl-studio-btn gl-studio-btn--danger"
    );
    remove.id = `${elementId}-remove`;
    bar.append(remove);
    return bar;
}

function addControl(options: CollectionOptions, entries: readonly Entry[]): HTMLElement {
    const { id, param } = options;
    if (param.collection !== "map") {
        const add = actionButton("studio.param.addElement", () =>
            options.commit(rebuild(param, [...entries, [String(entries.length), {}]]), `${id}-add`)
        );
        add.id = `${id}-add`;
        return add;
    }
    const form = createEl("form", "gl-studio-element__add", { novalidate: "" });
    const input = createEl("input", "gl-studio-input", {
        id: `${id}-add-id`,
        type: "text",
        autocomplete: "off",
        spellcheck: "false",
    });
    const label = textEl("label", undefined, tLabel("studio.param.newKey"));
    label.htmlFor = input.id;
    const add = textEl("button", "gl-studio-btn", tLabel("studio.param.addElement"));
    add.type = "submit";
    add.id = `${id}-add`;
    const error = textEl("p", "gl-studio-error", "");
    error.id = `${id}-add-error`;
    form.append(label, input, add, error);
    form.addEventListener("submit", (event) => {
        event.preventDefault();
        const name = input.value.trim();
        const taken = entries.some(([n]) => n === name);
        const problem = !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(name)
            ? "studio.param.keyInvalid"
            : taken
              ? "studio.id.taken"
              : null;
        error.textContent = problem ? tLabel(problem) : "";
        input.setAttribute("aria-invalid", String(problem !== null));
        if (problem) {
            input.setAttribute("aria-describedby", error.id);
            input.focus();
            return;
        }
        options.commit(rebuild(param, [...entries, [name, {}]]), `${id}-add-id`);
    });
    return form;
}
