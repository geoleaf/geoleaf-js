/*!
 * @geoleaf-plugins/studio — the tab bars
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * One bar per level of the current route, each a WAI-ARIA tab list: one tab in the tab order,
 * arrows, Home and End move and activate. Each bar also carries a `<select>` with the same
 * entries, which the sheet shows instead of the bar on a narrow screen.
 *
 * Every text comes from the draft or a dictionary and is set with `textContent`: a file or a
 * module named `<img onerror=…>` shows as those characters.
 */

import { createEl, resolveRovingIndex, tLabel } from "@geoleaf/host-runtime";

import type { TabLabel, TabNode } from "../domain/tree.js";

/** One level of tabs to draw. */
export interface TabLevel {
    /** The route down to this level, exclusive. */
    readonly parent: readonly string[];
    /** The tabs of the level. */
    readonly tabs: readonly TabNode[];
    /** The id of the selected tab. */
    readonly selected: string;
}

/** What the bars need from the shell. */
interface TabBarsOptions {
    /** The levels, top first. */
    readonly levels: readonly TabLevel[];
    /** The id of the panel every tab controls. */
    readonly panelId: string;
    /** Tells whether a tab's file or folder holds a modification. */
    readonly isModified: (tab: TabNode) => boolean;
    /** Asked to show another route. */
    readonly navigate: (route: string[]) => void;
}

/**
 * The text of a tab title.
 *
 * @param label - A translated key or a name shown as it is.
 * @returns The text to show.
 */
export function labelText(label: TabLabel): string {
    return "key" in label ? tLabel(label.key) : label.text;
}

/**
 * Builds the id of a tab element from its route — stable across renders, so focus can be put
 * back on the tab the user was on.
 *
 * @param route - The route of the tab.
 * @returns An id made of safe characters only.
 */
export function tabElementId(route: readonly string[]): string {
    return `gl-studio-tab-${route.join("--").replace(/[^a-z0-9_-]/gi, "_")}`;
}

/**
 * Draws the bars into a container, replacing what it held.
 *
 * @param container - The element that holds the bars.
 * @param options - Levels, panel, modification test, navigation.
 */
export function renderTabBars(container: HTMLElement, options: TabBarsOptions): void {
    container.replaceChildren(
        ...options.levels.map((level, depth) => renderLevel(level, depth, options))
    );
}

function levelName(level: TabLevel): string {
    return level.parent.length === 0
        ? tLabel("studio.tabs.root")
        : tLabel("studio.tabs.level").replace("{path}", level.parent.join(" / "));
}

function renderLevel(level: TabLevel, depth: number, options: TabBarsOptions): HTMLElement {
    const name = levelName(level);
    const bar = createEl("div", "gl-studio-tabbar");
    const list = createEl("div", "gl-studio-tablist", { role: "tablist", "aria-label": name });
    for (const tab of level.tabs) list.append(renderTab(level, tab, options));
    list.addEventListener("keydown", (event) => onKey(event, list, options.navigate));
    bar.append(list, renderSelect(level, depth, name, options.navigate));
    return bar;
}

function renderTab(level: TabLevel, tab: TabNode, options: TabBarsOptions): HTMLElement {
    const route = [...level.parent, tab.id];
    const selected = tab.id === level.selected;
    const button = createEl(
        "button",
        tab.add ? "gl-studio-tab gl-studio-tab--add" : "gl-studio-tab",
        {
            type: "button",
            role: "tab",
            id: tabElementId(route),
            "aria-selected": String(selected),
            "aria-controls": options.panelId,
            tabindex: selected ? "0" : "-1",
            "data-route": JSON.stringify(route),
        }
    );
    const title = labelText(tab.label);
    if (tab.add) {
        button.setAttribute("aria-label", title);
        button.title = title;
        button.append(textSpan("gl-studio-tab__label", "+", true));
    } else {
        button.append(textSpan("gl-studio-tab__label", title));
    }
    if (tab.path && options.isModified(tab)) {
        button.append(textSpan("gl-studio-mark", "●", true));
        button.append(textSpan("gl-studio-sr", tLabel("studio.mark.modified")));
    }
    button.addEventListener("click", () => options.navigate(route));
    return button;
}

function renderSelect(
    level: TabLevel,
    depth: number,
    name: string,
    navigate: (route: string[]) => void
): HTMLElement {
    const id = `gl-studio-tabselect-${depth}`;
    const select = createEl("select", "gl-studio-input", { id });
    for (const tab of level.tabs) {
        const option = createEl("option", undefined, { value: tab.id });
        option.textContent = tab.add ? `+ ${labelText(tab.label)}` : labelText(tab.label);
        option.selected = tab.id === level.selected;
        select.append(option);
    }
    select.addEventListener("change", () => navigate([...level.parent, select.value]));
    const label = createEl("label", undefined, { for: id });
    label.textContent = name;
    const wrap = createEl("div", "gl-studio-tabselect");
    wrap.append(label, select);
    return wrap;
}

/** True for what `data-route` holds when this module wrote it: a list of texts. */
function _isRoute(value: unknown): value is string[] {
    return Array.isArray(value) && value.every((part) => typeof part === "string");
}

function onKey(event: KeyboardEvent, list: HTMLElement, navigate: (route: string[]) => void): void {
    const tabs = [...list.querySelectorAll<HTMLElement>('[role="tab"]')];
    const current = tabs.indexOf(event.target as HTMLElement);
    if (current < 0) return;
    const next = resolveRovingIndex(event.key, current, tabs.length);
    if (next === null) return;
    event.preventDefault();
    const target = tabs[next];
    if (!target) return;
    const route: unknown = JSON.parse(target.dataset["route"] ?? "[]");
    if (_isRoute(route)) navigate(route);
}

function textSpan(className: string, text: string, hidden = false): HTMLElement {
    const span = createEl("span", className, hidden ? { "aria-hidden": "true" } : undefined);
    span.textContent = text;
    return span;
}
