/*!
 * @geoleaf-plugins/table
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Table - Renderer Module (orchestrator)
 * Renders columns, rows and pagination with virtual scrolling.
 *
 * Sub-modules:
 *  - feature-id.ts / format-value.ts / event-cleanups.ts — identité, formatage, teardowns
 *  - table-renderer-virtual-scroll.ts — virtual scrolling for large datasets
 *  - selection-actions.ts  — row selection logic (single, multi, range, toggle-all)
 *  - row-activation.ts     — double-click / Enter on a row, delegated on the tbody
 */

import { Log, clearElementFast, tLabel } from "@geoleaf/host-runtime";
import { $create } from "./utils/dom-helpers.js";
import { _g, layerTableConfig, tableState } from "./table-state.js";
import { events as _events } from "./utils/events.js";
import { TableContract } from "./table-seam.js";
import * as viewModel from "./view-model.js";
import type { TableRow } from "./view-model.js";
import { formatValue } from "./format-value.js";
import { _eventCleanups } from "./event-cleanups.js";
import {
    VIRTUAL_THRESHOLD,
    createTableBodyVirtual,
    rowFocusIn,
    restoreRowFocus,
    updateVirtualRows,
    initVirtualState,
    setupVirtualScroll,
} from "./table-renderer-virtual-scroll.js";
import {
    handleRowSelection,
    toggleAllRows,
    updateToolbarButtonsState,
} from "./selection-actions.js";
import { attachRowActivation, rememberSelectionBeforeClick } from "./row-activation.js";
import {
    appendOpenerCell,
    appendOpenerHeader,
    leadingColumns,
    ROW_OPENER_CLASS,
    settleRowOpener,
} from "./row-opener.js";
import type { EventCleanup } from "./event-cleanups.js";
import type {
    SortState,
    TableColumnDef,
    TableLayerTableConfig,
    TableRenderOptions,
} from "./types.js";

/** Public surface of the table renderer object. */
interface TableRendererApi {
    _eventCleanups: EventCleanup[];
    _flushEventCleanups(): void;
    destroy(): void;
    render(container: HTMLElement | null, options: TableRenderOptions): void;
    updateSelection(container: HTMLElement | null, selectedIds: Set<string>): void;
    rerender(): void;
    [key: string]: unknown;
}

const _TableRenderer = {} as TableRendererApi;
// Exposes the shared cleanup array on the object for backward compatibility
_TableRenderer._eventCleanups = _eventCleanups;

/**
 * Flush all tracked event cleanups (called before re-render and on destroy).
 */
_TableRenderer._flushEventCleanups = function () {
    const cleanups = _eventCleanups;
    for (let i = 0; i < cleanups.length; i++) {
        const item = cleanups[i];
        if (typeof item === "function") {
            try {
                item();
            } catch (_e) {
                /* ignore */
            }
        } else if (typeof item === "number") {
            try {
                _events.off(item);
            } catch (_e) {
                /* ignore */
            }
        }
    }
    cleanups.length = 0;
};

/**
 * Destroy the table renderer and clean up all event listners.
 */
_TableRenderer.destroy = function () {
    this._flushEventCleanups();
};

/**
 * The table's name: the layer it lists. Visually hidden — the layer selector above the table
 * already shows it —, but a screen reader entering the table hears what it holds.
 */
function _buildCaption(layerId: string): HTMLElement {
    const layer = _g.GeoLeaf.GeoJSON?.getLayerById?.(layerId) as
        { label?: string; config?: { title?: string } } | null | undefined;
    const caption = $create("caption", { className: "gl-table-panel__caption" });
    caption.textContent = layer?.label || layer?.config?.title || layerId;
    return caption;
}

