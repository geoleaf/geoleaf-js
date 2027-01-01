/*!
 * @geoleaf-plugins/table
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Table - Panel Module
 * Builds the panel of the table, which the interface lays at the bottom.
 */

import { getActiveLang, Log, parkElements, tLabel as getLabel } from "@geoleaf/host-runtime";
import { _g } from "./table-state.js";
import { events as _events } from "./utils/events.js";
import { TableContract } from "./table-seam.js";
import { createExportDropdown, unbindExportDocListener } from "./export-menu.js";
import { DEFAULTS } from "./config.js";
import { TableRenderer } from "./renderer.js";
import * as viewModel from "./view-model.js";
import type { TableConfig, TableLayerData, TableLayersApi, TableMap } from "./types.js";
import type { EventCleanup } from "./event-cleanups.js";

/** Search debounce, in milliseconds — long enough to skip intermediate keystrokes. */
const SEARCH_DEBOUNCE_MS = 300;

/** Public surface of the table panel object (`GeoLeaf` table panel singleton). */
interface TablePanelApi {
    _eventCleanups: EventCleanup[];
    create(map: TableMap, config: TableConfig): HTMLElement;
    updateToolbarButtons(selectedCount: number): void;
    refreshLayerSelector(): void;
    destroy(): void;
    [key: string]: unknown;
}

const _TablePanel = {} as TablePanelApi;
_TablePanel._eventCleanups = [];

/**
 * Creates the main table container, or returns the existing one.
 *
 * Idempotent: a second call finds `.gl-table-panel` already in the document and returns it
 * rather than mounting a duplicate.
 *
 * @param _map - Unused. The panel is a DOM overlay and never talks to the map directly; the
 *   parameter stays because the plugin's mount contract passes it to every panel factory.
 * @param config - Table configuration.
 * @returns The table container element.
 */
_TablePanel.create = function (_map: TableMap, config: TableConfig) {
    // Return the existing container if already present
    let container = document.querySelector<HTMLElement>(".gl-table-panel");
    if (container) {
        return container;
    }

    // Create the main container
    container = document.createElement("div");
    container.className = "gl-table-panel";
    container.appendChild(createToolbar(config));

    // Create the scrollable table wrapper
    const tableWrapper = document.createElement("div");
    tableWrapper.className = "gl-table-panel__wrapper";
    container.appendChild(tableWrapper);

    // Create the empty table (filled later by the renderer)
    const table = document.createElement("table");
    table.className = "gl-table-panel__table";
    tableWrapper.appendChild(table);

    // Out of sight until the interface takes it.
    parkElements(container);

    Log.info("[TablePanel] Panel created successfully");
    return container;
};

/** What « Export » is about to write: the ticked rows, else the displayed ones. */
function describeRows(): string {
    const { count, isSelection } = TableContract.rowsToExport();
    const key = `ui.table.${isSelection ? "exportTicked" : "exportShown"}${count === 1 ? "_one" : ""}`;
    return getLabel(key).replace("{n}", count.toLocaleString(getActiveLang()));
}

/**
 * Creates the table toolbar — layer selector plus the row of table actions.
 *
 * @param config - Table configuration; supplies the selectable layers.
 * @returns The toolbar element, not yet mounted.
 * @private
 */
