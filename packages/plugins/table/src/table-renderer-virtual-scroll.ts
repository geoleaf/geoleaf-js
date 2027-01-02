/*!
 * @geoleaf-plugins/table
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Table - Virtual Scroll
 * Renders only visible rows + a buffer for large datasets (> VIRTUAL_THRESHOLD rows).
 */

import { $create } from "./utils/dom-helpers.js";
import { clearElementFast } from "@geoleaf/host-runtime";
import { events as _events } from "./utils/events.js";
import { _eventCleanups } from "./event-cleanups.js";
import type { TableColumnDef, TableLayerTableConfig } from "./types.js";
import type { TableRow } from "./view-model.js";
import { leadingColumns } from "./row-opener.js";

// The 3 virtual-scroll constants lived in `table-renderer-utils.ts`, whose
// catch-all name covered four subjects. They are here, at their only real
// place of use: `VIRTUAL_THRESHOLD` is read by `renderer.ts` to decide
// whether to enable this mode, the other two serve only this file.
/**
 * Least row height, in pixels — also the one the window and the spacers are computed with until the
 * rows are drawn: see {@link rowHeightOf}.
 */
const VIRTUAL_ROW_HEIGHT = 32;
/** Extra rows rendered on either side of the visible window. */
const VIRTUAL_BUFFER = 20;
/** Beyond this row count, rendering switches to virtual scrolling. */
export const VIRTUAL_THRESHOLD = 150;

type CreateRowFn = (
    row: TableRow,
    columns: TableColumnDef[],
    selectedIds: Set<string>
) => HTMLElement;

interface VirtualState {
    rows: TableRow[];
    columns: TableColumnDef[];
    selectedIds: Set<string>;
    layerConfig: TableLayerTableConfig | null;
    createRowFn: CreateRowFn;
}

/** @type {WeakMap<HTMLElement, VirtualState>} */
const _virtualState = new WeakMap<HTMLElement, VirtualState>();

/** The height of the rows of a body, as drawn. */
const _rowHeights = new WeakMap<HTMLElement, number>();

/**
 * The height of a row of `tbody`, in pixels: the mean of the rows drawn, {@link VIRTUAL_ROW_HEIGHT}
 * as long as none is.
 *
 * Padding, font and text make a row taller than the height it is given, and a spacer that counts
 * the rows it replaces at a lesser height shifts all that follows: on every rebuild the rows slid
 * up under the sticky header, the focused one included (WCAG 2.4.11).
 *
 * Read once per body. Read at each rebuild, it would change with the rows of the window, and the
 * spacer with it — by that change times the hundreds of rows above.
 */
function rowHeightOf(tbody: HTMLElement): number {
    const known = _rowHeights.get(tbody);
    if (known) return known;
    const drawn = [...tbody.querySelectorAll("tr[data-feature-id]")]
        .map((row) => row.getBoundingClientRect().height)
        .filter((height) => height > 0);
    if (drawn.length === 0) return VIRTUAL_ROW_HEIGHT;
    const mean = drawn.reduce((sum, height) => sum + height, 0) / drawn.length;
    _rowHeights.set(tbody, mean);
    return mean;
}

/**
 * Registers virtual scroll state for a container.
 * Must be called right after createTableBodyVirtual() and before setupVirtualScroll().
 */
export function initVirtualState(
    container: HTMLElement,
    rows: TableRow[],
    columns: TableColumnDef[],
    selectedIds: Set<string>,
    layerConfig: TableLayerTableConfig | null,
    createRowFn: CreateRowFn
): void {
    _virtualState.set(container, { rows, columns, selectedIds, layerConfig, createRowFn });
}

/**
 * Creates a fixed-height tbody for virtual scrolling.
 * Only the initially visible window is populated; subsequent rows are rendered on scroll.
 *
 * ⚠️ The height is that of the **visible** row set, not of the layer: a search narrows the
 * set, and a height left at the unfiltered count would leave the user scrolling through
 * emptiness. It was posed once, at first render, until this change.
 *
 * @param rows - Every visible row, feature and identity together
 * @param columns - Column config
 * @param selectedIds - Selected IDs
 * @param createRowFn - Row factory from the main renderer
 */
export function createTableBodyVirtual(
    rows: TableRow[],
    columns: TableColumnDef[],
    selectedIds: Set<string>,
    createRowFn: CreateRowFn
): HTMLElement {
    const tbody = $create("tbody");
    tbody.setAttribute("data-virtual", "true");
    updateVirtualRows(tbody, rows, columns, selectedIds, 0, createRowFn);
    return tbody;
}

/** The controls a row may hold the focus on, besides the row itself. */
const ROW_FOCUSABLES = "input, button, select, a[href], [tabindex]";

/** Where the focus stands among the rows: its row's id, and which of the row's controls. */
interface RowFocus {
    id: string;
    /** Index among the row's focusable controls; `-1` for the row itself. */
    control: number;
}

/**
 * Where the focus stands among the rows under `root`, or `null` when it is elsewhere — read
 * before a rebuild, for {@link restoreRowFocus} to give it back after.
 *
 * @param root - The body, or the whole table
 * @returns The focused row's id and control, or `null`
 */