function _renderTableBody(
    container: HTMLElement,
    rows: TableRow[],
    columns: TableColumnDef[],
    selectedIds: Set<string>,
    layerConfig: TableLayerTableConfig | null,
    table: HTMLElement
): void {
    if (rows.length > VIRTUAL_THRESHOLD) {
        // Only a window of the rows is in the document: the count and each row's rank are
        // said explicitly, header row included (rank 1).
        table.setAttribute("aria-rowcount", String(rows.length + 1));
        table.querySelector("thead tr")?.setAttribute("aria-rowindex", "1");
        const tbody = createTableBodyVirtual(rows, columns, selectedIds, createTableRow);
        _attachRowSelectionEvents(tbody);
        attachRowActivation(tbody);
        table.appendChild(tbody);
        initVirtualState(container, rows, columns, selectedIds, layerConfig, createTableRow);
        setupVirtualScroll(container);
        // The new body starts at the first row, the wrapper may not: the window is drawn where
        // the wrapper stands, so the rows on screen — and a focused one — are in the document.
        const scrollTop = tbody.closest(".gl-table-panel__wrapper")?.scrollTop ?? 0;
        if (scrollTop > 0) {
            updateVirtualRows(tbody, rows, columns, selectedIds, scrollTop, createTableRow);
        }
    } else {
        table.removeAttribute("aria-rowcount");
        const tbody = createTableBody(rows, columns, selectedIds);
        _attachRowSelectionEvents(tbody);
        attachRowActivation(tbody);
        table.appendChild(tbody);
        if (rows.length === 0) table.appendChild(_emptyNote(columns.length + leadingColumns()));
    }
}

/** What an empty table says: its body alone read as a table that had not loaded. */
function _emptyNote(span: number): HTMLElement {
    const foot = $create("tfoot");
    const cell = $create("td", { className: "gl-table-panel__td" }) as HTMLTableCellElement;
    cell.colSpan = span;
    cell.textContent = tLabel("ui.table.empty");
    foot.appendChild($create("tr")).appendChild(cell);
    return foot;
}

/**
 * Renders the table with the provided data.
 * @param {HTMLElement} container - Table container
 * @param {Object} options - Render options
 * @param {string} options.layerId - Layer ID
 * @param {Array} options.features - Features to display
 * @param {Set} options.selectedIds - IDs of the selected entities
 * @param {Object} options.sortState - Sort state
 */
_TableRenderer.render = function (container: HTMLElement | null, options: TableRenderOptions) {
    if (!container) {
        Log.error("[TableRenderer] Invalid container");
        return;
    }

    // Flush previous event cleanups before re-render
    _TableRenderer._flushEventCleanups();

    const { layerId, features, selectedIds, sortState } = options;
    Log.debug(
        "[TableRenderer] render() - layerId:",
        layerId,
        "features:",
        features ? features.length : 0
    );

    const table = container.querySelector<HTMLElement>(".gl-table-panel__table");
    if (!table) {
        Log.error("[TableRenderer] Table element not found");
        return;
    }

    // If no layerId, empty the table
    if (!layerId) {
        // SAFE: Empty string to clear the content
        clearElementFast(table);
        return;
    }

    // Retrieve the layer config
    const layerConfig = layerTableConfig(layerId);

    if (!layerConfig?.columns) {
        Log.warn("[TableRenderer] No column configuration for", layerId);
        // SAFE: Empty string to clear the content
        clearElementFast(table);
        return;
    }

    // Empty the table before rebuilding. A refresh (a filter applied, the layer polled again) lands
    // while a keyboard user may be on a row: the focus is read now and given back below.
    const focused = rowFocusIn(table);
    clearElementFast(table);
    table.appendChild(_buildCaption(layerId));

    settleRowOpener();
    // Create the thead
    const thead = createTableHead(layerConfig.columns, sortState);
    table.appendChild(thead);

    // The view model is the authority on identity and on what the search leaves visible.
    // `syncTo` re-describes only when handed features it did not emit, so a direct
    // `render()` call is covered while the sort applied by `refresh()` is not undone.
    viewModel.syncTo(features, layerConfig.columns, layerConfig.searchFields ?? null);
    const rows = viewModel.visibleRows();

    _renderTableBody(container, rows, layerConfig.columns, selectedIds, layerConfig, table);
    // The header is new: its box says what the rows under it hold.
    _syncCheckboxAll(container, selectedIds);
    restoreRowFocus(table, focused);

    Log.debug("[TableRenderer] Table rendered:", rows.length, "lines");
};

