/*!
 * @geoleaf-plugins/studio — the menu, composed
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The tab of the menu file: the tabs of the interface, the functions each holds, the bottom pane
 * and the settings. A function is added, moved, renamed or taken away by its name, never by its
 * identifier. Every gesture hands the whole next menu to the draft: a key the studio does not know
 * is carried along untouched.
 *
 * Names come from the profile: they are shown as text, never as markup.
 */

import { createEl, tLabel } from "@geoleaf/host-runtime";

import {
    isJsonObject,
    type JsonObject,
    type JsonValue,
    type MenuFunction,
} from "@geoleaf/profile-kit";

import { actionButton, textEl as text } from "./dom.js";
import { select } from "./form-parts.js";

/** What the tab shows. */
export interface MenuTabView {
    /** The menu file, or `null` when the profile has none. */
    readonly menu: JsonObject | null;
    /** The functions a menu can place, or `null` while they load. */
    readonly functions: readonly MenuFunction[] | null;
    /** Whether the host page draws this menu at the moment. */
    readonly isPreviewed: boolean;
}

/** What the tab asks for. */
export interface MenuIntents {
    /** Writes the menu; `focusId` is focused after the redraw. */
    readonly write: (menu: JsonObject, focusId?: string) => void;
    /** Writes the default menu out, to start from. */
    readonly compose: () => void;
    /** Takes the file away. */
    readonly remove: () => void;
    /** Draws the menu on the host page, or gives the page its own back. */
    readonly preview: () => void;
}

/** A list of the menu, and how to write the next one. */
interface ListContext {
    readonly id: string;
    readonly items: readonly JsonObject[];
    /** The functions this list may still take. */
    readonly free: readonly MenuFunction[];
    readonly nameOf: (id: string) => string;
    readonly commit: (items: readonly JsonObject[], focusId?: string) => void;
}

const objects = (value: JsonValue | undefined): JsonObject[] =>
    Array.isArray(value) ? value.filter(isJsonObject) : [];

const str = (value: JsonValue | undefined): string => (typeof value === "string" ? value : "");

/** The list with the element at `from` put at `to`. */
function moved<T>(list: readonly T[], from: number, to: number): T[] {
    const next = [...list];
    next.splice(to, 0, ...next.splice(from, 1));
    return next;
}

/** The gestures of a row: a sign each, a page holds dozens of them. */
const GESTURES = {
    up: { sign: "↑", key: "studio.param.moveUp" },
    down: { sign: "↓", key: "studio.param.moveDown" },
    remove: { sign: "✕", key: "studio.menu.remove" },
} as const;

/** A button of a row: drawn as a sign, named by its gesture and what it acts on. */
function rowButton(
    gesture: keyof typeof GESTURES,
    row: { readonly id: string; readonly name: string },
    onClick: () => void
): HTMLButtonElement {
    const { sign, key } = GESTURES[gesture];
    const b = actionButton(key, onClick, "gl-studio-btn gl-studio-btn--sign");
    b.id = `${row.id}-${gesture}`;
    b.textContent = sign;
    b.title = tLabel(key);
    b.setAttribute("aria-label", `${tLabel(key)} — ${row.name}`);
    return b;
}

/** Up, down and away, for the element `index` of a list of `count`. */
function rowActions(
    id: string,
    at: { readonly name: string; readonly index: number; readonly count: number },
    change: { move(to: number, focusId: string): void; remove(): void }
): HTMLElement {
    const { name, index, count } = at;
    const row = { id: `${id}-${index}`, name };
    const bar = createEl("span", "gl-studio-style-list__actions");
    const step = (way: "up" | "down", to: number): HTMLButtonElement => {
        const b = rowButton(way, row, () => change.move(to, `${id}-${to}-${way}`));
        b.disabled = to < 0 || to >= count;
        return b;
    };
    bar.append(
        step("up", index - 1),
        step("down", index + 1),
        rowButton("remove", row, change.remove)
    );
    return bar;
}

/** A name typed in a field: written when the field is left, taken away when it is emptied. */
function nameField(
    id: string,
    names: { readonly label: string; readonly value: string; readonly placeholder?: string },
    onName: (name: string) => void
): HTMLInputElement {
    const input = createEl("input", "gl-studio-input", {
        id,
        type: "text",
        autocomplete: "off",
        "aria-label": names.label,
        placeholder: names.placeholder ?? "",
    });
    input.value = names.value;
    input.addEventListener("change", () => onName(input.value.trim()));
    return input;
}

