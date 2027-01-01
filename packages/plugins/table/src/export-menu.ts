/*!
 * @geoleaf-plugins/table
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Table — the Export menus of the toolbar.
 *
 * A menu button: the trigger says it opens a menu and whether it is open (`aria-haspopup`,
 * `aria-expanded`); opened, the focus goes to the first format, the arrows, Home and End move
 * between formats, Escape closes and gives the focus back to the trigger, Tab closes. Until
 * this module the menu's state was a class only, and a keyboard user who opened it found the
 * focus still on the trigger and no way to close it but a click elsewhere.
 */

import { resolveRovingIndex } from "@geoleaf/host-runtime";
import { events as _events } from "./utils/events.js";
import type { EventCleanup } from "./event-cleanups.js";

const _FORMAT_LABELS: Record<string, string> = {
    geojson: "GeoJSON", // i18n-neutral: a format's own name
    csv: "CSV", // i18n-neutral: a format's own name
    kml: "KML", // i18n-neutral: a format's own name
    gpx: "GPX", // i18n-neutral: a format's own name
    excel: "Excel (.xlsx)", // i18n-neutral: a format's own name
};

let _docListenerBound = false;
let _menuSeq = 0;

/** Closes every open Export menu; the trigger of the one closed gets the focus when asked. */
function closeAllExportDropdowns(returnFocus = false): void {
    document.querySelectorAll(".gl-table-export-group.gl-is-open").forEach((el) => {
        el.classList.remove("gl-is-open");
        const trigger = el.querySelector<HTMLElement>(".gl-table-panel__btn--export-trigger");
        trigger?.setAttribute("aria-expanded", "false");
        const dd = (el as HTMLElement).querySelector<HTMLElement>(".gl-table-export-dropdown");
        if (dd) {
            dd.style.top = "";
            dd.style.left = "";
        }
        if (returnFocus) trigger?.focus();
    });
}

/** The `document` click listener a click outside closes the menus with — bound once. */
function _onDocumentClick(): void {
    closeAllExportDropdowns();
}

/** Releases the one listener that sits on `document`, and its latch. */
export function unbindExportDocListener(): void {
    if (!_docListenerBound) return;
    document.removeEventListener("click", _onDocumentClick);
    _docListenerBound = false;
}

function _items(dropdown: HTMLElement): HTMLElement[] {
    return [...dropdown.querySelectorAll<HTMLElement>(".gl-table-export-dropdown__item")];
}

/** Room between the trigger and its menu, and around the menu, in CSS pixels. */
const GAP_PX = 4;

/** Opens the menu against its trigger: under it, or above when the window has no room below. */
function _open(group: HTMLElement, trigger: HTMLElement, dropdown: HTMLElement): void {
    dropdown.style.top = "0";
    dropdown.style.left = "0";
    group.classList.add("gl-is-open");
    trigger.setAttribute("aria-expanded", "true");
    // Where « 0, 0 » falls is READ, never assumed: a `fixed` element counts from the window, unless
    // an ancestor is transformed — which depends on the pane the table stands in.
    const origin = dropdown.getBoundingClientRect();
    const rect = trigger.getBoundingClientRect();
    const below = rect.bottom + GAP_PX;
    const doesFit = below + origin.height <= window.innerHeight - GAP_PX;
    const top = doesFit ? below : Math.max(GAP_PX, rect.top - GAP_PX - origin.height);
    const left = Math.max(GAP_PX, Math.min(rect.left, window.innerWidth - GAP_PX - origin.width));
    dropdown.style.top = `${top - origin.top}px`;
    dropdown.style.left = `${left - origin.left}px`;
}