function createToolbar(config: TableConfig) {
    const toolbar = document.createElement("div");
    toolbar.className = "gl-table-panel__toolbar";

    // Layer selector
    const layerSelect = createLayerSelector();
    toolbar.appendChild(layerSelect);

    // Search field
    const searchInput = createSearchInput();
    toolbar.appendChild(searchInput);

    // Zoom-to-selection button
    const zoomButton = createButton(getLabel("ui.table.zoomToSelection"), "zoom", () => {
        TableContract.zoomToSelection();
    });
    zoomButton.disabled = true;
    zoomButton.setAttribute("data-table-btn", "zoom");
    toolbar.appendChild(zoomButton);

    // Highlight button
    const highlightButton = createButton(getLabel("ui.table.highlight"), "highlight", () => {
        const isActive = highlightButton.classList.toggle("gl-is-active");
        // A toggle says its state to assistive technology, not only through a class.
        highlightButton.setAttribute("aria-pressed", String(isActive));
        TableContract.highlightSelection(isActive);
    });
    highlightButton.setAttribute("aria-pressed", "false");
    highlightButton.disabled = true;
    highlightButton.setAttribute("data-table-btn", "highlight");
    toolbar.appendChild(highlightButton);

    // Export buttons (when enabled)
    if (config.enableExportButton) {
        const formats: string[] = config.exportFormats ?? DEFAULTS.exportFormats;
        toolbar.appendChild(
            createExportDropdown(
                getLabel("ui.table.exportSelection"),
                "export",
                formats,
                (fmt) => TableContract.exportRows(fmt),
                describeRows,
                _TablePanel._eventCleanups
            )
        );
        toolbar.appendChild(
            createExportDropdown(
                getLabel("ui.table.exportLayer"),
                "export-layer",
                formats,
                (fmt) => TableContract.exportLayerAll(fmt),
                null,
                _TablePanel._eventCleanups
            )
        );
    }

    return toolbar;
}

/**
 * Creates the layer selector.
 * @returns {HTMLElement}
 * @private
 */
function createLayerSelector() {
    const wrapper = document.createElement("div");
    wrapper.className = "gl-table-panel__layer-selector";

    const select = document.createElement("select");
    select.id = "geoleaf-table-layer-selector";
    select.name = "geoleaf-table-layer-selector";
    select.className = "gl-table-panel__select";
    select.setAttribute("data-table-layer-select", "");
    // The toolbar shows no visible text next to the control, so `aria-label` is the
    // only naming route available — `id`/`name` are NOT accessible names, which is why
    // axe reported `select-name` (critical) here with all six alternatives unsatisfied.
    // The placeholder option is not a name either: it is the current value, and it is
    // replaced as soon as a layer is picked.
    select.setAttribute("aria-label", getLabel("aria.table.layerSelect"));
    // And as a `title`: a field named by `aria-label` alone has a label no one sees (RGAA
    // 11.1.3); the tooltip shows it to the pointer, which is the technique the test accepts.
    select.title = getLabel("aria.table.layerSelect");

    // Option by default
    const defaultOption = document.createElement("option");
    defaultOption.value = "";
    defaultOption.textContent = getLabel("ui.table.layer_placeholder");
    select.appendChild(defaultOption);

    // Deferred population: the GeoJSON layers are not yet available when the panel
    // is created. refreshLayerSelector() is called via the geoleaf:geojson:layers-loaded
    // event once async loading has completed.

    // Change event - with cleanup tracking
    const changeHandler = (e: Event) => {
        const layerId = (e.target as HTMLSelectElement)?.value ?? "";
        TableContract.setLayer(layerId);
    };

    _TablePanel._eventCleanups.push(
        _events.on(select, "change", changeHandler, false, "TablePanel.layerSelect")
    );

    wrapper.appendChild(select);
    return wrapper;
}

/**
 * Whether a layer is painted, hence eligible for the selector.
 *
 * The three branches are kept as they were when this read the core's internal
 * visibility manager: the seam first, the layer's own metadata second, and
 * "assume visible" last. That last default is why the order matters — it is a
 * degraded mode for a host with no layer seam at all, not the normal answer, and
 * flipping it would silently drop layers from the selector.
 */
function _isLayerVisible(
    layerId: string,
    layerData: TableLayerData,
    Layers: TableLayersApi | undefined
): boolean {
    if (Layers && typeof Layers.isVisible === "function") return Layers.isVisible(layerId);
    if (layerData._visibility) return layerData._visibility.current === true;
    return true;
}

function _isTableLayer(layerData: TableLayerData): boolean {
    return !!layerData?.config?.table?.enabled;
}

/**
 * Populates the selector with the available layers.
 * @param {HTMLSelectElement} select - Select element
 * @private
 */