/** One entry of a list: a function and the name shown for it, or a line. */
function itemRow(ctx: ListContext, item: JsonObject, index: number): HTMLElement {
    const { id, items, commit } = ctx;
    const row = createEl("li", "gl-studio-style-list__item");
    const fn = str(item["function"]);
    const own = fn ? ctx.nameOf(fn) : tLabel("studio.menu.line");
    if (fn) {
        const label = `${tLabel("studio.menu.shownName")} — ${own}`;
        const value = str(item["label"]);
        const input = nameField(
            `${id}-${index}-name`,
            { label, value, placeholder: own },
            (name) => {
                const { label: _before, ...rest } = item;
                const next: JsonObject = name ? { ...rest, label: name } : rest;
                commit(items.map((other, i) => (i === index ? next : other)));
            }
        );
        row.append(input);
    } else row.append(text("em", undefined, own));
    row.append(
        rowActions(
            id,
            { name: own, index, count: items.length },
            {
                move: (to, focusId) => commit(moved(items, index, to), focusId),
                remove: () =>
                    commit(
                        items.filter((_, i) => i !== index),
                        `${id}-add`
                    ),
            }
        )
    );
    return row;
}

/** The entries of a list, then what can be added to it. */
function itemList(ctx: ListContext, hasLines: boolean): HTMLElement[] {
    const { id, items, free, commit } = ctx;
    const out: HTMLElement[] = [];
    if (items.length === 0) out.push(text("p", "gl-studio-help", tLabel("studio.param.empty")));
    const list = createEl("ul", "gl-studio-style-list");
    items.forEach((item, i) => list.append(itemRow(ctx, item, i)));
    out.push(list);
    const actions = createEl("div", "gl-studio-element__actions");
    if (free.length > 0) {
        const pick = select(
            `${id}-pick`,
            "studio.menu.function",
            free.map((fn) => [fn.id, ctx.nameOf(fn.id)] as const)
        );
        const add = actionButton("studio.form.add", () =>
            commit([...items, { function: pick.input.value }], `${id}-add`)
        );
        add.id = `${id}-add`;
        out.push(pick.row);
        actions.append(add);
    }
    if (hasLines) {
        const line = actionButton("studio.menu.addLine", () =>
            commit([...items, { separator: true }], `${id}-line`)
        );
        line.id = `${id}-line`;
        actions.append(line);
    }
    out.push(actions);
    return out;
}

/** A tab identifier no other tab has. */
function freeTabId(tabs: readonly JsonObject[]): string {
    const taken = new Set(tabs.map((tab) => tab["id"]));
    let n = tabs.length + 1;
    while (taken.has(`tab-${n}`)) n += 1;
    return `tab-${n}`;
}

/** The name the map gives a tab: the profile's, else the core's, else its identifier. */
function tabName(tab: JsonObject): string {
    const id = str(tab["id"]);
    return str(tab["label"]) || tLabel(`ui.menu.tab.${id}`, id);
}

/** What the ribbon holds: across the tabs and beside them, a function has one place. */
function ribbonFree(c: Composer): MenuFunction[] {
    const tabs = objects(c.menu["tabs"]).flatMap((tab) => objects(tab["items"]));
    const placed = new Set([...tabs, ...objects(c.menu["main"])].map((item) => item["function"]));
    return c.functions.filter(
        (fn) => fn.zone !== "bottom" && fn.zone !== "settings" && !placed.has(fn.id)
    );
}

/** What draws the areas of a menu: the menu, the names, and how to write the next one. */
interface Composer {
    readonly menu: JsonObject;
    readonly functions: readonly MenuFunction[];
    readonly nameOf: (id: string) => string;
    readonly write: MenuIntents["write"];
}

/** One tab of the interface: its name, its rank, its functions. */
function tabBox(c: Composer, tabs: readonly JsonObject[], index: number): HTMLElement {
    const tab = tabs[index] ?? {};
    const id = `gl-studio-menu-tab-${index}`;
    const name = tabName(tab);
    const writeTabs = (next: readonly JsonObject[], focusId?: string): void =>
        c.write({ ...c.menu, tabs: [...next] }, focusId);
    const change = (next: JsonObject, focusId?: string): void =>
        writeTabs(
            tabs.map((other, i) => (i === index ? { ...tab, ...next } : other)),
            focusId
        );
    const box = createEl("fieldset", "gl-studio-fieldset");
    const input = nameField(
        `${id}-label`,
        { label: tLabel("studio.menu.tabName"), value: str(tab["label"]), placeholder: name },
        (label) => {
            const { label: _before, ...rest } = tab;
            // Only a tab the core knows has a name without one: the others would show their
            // identifier.
            const isKnown = tLabel(`ui.menu.tab.${str(tab["id"])}`, "") !== "";
            if (!label && !isKnown) return change({});
            const next: JsonObject = label ? { ...rest, label } : rest;
            writeTabs(tabs.map((other, i) => (i === index ? next : other)));
        }
    );
    const head = createEl("div", "gl-studio-style-list__item");
    head.append(
        input,
        rowActions(
            "gl-studio-menu-tab",
            { name, index, count: tabs.length },
            {
                move: (to, focusId) => writeTabs(moved(tabs, index, to), focusId),
                remove: () =>
                    writeTabs(
                        tabs.filter((_, i) => i !== index),
                        "gl-studio-menu-add-tab"
                    ),
            }
        )
    );
    box.append(
        text("legend", undefined, name),
        head,
        ...itemList(
            {
                id,
                items: objects(tab["items"]),
                free: ribbonFree(c),
                nameOf: c.nameOf,
                commit: (items, focusId) => change({ items: [...items] }, focusId),
            },
            true
        )
    );
    return box;
}