/** Arrows, Home, End, Escape and Tab inside an open menu. */
function _onMenuKey(e: KeyboardEvent, dropdown: HTMLElement): void {
    if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeAllExportDropdowns(true);
        return;
    }
    if (e.key === "Tab") {
        closeAllExportDropdowns();
        return;
    }
    const items = _items(dropdown);
    const current = items.indexOf(document.activeElement as HTMLElement);
    const next = resolveRovingIndex(e.key, Math.max(0, current), items.length);
    if (next === null) return;
    e.preventDefault();
    items[next]?.focus();
}

function _buildItem(
    fmt: string,
    trigger: HTMLElement,
    onFormat: (fmt: string) => void,
    cleanups: EventCleanup[]
): HTMLElement {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "gl-table-export-dropdown__item";
    item.setAttribute("role", "menuitem");
    item.tabIndex = -1;
    item.textContent = _FORMAT_LABELS[fmt] ?? fmt.toUpperCase();
    const itemClick = (e: Event) => {
        e.stopPropagation();
        closeAllExportDropdowns(true);
        if (fmt === "excel") {
            trigger.classList.add("gl-is-loading");
            setTimeout(() => trigger.classList.remove("gl-is-loading"), 8000);
        }
        onFormat(fmt);
    };
    cleanups.push(_events.on(item, "click", itemClick, false, "TablePanel.exportItem"));
    return item;
}

/**
 * Creates an Export menu button and its menu of formats.
 *
 * @param label - Button label
 * @param dataAttr - data-table-btn value
 * @param formats - Allowed format keys to display
 * @param onFormat - Callback called with the chosen format string
 * @param describe - What the file will hold, read each time the menu opens: « 12 rows »
 * @param cleanups - The panel's teardown registry, which every listener joins
 * @returns The group holding the trigger and its menu.
 */
export function createExportDropdown(
    label: string,
    dataAttr: string,
    formats: string[],
    onFormat: (fmt: string) => void,
    describe: (() => string) | null,
    cleanups: EventCleanup[]
): HTMLElement {
    if (!_docListenerBound) {
        document.addEventListener("click", _onDocumentClick);
        _docListenerBound = true;
    }
    const menuId = `gl-table-export-menu-${++_menuSeq}`;

    const group = document.createElement("div");
    group.className = "gl-table-export-group";

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "gl-table-panel__btn gl-table-panel__btn--export-trigger";
    trigger.setAttribute("aria-haspopup", "menu");
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-controls", menuId);
    trigger.textContent = label;
    const caret = document.createElement("span");
    caret.setAttribute("aria-hidden", "true");
    caret.textContent = " ▾";
    trigger.appendChild(caret);
    trigger.dataset["tableBtn"] = dataAttr;

    const dropdown = document.createElement("div");
    dropdown.className = "gl-table-export-dropdown";
    dropdown.id = menuId;
    dropdown.setAttribute("role", "menu");
    dropdown.setAttribute("aria-label", label);
    // For the eye: a screen reader hears it in the name of the menu.
    const note = document.createElement("div");
    note.className = "gl-table-export-dropdown__note";
    note.setAttribute("aria-hidden", "true");
    if (describe) dropdown.appendChild(note);
    for (const fmt of formats) dropdown.appendChild(_buildItem(fmt, trigger, onFormat, cleanups));

    const triggerClick = (e: Event) => {
        e.stopPropagation();
        const wasOpen = group.classList.contains("gl-is-open");
        closeAllExportDropdowns();
        if (wasOpen) return;
        if (describe) {
            note.textContent = describe();
            dropdown.setAttribute("aria-label", `${label}, ${note.textContent}`);
        }
        _open(group, trigger, dropdown);
        _items(dropdown)[0]?.focus();
    };
    const menuKey = (e: Event) => _onMenuKey(e as KeyboardEvent, dropdown);

    cleanups.push(
        _events.on(trigger, "click", triggerClick, false, "TablePanel.exportTrigger"),
        _events.on(dropdown, "keydown", menuKey, false, "TablePanel.exportKeys")
    );

    group.appendChild(trigger);
    group.appendChild(dropdown);
    return group;
}