function _buildCheckboxTh(): HTMLElement {
    const thCheckbox = $create("th", {
        className: "gl-table-panel__th gl-table-panel__th--checkbox",
    });
    const checkboxAll = $create("input", {
        type: "checkbox",
        className: "gl-table-panel__checkbox-all",
    }) as HTMLInputElement;
    checkboxAll.setAttribute("aria-label", tLabel("aria.table.selectAll"));
    // `title` too: a field named by `aria-label` alone has a label no sighted user reads (RGAA
    // 11.1.3); the tooltip is the technique the test accepts.
    checkboxAll.title = tLabel("aria.table.selectAll");
    const checkboxAllHandler = (e: Event) => {
        toggleAllRows((e.target as HTMLInputElement).checked);
    };
    _eventCleanups.push(
        _events.on(checkboxAll, "change", checkboxAllHandler, false, "TableRenderer.checkboxAll")
    );
    thCheckbox.appendChild(checkboxAll);
    return thCheckbox;
}

/** The `aria-sort` value of a column, or null for a column the table is not sorted by. */
function _ariaSort(field: string, sortState: SortState): "ascending" | "descending" | null {
    if (sortState.field !== field) return null;
    if (sortState.direction === "asc") return "ascending";
    if (sortState.direction === "desc") return "descending";
    return null;
}

/**
 * Sorts by a column and gives the focus back to its header button.
 *
 * The header is rebuilt by the sort: without this, the button the user pressed leaves the
 * document and the focus falls to `<body>`.
 */
function _sortAndKeepFocus(table: Element | null, field: string, hadFocus: boolean): void {
    TableContract.sortByField(field);
    if (!hadFocus || !table) return;
    const again = [...table.querySelectorAll<HTMLElement>(".gl-table-panel__sort-btn")].find(
        (b) => b.dataset["field"] === field
    );
    again?.focus();
}

function _buildSortableTh(col: TableColumnDef, sortState: SortState): HTMLElement {
    const th = $create("th", { className: "gl-table-panel__th" });
    th.setAttribute("scope", "col");
    const text = col.label || col.field;
    if (col.width) {
        th.style.width = col.width;
    }
    // Aligned like its cells: a left-aligned header stood far from right-aligned numbers.
    if (col.type === "number") th.classList.add("gl-table-panel__th--number");
    if (col.sortable === false) {
        th.textContent = text;
        return th;
    }
    th.classList.add("gl-table-panel__th--sortable");
    th.setAttribute("data-field", col.field);
    const sort = _ariaSort(col.field, sortState);
    if (sort) {
        th.setAttribute("aria-sort", sort);
        th.classList.add(sort === "ascending" ? "is-sorted-asc" : "is-sorted-desc");
    }
    // A real button: reachable with Tab, pressed with Enter or Space. The header cell keeps
    // the pointer listener, so a click anywhere in the cell still sorts.
    const button = $create("button", { className: "gl-table-panel__sort-btn" });
    button.setAttribute("type", "button");
    button.dataset["field"] = col.field;
    button.textContent = text;
    const sortIcon = $create("span", { className: "gl-table-panel__sort-icon" });
    sortIcon.setAttribute("aria-hidden", "true");
    sortIcon.textContent =
        sort === "ascending" ? " \u25b2" : sort === "descending" ? " \u25bc" : " \u2195";
    button.appendChild(sortIcon);
    th.appendChild(button);
    const sortHandler = () => {
        _sortAndKeepFocus(
            th.closest(".gl-table-panel__table"),
            col.field,
            document.activeElement === button
        );
    };
    _eventCleanups.push(_events.on(th, "click", sortHandler, false, "TableRenderer.sort"));
    return th;
}

/**
 * Creates the table header (thead).
 * @param {Array} columns - Columns configuration
 * @param {Object} sortState - Current sort state
 * @returns {HTMLElement}
 * @private
 */
function createTableHead(columns: TableColumnDef[], sortState: SortState): HTMLElement {
    const thead = $create("thead");
    const tr = $create("tr");
    tr.appendChild(_buildCheckboxTh());
    appendOpenerHeader(tr);
    columns.forEach((col: TableColumnDef) => {
        tr.appendChild(_buildSortableTh(col, sortState));
    });
    thead.appendChild(tr);
    return thead;
}

/**
 * Creates the table body (tbody).
 * @param {Array} rows - Visible rows to display, feature and identity together
 * @param {Array} columns - Columns configuration
 * @param {Set} selectedIds - Selected IDs
 * @returns {HTMLElement}
 * @private
 */
