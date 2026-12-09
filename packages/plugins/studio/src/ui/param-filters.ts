/*!
 * @geoleaf-plugins/studio — finding a parameter in a form
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A file can hold a hundred keys. The filter bar narrows its form: a search over the key and its
 * help, « modified only », and two families hidden until asked for — the advanced keys and the
 * deprecated ones, which an integrator rarely needs and which would otherwise crowd the rest.
 * The bar's state belongs to the window, not to a form: it survives a redraw and a change of tab.
 */

import { createEl, tLabel } from "@geoleaf/host-runtime";

import type { Param } from "../services/descriptor.js";

import { textEl } from "./dom.js";
import { isDeprecated } from "./param-field.js";

/** What the filter bar currently asks for. */
export interface FilterState {
    query: string;
    modifiedOnly: boolean;
    advanced: boolean;
    deprecated: boolean;
}

/**
 * The bar's starting state: everything but the advanced and deprecated keys.
 *
 * @returns A fresh state.
 */
export function initialFilters(): FilterState {
    return { query: "", modifiedOnly: false, advanced: false, deprecated: false };
}

/**
 * Tells whether a parameter passes the filters.
 *
 * @param param - The parameter.
 * @param touched - Whether the user changed it since the profile was opened.
 * @param filters - The bar's state.
 * @returns `true` when it is shown.
 * @example
 * matches(param, false, { ...initialFilters(), query: "thème" }); // searches key and help
 */
export function matches(param: Param, touched: boolean, filters: FilterState): boolean {
    if (filters.modifiedOnly && !touched) return false;
    if (param.advanced && !filters.advanced) return false;
    if (isDeprecated(param) && !filters.deprecated) return false;
    const query = fold(filters.query.trim());
    return !query || fold(`${param.key} ${param.help}`).includes(query);
}

/**
 * Renders the filter bar.
 *
 * @param filters - The state it edits in place.
 * @param onChange - Called after each change, to redraw the list.
 * @returns The bar.
 */
export function renderFilterBar(filters: FilterState, onChange: () => void): HTMLElement {
    const bar = createEl("div", "gl-studio-filters", { role: "search" });
    const search = createEl("input", "gl-studio-input gl-studio-filters__search", {
        id: "gl-studio-filter-query",
        type: "search",
        autocomplete: "off",
        spellcheck: "false",
    });
    search.value = filters.query;
    const label = textEl("label", "gl-studio-filters__label", tLabel("studio.filter.search"));
    label.htmlFor = search.id;
    search.addEventListener("input", () => {
        filters.query = search.value;
        onChange();
    });
    bar.append(label, search);
    // Each flag reads and writes its field by name: no key computed at run time reaches the state.
    const flags: ReadonlyArray<
        readonly [id: string, label: string, get: () => boolean, set: (on: boolean) => void]
    > = [
        [
            "modifiedOnly",
            "studio.filter.modified",
            () => filters.modifiedOnly,
            (on) => (filters.modifiedOnly = on),
        ],
        [
            "advanced",
            "studio.filter.advanced",
            () => filters.advanced,
            (on) => (filters.advanced = on),
        ],
        [
            "deprecated",
            "studio.filter.deprecated",
            () => filters.deprecated,
            (on) => (filters.deprecated = on),
        ],
    ];
    for (const [name, key, get, set] of flags) {
        const box = createEl("input", undefined, {
            type: "checkbox",
            id: `gl-studio-filter-${name}`,
        });
        box.checked = get();
        box.addEventListener("change", () => {
            set(box.checked);
            onChange();
        });
        const flag = createEl("label", "gl-studio-filters__flag");
        flag.append(box, " ", tLabel(key));
        bar.append(flag);
    }
    return bar;
}

/** Lower case, without accents: « thème » finds « Theme ». */
function fold(text: string): string {
    return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}