function populateLayerSelector(select: HTMLSelectElement) {
    const geojson = _g.GeoLeaf.GeoJSON;
    const allLayers = geojson?.getAllLayers?.() ?? [];
    if (allLayers.length === 0) {
        Log.warn("[TablePanel] GeoJSON module unavailable, or no layer");
        return;
    }

    const Layers = _g.GeoLeaf.Layers;

    // Collect existing option values to avoid duplicates
    const existingValues = new Set<string>();
    for (const opt of [...select.options].slice(1)) {
        existingValues.add(opt.value);
    }

    let addedCount = 0;
    for (const entry of allLayers) {
        const layerId = entry.id;
        if (!layerId) continue;
        const layerData = geojson?.getLayerById?.(layerId) ?? entry;
        if (!_isTableLayer(layerData)) continue;
        if (!_isLayerVisible(layerId, layerData, Layers)) continue;
        if (existingValues.has(layerId)) continue;

        const option = document.createElement("option");
        option.value = layerId;
        option.textContent = layerData.label || layerData.config?.title || layerId;
        select.appendChild(option);
        addedCount++;
    }

    if (addedCount > 0) {
        Log.info("[TablePanel] Layer selector populated:", addedCount, "layers added");
    }
}

/**
 * Creates the field de recherche
 * @returns {HTMLElement}
 * @private
 */
function createSearchInput() {
    const wrapper = document.createElement("div");
    wrapper.className = "gl-table-panel__search";

    const input = document.createElement("input");
    input.type = "text";
    input.id = "geoleaf-table-search-input";
    input.name = "geoleaf-table-search-input";
    input.placeholder = getLabel("placeholder.search.input");
    // A placeholder is not a name: it vanishes as soon as something is typed.
    input.setAttribute("aria-label", getLabel("aria.table.search"));
    // `title` too: a field named by `aria-label` alone has a label no sighted user reads (RGAA
    // 11.1.3); the tooltip is the technique the test accepts.
    input.title = getLabel("aria.table.search");
    input.className = "gl-table-panel__search-input";
    input.setAttribute("data-table-search", "");

    const count = document.createElement("span");
    count.className = "gl-table-panel__search-count";
    count.setAttribute("data-table-search-count", "");
    count.setAttribute("aria-live", "polite");

    // Debounce the search to avoid too-frequent calls.
    //
    // ⚠️ Registered through the `_events` seam, not `addEventListener`. The raw listener
    // this replaces never entered `_eventCleanups`, so `destroy()` left it bound to a
    // detached input — and the pending timer with it.
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const onInput = (e: Event) => {
        clearTimeout(timeout);
        const raw = (e.target as HTMLInputElement)?.value ?? "";
        timeout = setTimeout(() => {
            viewModel.applySearch(raw);
            TableRenderer.rerender();
            _updateSearchCount(count);
        }, SEARCH_DEBOUNCE_MS);
    };
    _TablePanel._eventCleanups.push(
        _events.on(input, "input", onInput, false, "TablePanel.search"),
        () => clearTimeout(timeout)
    );

    wrapper.appendChild(input);
    wrapper.appendChild(count);
    return wrapper;
}

/**
 * Writes "n / total" beside the search field, or nothing when no search is active.
 *
 * 🛑 A filter that says nothing is half the defect this sprint closes — the cap is the other
 * half, and it warns through `table-layer.ts`. Here the count is the only signal: a filtered
 * table looks exactly like a small one.
 */
function _updateSearchCount(count: HTMLElement): void {
    if (!viewModel.searchText()) {
        count.textContent = "";
        return;
    }
    count.textContent = getLabel("ui.table.searchCount")
        .replace("{n}", String(viewModel.visibleCount()))
        .replace("{total}", String(viewModel.totalCount()));
}

/**
 * Creates a generic button.
 * @param {string} label - Button label
 * @param {string} icon - Icon class (optional)
 * @param {Function} onClick - Click callback
 * @returns {HTMLElement}
 * @private
 */
function createButton(
    label: string,
    icon: string | null | undefined,
    onClick: EventListener
): HTMLButtonElement {
    const button = document.createElement("button");
    button.className = "gl-table-panel__btn";
    button.textContent = label;

    if (icon) {
        button.classList.add("gl-table-panel__btn--" + icon);
    }

    if (onClick) {
        _TablePanel._eventCleanups.push(
            _events.on(button, "click", onClick, false, "TablePanel.button")
        );
    }

    return button;
}