/** What stands beside the tabs, the bottom pane or the settings. */
function areaBox(c: Composer, area: "main" | "bottom" | "settings"): HTMLElement {
    const items = objects(c.menu[area]);
    const placed = new Set(items.map((item) => item["function"]));
    const box = createEl("fieldset", "gl-studio-fieldset");
    box.append(
        text("legend", undefined, tLabel(`studio.menu.${area}`)),
        ...itemList(
            {
                id: `gl-studio-menu-${area}`,
                items,
                free:
                    area === "main"
                        ? ribbonFree(c)
                        : c.functions.filter((fn) => fn.zone === area && !placed.has(fn.id)),
                nameOf: c.nameOf,
                commit: (next, focusId) => c.write({ ...c.menu, [area]: [...next] }, focusId),
            },
            area === "settings"
        )
    );
    return box;
}

/** The tab open at start-up, chosen among the tabs. */
function startPick(c: Composer, tabs: readonly JsonObject[]): HTMLElement {
    const pick = select(
        "gl-studio-menu-start",
        "studio.menu.start",
        tabs.map((tab) => [str(tab["id"]), tabName(tab)] as const)
    );
    // The value is the draft's, not one typed and waiting: a redraw reads it again.
    pick.input.removeAttribute("data-keep");
    pick.input.value = str(c.menu["defaultTab"]) || str(tabs[0]?.["id"]);
    pick.input.addEventListener("change", () =>
        c.write({ ...c.menu, defaultTab: pick.input.value }, pick.input.id)
    );
    return pick.row;
}

/**
 * Fills the tab of the menu file.
 *
 * @param panel - The panel to append to.
 * @param view - The menu and the functions it can place.
 * @param intents - What the controls ask for.
 */
export function renderMenuTab(panel: HTMLElement, view: MenuTabView, intents: MenuIntents): void {
    const { menu, functions } = view;
    if (!functions) {
        panel.append(text("p", "gl-studio-help", tLabel("studio.panel.loading")));
        return;
    }
    const preview = actionButton(
        view.isPreviewed ? "studio.preview.hide" : "studio.preview.show",
        intents.preview
    );
    preview.id = "gl-studio-menu-preview";
    preview.setAttribute("aria-pressed", String(view.isPreviewed));
    const bar = createEl("div", "gl-studio-element__actions");
    bar.append(preview);
    if (!menu) {
        const compose = actionButton("studio.menu.compose", intents.compose);
        compose.id = "gl-studio-menu-compose";
        bar.prepend(compose);
        panel.append(text("p", "gl-studio-help", tLabel("studio.menu.none")), bar);
        return;
    }
    const byId = new Map(functions.map((fn) => [fn.id, fn]));
    const nameOf = (id: string): string => {
        const fn = byId.get(id);
        return fn ? tLabel(fn.labelKey, fn.name) : id;
    };
    const composer: Composer = { menu, functions, nameOf, write: intents.write };
    const tabs = objects(menu["tabs"]);
    const addTab = actionButton("studio.menu.addTab", () => {
        const tab = { id: freeTabId(tabs), label: tLabel("studio.menu.newTab"), items: [] };
        intents.write({ ...menu, tabs: [...tabs, tab] }, `gl-studio-menu-tab-${tabs.length}-label`);
    });
    addTab.id = "gl-studio-menu-add-tab";
    const reset = actionButton("studio.menu.default", intents.remove);
    reset.id = "gl-studio-menu-default";
    bar.append(reset);
    panel.append(
        text("p", "gl-studio-help", tLabel("studio.menu.help")),
        bar,
        ...(tabs.length > 0 ? [startPick(composer, tabs)] : []),
        ...tabs.map((_, i) => tabBox(composer, tabs, i)),
        addTab,
        areaBox(composer, "main"),
        areaBox(composer, "bottom"),
        areaBox(composer, "settings")
    );
}