function createTableBody(
    rows: TableRow[],
    columns: TableColumnDef[],
    selectedIds: Set<string>
): HTMLElement {
    const tbody = $create("tbody");

    // Use DocumentFragment for batch DOM operations
    const fragment = document.createDocumentFragment();

    rows.forEach((row: TableRow) => {
        const tr = createTableRow(row, columns, selectedIds);
        fragment.appendChild(tr);
    });

    tbody.appendChild(fragment);

    return tbody;
}

function _buildRowCheckboxTd(rowName: string): HTMLElement {
    const tdCheckbox = $create("td", {
        className: "gl-table-panel__td gl-table-panel__td--checkbox",
    });
    const checkbox = $create("input", {
        type: "checkbox",
        className: "gl-table-panel__checkbox",
    }) as HTMLInputElement;
    // Named after the row: twenty boxes all called "select" tell nothing apart.
    checkbox.setAttribute("aria-label", tLabel("aria.table.selectRow").replace("{row}", rowName));
    // `title` too: a field named by `aria-label` alone has a label no sighted user reads (RGAA
    // 11.1.3); the tooltip is the technique the test accepts.
    checkbox.title = checkbox.getAttribute("aria-label") ?? "";
    tdCheckbox.appendChild(checkbox);
    return tdCheckbox;
}

/** The data row an event started in, with the id it carries — or null outside any row. */
function _rowOfEvent(e: Event): { tr: HTMLElement; featureId: string } | null {
    const target = e.target as Element | null;
    const tr = target?.closest?.<HTMLElement>("tr[data-feature-id]") ?? null;
    const featureId = tr?.getAttribute("data-feature-id");
    return tr && featureId ? { tr, featureId } : null;
}

/**
 * Wires row selection on a table body: the row click and the row checkbox.
 *
 * 🛑 **Two listeners on the tbody, none on the rows — and that is not a style choice.** The
 * virtual window re-creates its rows on every scroll event. With a click listener per row
 * and a `change` listener per checkbox, each re-created row pushed two teardowns into the
 * cleanup registry, which is only flushed at the next render: every row ever scrolled past
 * stayed alive, detached, held by its own teardown. Measured in Chromium on a 30 000-row
 * layer, after 2 000 scroll events: 98 122 live rows for 52 in the document, 196 233
 * listeners attached and none removed. Delegated, the count per render is fixed, and a row
 * that leaves the window is garbage.
 */
function _attachRowSelectionEvents(tbody: HTMLElement): void {
    const onClick = (e: Event) => {
        const row = _rowOfEvent(e);
        if (!row) return;
        const mouse = e as MouseEvent;
        // A click on the checkbox is the checkbox's: its `change` handles it.
        if ((mouse.target as HTMLElement).getAttribute?.("type") === "checkbox") return;
        // The button opens the row, and leaves the selection alone.
        if (e.target instanceof Element && e.target.closest(`.${ROW_OPENER_CLASS}`)) return;
        // The second click of a double-click: the gesture activates the row, it does not
        // toggle it twice (see row-activation.ts).
        if (mouse.detail > 1) return;
        rememberSelectionBeforeClick(row.featureId);
        const currentState = row.tr.classList.contains("gl-is-selected");
        handleRowSelection(
            row.featureId,
            !currentState,
            mouse.shiftKey,
            mouse.ctrlKey || mouse.metaKey
        );
    };

    const onChange = (e: Event) => {
        const box = e.target as HTMLInputElement | null;
        if (!box?.classList?.contains("gl-table-panel__checkbox")) return;
        const row = _rowOfEvent(e);
        if (!row) return;
        handleRowSelection(row.featureId, box.checked, false, true, true);
    };

    _eventCleanups.push(
        _events.on(tbody, "click", onClick, false, "TableRenderer.rowClick"),
        _events.on(tbody, "change", onChange, false, "TableRenderer.checkbox")
    );
}

/**
 * Creates a table row from a view-model row — feature and identity together.
 *
 * ⚠️ The identity is RECEIVED, never minted here. A counter living in the renderer drifted
 * the moment a second code path re-created rows without resetting it.
 *
 * @param {Object} row - The visible row: its feature and the id the DOM will carry
 * @param {Array} columns - Columns configuration
 * @param {Set} selectedIds - Selected IDs
 * @returns {HTMLElement}
 * @private
 */
