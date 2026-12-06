/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Keyboard pointer — the DOM: a crosshair at the centre of the map, and a panel that says
 * what is asked, which keys do what, where the centre is, and offers the same thing through
 * buttons and a typed field. No behaviour here: `keyboard-pointer.ts` wires it.
 *
 * Every text goes through `textContent`; an address label comes from a third-party service.
 */

import { getLabel } from "../../../utils/i18n/i18n.js";
import type { AddressMatch } from "../address-search.js";

const TITLE_ID = "gl-map-pointer-title";
const HINT_ID = "gl-map-pointer-hint";
const INPUT_ID = "gl-map-pointer-input";

/** A pan direction: the label key and the pixel sign on each axis. */
interface PanDirection {
    readonly key: string;
    /** The arrow shown on the button; the name comes from `key`. */
    readonly glyph: string;
    readonly dx: -1 | 0 | 1;
    readonly dy: -1 | 0 | 1;
}

/** The four directions, in the reading order of the arrow keys on a keyboard. */
const PAN_DIRECTIONS: readonly PanDirection[] = [
    { key: "map_access.pointer.pan.north", glyph: "↑", dx: 0, dy: -1 },
    { key: "map_access.pointer.pan.west", glyph: "←", dx: -1, dy: 0 },
    { key: "map_access.pointer.pan.east", glyph: "→", dx: 1, dy: 0 },
    { key: "map_access.pointer.pan.south", glyph: "↓", dx: 0, dy: 1 },
];

/** The panel's parts the pointer reads or writes. */
export interface PointerPanel {
    readonly root: HTMLElement;
    readonly crosshair: HTMLElement;
    readonly position: HTMLElement;
    readonly panButtons: readonly HTMLButtonElement[];
    readonly form: HTMLFormElement;
    readonly input: HTMLInputElement;
    readonly searchStatus: HTMLElement;
    readonly matches: HTMLElement;
    readonly count: HTMLElement | null;
    readonly validate: HTMLButtonElement;
    readonly undo: HTMLButtonElement | null;
    readonly finish: HTMLButtonElement | null;
    readonly cancel: HTMLButtonElement;
}

/** A `<button type="button">` with a class and a text. */
function _button(className: string, text: string): HTMLButtonElement {
    const b = document.createElement("button");
    b.type = "button";
    b.className = className;
    b.textContent = text;
    return b;
}

/** An element with a class, and a text when given. */
function _el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className: string,
    text?: string
): HTMLElementTagNameMap[K] {
    const el = document.createElement(tag);
    el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
}

/** The four pan buttons, named by their direction — an arrow glyph alone says nothing. */
function _panGroup(): { group: HTMLElement; buttons: HTMLButtonElement[] } {
    const group = _el("div", "gl-map-pointer__pan");
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", getLabel("map_access.pointer.pan.label"));
    const buttons = PAN_DIRECTIONS.map((d, i) => {
        const b = _button(`gl-map-pointer__pan-btn gl-map-pointer__pan-btn--${i}`, d.glyph);
        b.setAttribute("aria-label", getLabel(d.key));
        b.dataset["dx"] = String(d.dx);
        b.dataset["dy"] = String(d.dy);
        group.appendChild(b);
        return b;
    });
    return { group, buttons };
}

/** The "coordinates or address" form. */
function _searchForm(): { form: HTMLFormElement; input: HTMLInputElement } {
    const form = _el("form", "gl-map-pointer__search");
    form.setAttribute("role", "search");
    const label = _el(
        "label",
        "gl-map-pointer__search-label",
        getLabel("map_access.pointer.search.label")
    );
    label.htmlFor = INPUT_ID;
    const row = _el("div", "gl-map-pointer__search-row");
    const input = _el("input", "gl-map-pointer__input");
    input.id = INPUT_ID;
    input.type = "text";
    input.autocomplete = "off";
    input.spellcheck = false;
    const go = _el("button", "gl-map-pointer__go", getLabel("map_access.pointer.search.go"));
    go.type = "submit";
    row.append(input, go);
    form.append(label, row);
    return { form, input };
}

/**
 * Builds the crosshair and the panel, unattached.
 *
 * @param prompt - What is asked, said as the panel's title.
 * @param session - `true` for a run of points: "add" instead of "validate", plus undo and finish.
 */
export function buildPointerPanel(prompt: string, session: boolean): PointerPanel {
    const crosshair = _el("div", "gl-map-pointer__crosshair");
    crosshair.setAttribute("aria-hidden", "true");

    const root = _el("section", "gl-map-pointer");
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-labelledby", TITLE_ID);
    root.setAttribute("aria-describedby", HINT_ID);

    const title = _el("h2", "gl-map-pointer__title", prompt);
    title.id = TITLE_ID;
    const hintKey = session ? "map_access.pointer.hint.session" : "map_access.pointer.hint";
    const hint = _el("p", "gl-map-pointer__hint", getLabel(hintKey));
    hint.id = HINT_ID;
    const position = _el("p", "gl-map-pointer__position");
    const { group, buttons } = _panGroup();
    const { form, input } = _searchForm();
    const searchStatus = _el("p", "gl-map-pointer__search-status");
    const matches = _el("ul", "gl-map-pointer__matches");
    const count = session ? _el("p", "gl-map-pointer__count") : null;

    const actions = _el("div", "gl-map-pointer__actions");
    const validateKey = session ? "map_access.pointer.add" : "map_access.pointer.validate";
    const validate = _button("gl-map-pointer__validate", getLabel(validateKey));
    const undo = session
        ? _button("gl-map-pointer__undo", getLabel("map_access.pointer.undo"))
        : null;
    const finish = session
        ? _button("gl-map-pointer__finish", getLabel("map_access.pointer.finish"))
        : null;
    const cancel = _button("gl-map-pointer__cancel", getLabel("map_access.pointer.cancel"));
    actions.append(...[validate, undo, finish, cancel].filter((b): b is HTMLButtonElement => !!b));

    root.append(title, hint, position, group, form, searchStatus, matches);
    if (count) root.appendChild(count);
    root.appendChild(actions);

    return {
        root,
        crosshair,
        position,
        panButtons: buttons,
        form,
        input,
        searchStatus,
        matches,
        count,
        validate,
        undo,
        finish,
        cancel,
    };
}

/** Lists address matches as buttons; activating one calls `onPick` with it. */
export function renderMatches(
    list: HTMLElement,
    matches: readonly AddressMatch[],
    onPick: (m: AddressMatch) => void
): void {
    list.replaceChildren();
    for (const m of matches) {
        const li = document.createElement("li");
        const b = _button("gl-map-pointer__match", m.label);
        b.addEventListener("click", () => onPick(m));
        li.appendChild(b);
        list.appendChild(li);
    }
}