export function rowFocusIn(root: HTMLElement): RowFocus | null {
    const active = document.activeElement as HTMLElement | null;
    if (!active || !root.contains(active)) return null;
    const tr = active.closest("tr[data-feature-id]");
    const id = tr?.getAttribute("data-feature-id");
    if (!tr || !id) return null;
    if (active === tr) return { id, control: -1 };
    return { id, control: [...tr.querySelectorAll(ROW_FOCUSABLES)].indexOf(active) };
}

/**
 * Focuses again the row (or the same control in it) that {@link rowFocusIn} read, if the rebuilt
 * rows still hold it. Without scrolling: the row is where the user left it.
 *
 * @param root - The body, or the whole table
 * @param at - What {@link rowFocusIn} returned
 */
export function restoreRowFocus(root: HTMLElement, at: RowFocus | null): void {
    if (!at) return;
    const tr = [...root.querySelectorAll<HTMLElement>("tr[data-feature-id]")].find(
        (row) => row.getAttribute("data-feature-id") === at.id
    );
    if (!tr) return;
    const control =
        at.control < 0 ? tr : (tr.querySelectorAll<HTMLElement>(ROW_FOCUSABLES)[at.control] ?? tr);
    // No scroll: the row is already where the user put it, and a scroll would rebuild again.
    control.focus({ preventScroll: true });
}

/**
 * Fills tbody with a top spacer, visible rows, and a bottom spacer based on scrollTop.
 *
 * A row that held the focus is focused again in the rebuilt window — the row itself, or the same
 * control in it. Tabbing down the rows scrolls the body, and the rebuild used to drop the focus
 * to `body` about every ten rows.
 * @param {HTMLElement} tbody - Virtual tbody element
 * @param rows - Every visible row, feature and identity together
 * @param columns - Column config
 * @param selectedIds - Selected IDs
 * @param scrollTop - Current scroll position of the wrapper
 * @param createRowFn - Row factory from the main renderer
 */
export function updateVirtualRows(
    tbody: HTMLElement,
    rows: TableRow[],
    columns: TableColumnDef[],
    selectedIds: Set<string>,
    scrollTop: number,
    createRowFn: CreateRowFn
): void {
    const wrapper = tbody.closest(".gl-table-panel__wrapper");
    const clientHeight = wrapper ? wrapper.clientHeight : 400;
    const total = rows.length;
    const rowHeight = rowHeightOf(tbody);
    tbody.style.height = total * rowHeight + "px";
    const startIndex = Math.max(0, Math.floor(scrollTop / rowHeight) - VIRTUAL_BUFFER);
    const endIndex = Math.min(
        total,
        Math.ceil((scrollTop + clientHeight) / rowHeight) + VIRTUAL_BUFFER
    );
    const windowRows = rows.slice(startIndex, endIndex);
    const colCount = (columns?.length || 1) + leadingColumns();

    const focused = rowFocusIn(tbody);
    clearElementFast(tbody);

    const fragment = document.createDocumentFragment();

    if (startIndex > 0) {
        const spacerTop = $create("tr", { className: "gl-table-panel__spacer" });
        spacerTop.setAttribute("aria-hidden", "true");
        const tdTop = $create("td", { colSpan: colCount });
        tdTop.style.height = startIndex * rowHeight + "px";
        spacerTop.appendChild(tdTop);
        fragment.appendChild(spacerTop);
    }

    windowRows.forEach((row: TableRow, i: number) => {
        const tr = createRowFn(row, columns, selectedIds);
        tr.style.height = VIRTUAL_ROW_HEIGHT + "px";
        // Rank among ALL the rows, the header being rank 1 — the table carries the count.
        tr.setAttribute("aria-rowindex", String(startIndex + i + 2));
        fragment.appendChild(tr);
    });

    if (endIndex < total) {
        const spacerBottom = $create("tr", { className: "gl-table-panel__spacer" });
        spacerBottom.setAttribute("aria-hidden", "true");
        const tdBottom = $create("td", { colSpan: colCount });
        tdBottom.style.height = (total - endIndex) * rowHeight + "px";
        spacerBottom.appendChild(tdBottom);
        fragment.appendChild(spacerBottom);
    }

    tbody.appendChild(fragment);
    restoreRowFocus(tbody, focused);
}

/**
 * Attaches a passive scroll listner to the table wrapper.
 * On each scroll, re-renders the visible window of rows.
 * @param {HTMLElement} container - Tabthe module container
 */
export function setupVirtualScroll(container: HTMLElement): void {
    const wrapper = container.querySelector(".gl-table-panel__wrapper");
    const table = container.querySelector(".gl-table-panel__table");
    if (!wrapper || !table) return;

    const tbody = table.querySelector<HTMLElement>("tbody[data-virtual=true]");
    if (!tbody) return;

    const onScroll = () => {
        const state = _virtualState.get(container);
        if (!state) return;
        updateVirtualRows(
            tbody,
            state.rows,
            state.columns,
            state.selectedIds,
            wrapper.scrollTop,
            state.createRowFn
        );
    };

    _eventCleanups.push(
        _events.on(wrapper, "scroll", onScroll, { passive: true }, "TableRenderer.virtualScroll")
    );
}