function createTableRow(
    row: TableRow,
    columns: TableColumnDef[],
    selectedIds: Set<string>
): HTMLElement {
    const { feature, id: featureId } = row;
    const tr = $create("tr");
    tr.setAttribute("data-feature-id", featureId);
    // Reachable with Tab, so that Enter can activate the row (see row-activation.ts).
    tr.setAttribute("tabindex", "0");
    if (selectedIds.has(String(featureId))) {
        tr.classList.add("gl-is-selected");
    }
    const cells = columns.map((col: TableColumnDef) =>
        formatValue(viewModel.readField(feature, col.field), col.type)
    );
    const name = cells.find((c) => c.trim() !== "") || featureId;
    // Reached with Tab, a row without a name is read « row », and nothing else.
    tr.setAttribute("aria-label", name);
    const tdCheckbox = _buildRowCheckboxTd(name);
    const checkbox = tdCheckbox.querySelector<HTMLInputElement>(".gl-table-panel__checkbox");
    if (checkbox) checkbox.checked = selectedIds.has(String(featureId));
    tr.appendChild(tdCheckbox);
    appendOpenerCell(tr, name);
    columns.forEach((col: TableColumnDef, i: number) => {
        const td = $create("td", { className: "gl-table-panel__td" });
        td.textContent = cells[i] ?? "";
        if (col.type === "number") {
            td.classList.add("gl-table-panel__td--number");
        }
        tr.appendChild(td);
    });
    return tr;
}

/**
 * Sets the "select all" box from the rows on screen.
 *
 * 🛑 Against the MODEL, never against the rendered rows. Counting the DOM compared a window to a
 * whole selection: with everything selected on a virtual table the box read neither checked nor
 * indeterminate, which is the one state that is false. And against the VISIBLE rows on both
 * sides: a selected entity hidden by a filter counted as one more row, and the box read
 * "everything" over rows of which none was selected.
 */
function _syncCheckboxAll(container: HTMLElement | null, selectedIds: ReadonlySet<string>): void {
    const checkboxAll = container?.querySelector<HTMLInputElement>(".gl-table-panel__checkbox-all");
    if (!checkboxAll) return;
    const totalRows = viewModel.visibleCount();
    const selectedCount = viewModel.visibleSelectedCount(selectedIds);
    checkboxAll.checked = totalRows > 0 && selectedCount >= totalRows;
    checkboxAll.indeterminate = selectedCount > 0 && selectedCount < totalRows;
}

/**
 * Updates the visual selection in the table without re-rendering all rows.
 * @param {HTMLElement} container - Table container
 * @param {Set} selectedIds - Selected IDs
 */
_TableRenderer.updateSelection = function (
    container: HTMLElement | null,
    selectedIds: Set<string>
) {
    // Behaviour preserved: a null container throws at the first access, as before.
    const tbody = container!.querySelector(".gl-table-panel__table tbody");
    if (!tbody) return;

    const rows = tbody.querySelectorAll("tr");

    rows.forEach((row: Element) => {
        const id = row.getAttribute("data-feature-id");
        const isSelected = selectedIds.has(String(id));

        row.classList.toggle("gl-is-selected", isSelected);

        const checkbox = row.querySelector<HTMLInputElement>(".gl-table-panel__checkbox");
        if (checkbox) {
            checkbox.checked = isSelected;
        }
    });

    _syncCheckboxAll(container, selectedIds);

    updateToolbarButtonsState();
};

/**
 * Re-renders from the CURRENT model — what a search needs, and nothing more.
 *
 * It hands `render()` the very array the view model emitted, so `syncTo` recognises it and
 * leaves the search and the sort in place. Re-reading the layer instead would cost a full
 * identity pass on every keystroke, for a change that only moved which rows are visible.
 */
_TableRenderer.rerender = function (): void {
    _TableRenderer.render(tableState._container, {
        layerId: tableState._currentLayerId,
        features: tableState._cachedData,
        selectedIds: tableState._selectedIds,
        sortState: tableState._sortState,
        config: tableState._config,
    });
};

const TableRenderer = _TableRenderer;
export { TableRenderer };
