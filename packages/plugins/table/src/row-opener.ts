/*!
 * @geoleaf-plugins/table
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Table — the button that opens a row's entity
 *
 * A row opens on a double-click, or on Enter while it holds the focus. A screen reader reading
 * the table cell by cell has neither: its Enter is one plain click, which selects the row. The
 * button is what that click can press; it also shows a mouse and a finger what a row can do.
 *
 * It is not a stop of Tab: the row before it is one, and Enter opens the same card there.
 * Without the `map-access` capability nothing could open, and the column is not drawn.
 *
 * The press itself is heard by `row-activation.ts`, on the table body.
 */

import { createSVGIcon, getMapAccess, tLabel } from "@geoleaf/host-runtime";
import { $create } from "./utils/dom-helpers.js";

/** The class of the button, by which the table body recognises a press on it. */
export const ROW_OPENER_CLASS = "gl-table-panel__open";

let _isDrawn = false;

/**
 * Settles whether the table about to be drawn has the column. Once per render, and not per row:
 * the rows a scroll creates later must have the cells of the header above them.
 */
export function settleRowOpener(): void {
    _isDrawn = getMapAccess() !== null;
}

/**
 * The number of columns drawn before those of the layer: the boxes, and the buttons if any.
 *
 * @returns 1 or 2.
 */
export function leadingColumns(): number {
    return _isDrawn ? 2 : 1;
}

/**
 * Adds the column's header to the header row, if the table has the column.
 *
 * @param tr - The header row, its box already in place.
 */
export function appendOpenerHeader(tr: HTMLElement): void {
    if (!_isDrawn) return;
    const th = $create("th", { className: "gl-table-panel__th gl-table-panel__th--open" });
    th.setAttribute("scope", "col");
    const name = $create("span", { className: "gl-table-panel__caption" });
    name.textContent = tLabel("ui.table.card");
    th.appendChild(name);
    tr.appendChild(th);
}

/**
 * Adds the button to a row, if the table has the column.
 *
 * @param tr - The row, its box already in place.
 * @param rowName - What the row is called: twenty buttons of one name tell nothing apart.
 */
export function appendOpenerCell(tr: HTMLElement, rowName: string): void {
    if (!_isDrawn) return;
    const td = $create("td", { className: "gl-table-panel__td gl-table-panel__td--open" });
    const button = $create("button", { className: ROW_OPENER_CLASS });
    const label = tLabel("aria.table.openRow").replace("{row}", () => rowName);
    button.setAttribute("type", "button");
    button.setAttribute("tabindex", "-1");
    button.setAttribute("aria-label", label);
    button.title = label;
    button.appendChild(createSVGIcon(16, 16, "M9 6l6 6-6 6"));
    td.appendChild(button);
    tr.appendChild(td);
}