/**
 * Updates the toolbar buttons state based on the selection.
 * @param {number} selectedCount - Number of selected entities
 */
_TablePanel.updateToolbarButtons = function (selectedCount: number) {
    const hasSelection = selectedCount > 0;

    const zoomBtn = document.querySelector<HTMLButtonElement>("[data-table-btn='zoom']");
    const highlightBtn = document.querySelector<HTMLButtonElement>("[data-table-btn='highlight']");

    if (zoomBtn) zoomBtn.disabled = !hasSelection;
    if (highlightBtn) {
        highlightBtn.disabled = !hasSelection;
        // When nothing is selected any more, disable the highlight
        if (!hasSelection && highlightBtn.classList.contains("gl-is-active")) {
            highlightBtn.classList.remove("gl-is-active");
            TableContract.highlightSelection(false);
        }
    }
};

/** One layer to list: there is nothing to choose, so the table does not open empty. */
function chooseOnlyLayer(select: HTMLSelectElement): void {
    const only = select.options[1];
    if (!only || select.options.length !== 2) return;
    select.value = only.value;
    TableContract.setLayer(only.value);
}

/**
 * Refreshes the layer selector (useful after loading new layers).
 */
_TablePanel.refreshLayerSelector = function () {
    const select = document.querySelector<HTMLSelectElement>("[data-table-layer-select]");
    if (!select) return;

    // Sauvegarder the value currentle
    const currentValue = select.value;

    // Empty options (except the first)
    // Loop on the option itself, not on the count: the guard that ends the loop is the same
    // one the compiler needs, and it cannot spin on a length that disagrees (qualite Q5).
    for (let opt = select.options[1]; opt; opt = select.options[1]) {
        opt.remove();
    }

    // Re-peupler
    populateLayerSelector(select);

    // Check whether the current value is still available
    const optionValues = new Set(Array.from(select.options, (o: HTMLOptionElement) => o.value));
    if (currentValue && optionValues.has(currentValue)) {
        select.value = currentValue;
    } else if (currentValue && !optionValues.has(currentValue)) {
        // The active layer has been removed (hidden): switch to the first available
        const firstAvailable = select.options[1];
        if (firstAvailable) {
            select.value = firstAvailable.value;
            TableContract.setLayer(firstAvailable.value);
        } else {
            // No visible layer: empty the table
            select.value = "";
            TableContract.setLayer("");
        }
    } else {
        chooseOnlyLayer(select);
    }

    // Update the placeholder when no layer is visible
    const defaultOption = select.options[0];
    if (defaultOption) {
        defaultOption.textContent = getLabel(
            select.options.length > 1 ? "ui.table.layer_placeholder" : "ui.table.no_visible_layer"
        );
    }

    Log.info(
        "[TablePanel] Layer selector refreshed,",
        select.options.length - 1,
        "layers available"
    );
};

/**
 * Releases every event listener the panel registered.
 *
 * The panel element itself is left where it is: it belongs to whoever holds it
 * (`tableState._container`), and the application teardown removes it.
 */
_TablePanel.destroy = function () {
    // The view model outlives the panel, like `tableState` does: a stale search text and a
    // stale selection anchor would otherwise describe rows that no longer exist.
    viewModel.reset();
    // The one listener that is on `document`, outside `_eventCleanups`: bound once, by the
    // first export dropdown. Released here, and its latch with it — the next panel binds it again.
    unbindExportDocListener();
    if (_TablePanel._eventCleanups && _TablePanel._eventCleanups.length > 0) {
        _TablePanel._eventCleanups.forEach((cleanup: EventCleanup) => {
            if (typeof cleanup === "function") cleanup();
        });
        _TablePanel._eventCleanups = [];
        Log.info("[TablePanel] Event listeners cleaned up");
    }
};

const TablePanel = _TablePanel;
export { TablePanel };
