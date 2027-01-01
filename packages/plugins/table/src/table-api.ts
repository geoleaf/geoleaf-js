/*!
 * @geoleaf-plugins/table
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Table API - Orchestrator and public API.
 * Wires together table-state, table-layer, table-highlight and table-selection sub-modules.
 */
/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

import { Log, hidePane, registerPane, showPane } from "@geoleaf/host-runtime";
import { tableState, fireEvent, layerTableConfig, resetTableState, _g } from "./table-state.js";
import {
    getAllLayerFeatures,
    getLayerFeatures,
    getAvailableLayers,
    getAvailableVisibleLayers,
    attachMapEvents,
} from "./table-layer.js";
import {
    clearHighlightLayers,
    highlightSelection,
    extendBoundsFromGeometry,
} from "./table-highlight.js";
import {
    setSelection,
    clearSelection,
    getSelectedIds,
    zoomToSelection,
    exportSelection,
    exportLayerAll,
    exportRows,
    rowsToExport,
} from "./table-selection.js";
import { mintFeatureIds } from "./feature-id.js";
import { nextSortState } from "./sort.js";
import * as viewModel from "./view-model.js";
import { TablePanel as _TablePanel } from "./panel.js";
import { TableRenderer as _TableRenderer } from "./renderer.js";
import { TableContract } from "./table-seam.js";
import { getPluginConfig } from "./config.js";
import type { ExportFormat, ExportOptions } from "./export.js";
import type { TableBounds, TableGeometry, TableInitOptions, TableLayerData } from "./types.js";

/** The id of the table's panel, in the interface. */
const TABLE_PANE = "table";

/** Tells the interface about the panel. A core without an interface leaves it on its own. */
function declarePane(): void {
    registerPane({
        id: TABLE_PANE,
        labelKey: "table.toolbar.button",
        selector: ".gl-table-panel",
        onOpen: () => TableModule._opened(),
        onClose: () => TableModule._closed(),
    });
}

/** Gives back what `attachMapEvents` attached for the panel now built; `null` without one. */
let _detachMapEvents: (() => void) | null = null;

const TableModule = {
    init(options: TableInitOptions | null | undefined) {
        if (!options || !options.map) {
            Log.error("[Table] init() requires a MapLibre map instance");
            return;
        }
        tableState._map = options.map;
        // Config is read from the `modules.table` namespace via the plugin config
        // reader (defaults merged in), then overridden by any init-time options.
        tableState._config = Object.assign({}, getPluginConfig(), options.config);
        if (!tableState._config.enabled) {
            Log.info("[Table] Module disabled via configuration");
            return;
        }
        Log.info("[Table] Initialising the Table module", tableState._config);
        if (_TablePanel && typeof _TablePanel.create === "function") {
            tableState._container = _TablePanel.create(tableState._map, tableState._config);
        } else {
            Log.error("[Table] Module table/panel.js not loaded");
            return;
        }
        declarePane();
        if (tableState._config.defaultVisible === true) this.show();
        _detachMapEvents?.();
        _detachMapEvents = attachMapEvents(
            () => this.refresh(),
            (layerId: string) => this.setLayer(layerId)
        );
        // Populate the layer selector immediately: when the panel is built lazily
        // (after `geoleaf:geojson:layers-loaded` already fired), the event-driven
        // refresh would otherwise never run for the already-loaded layers.
        _TablePanel.refreshLayerSelector();
        Log.info("[Table] Table module initialized successfully");
    },

    /** Shows the panel. */
    show() {
        if (!tableState._container) {
            Log.warn("[Table] Container not initialized");
            return;
        }
        // The interface answers through `onOpen`, once it has taken the panel.
        if (!showPane(TABLE_PANE)) Log.debug("[Table] The interface is not there yet");
    },

    /** Hides the panel. */
    hide() {
        if (tableState._container) hidePane(TABLE_PANE);
    },

    /** The interface shows the panel. */
    _opened() {
        if (!tableState._container || tableState._isVisible) return;
        tableState._isVisible = true;
        fireEvent("geoleaf:table:opened", {});
        Log.debug("[Table] Table shown");
    },

    /** The interface no longer shows the panel, whoever closed it. */
    _closed() {
        if (!tableState._isVisible) return;
        clearHighlightLayers();
        tableState._highlightActive = false;
        tableState._isVisible = false;
        fireEvent("geoleaf:table:closed", {});
        Log.debug("[Table] Table hidden");
    },

    toggle() {
        if (tableState._isVisible) {
            this.hide();
        } else {
            this.show();
        }
    },

    /**
     * Takes the table down with the application: closes the panel, releases every listener,
     * removes the panel from the page and forgets the map.
     *
     * The panel is a child of `<body>`, outside everything the core removes with the map: left
     * alone it stayed OPEN in a page whose application was unmounted, and the next application
     * found it bound to the map that had gone. After this call the table is where a page that
     * never opened it stands — the next activation builds it again, on the map alive then.
     *
     * Called while the map is still alive: the highlight overlay leaves it through `hide()`.
     * Idempotent, and a no-op when the panel was never built.
     */
    destroy() {
        try {
            if (tableState._isVisible) this.hide();
        } finally {
            // Whatever `hide()` met — a host may have destroyed the map first —, the state is
            // released: a teardown that throws before it does never lets the table mount again.
            _detachMapEvents?.();
            _detachMapEvents = null;
            _TablePanel.destroy();
            _TableRenderer.destroy();
            tableState._container?.remove();
            resetTableState();
        }
    },

    /**
     * Reports whether the table panel is currently shown.
     *
     * 🛑 **Without it, `GeoLeaf.Table.open()` is not reliably usable**: `open`
     * is an ALIAS of `toggle()` (documented in place in `public-api.ts`), so
     * calling "open" on an already-open panel CLOSES it again. The integrator
     * could not work around the defect for want of testing the state before
     * calling — that is the hole this closes, without changing `open`'s
     * behaviour (changing it would be a breaking change).
     *
     * Reads the state, does not derive it from the DOM: `_isVisible` is the
     * source of truth and `show` / `hide` write it — the panel can exist
     * without being shown.
     *
     * @returns `true` when the panel is visible.
     */
    isOpen(): boolean {
        return tableState._isVisible;
    },

    setLayer(layerId: string | null | undefined) {
        Log.debug("[Table] setLayer called with:", layerId);
        if (!layerId) {
            tableState._currentLayerId = null;
            tableState._selectedIds.clear();
            clearHighlightLayers();
            tableState._highlightActive = false;
            tableState._featureIdMap.clear();
            tableState._layerFeaturesById.clear();
            tableState._sortState = { field: null, direction: null };
            tableState._cachedData = [];
            _TableRenderer.rerender();
            fireEvent("geoleaf:table:layerChanged", { layerId: null });
            Log.debug("[Table] Table cleared (no layer selected)");
            return;
        }
        const layers = getAvailableLayers();
        const layer = layers.find((l) => l.id === layerId);
        if (!layer) {
            Log.warn("[Table] Layer not found or not active for the table:", layerId);
            return;
        }
        tableState._currentLayerId = layerId;
        tableState._selectedIds.clear();
        clearHighlightLayers();
        tableState._highlightActive = false;
        tableState._sortState = { field: null, direction: null };
        const geojson = _g.GeoLeaf.GeoJSON;
        // Faithful to the original direct call: a present GeoJSON module always
        // exposes getLayerData; a missing method would throw here as before.
        const layerData: TableLayerData | null | undefined = geojson
            ? geojson.getLayerData!(layerId)
            : null;
        if (layerData?.config?.table?.defaultSort) {
            const defaultSort = layerData.config.table.defaultSort;
            // Type-only cast — value left untouched (no `?? null` coercion).
            tableState._sortState.field = defaultSort.field as string | null;
            tableState._sortState.direction = defaultSort.direction || defaultSort.order || "asc";
        }
        this.refresh();
        fireEvent("geoleaf:table:layerChanged", { layerId });
        Log.debug("[Table] Layer changed:", layerId);
    },

    refresh() {
        if (!tableState._currentLayerId) {
            Log.debug("[Table] No layer selected, cannot refresh");
            return;
        }
        const features = getLayerFeatures(tableState._currentLayerId);
        // Identity belongs to the LAYER, never to the rows a filter keeps of it: a selection made
        // before the filter must designate the same entities after it.
        const layerFeatures = getAllLayerFeatures(tableState._currentLayerId);
        const layerIds = mintFeatureIds(layerFeatures);
        const idOf = new Map(layerFeatures.map((feature, i) => [feature, layerIds[i] ?? ""]));
        const layerTable = layerTableConfig(tableState._currentLayerId);

        // 🛑 ONE PASS, and the order matters. Identity is fixed on load order, the rows are
        // then sorted, and only then are `_cachedData` and `_featureIdMap` derived — both
        // from the same array. Keying the map BEFORE sorting, which is what this did until
        // this change, left every entry pointing at a pre-sort position: `getSelectedFeatures()`
        // — read by zoom, highlight and export-of-selection — handed back a different
        // feature than the user had selected, on 300 entries out of 300.
        viewModel.rebuildPart(features, idOf, {
            columns: layerTable?.columns ?? [],
            searchFields: layerTable?.searchFields ?? null,
        });
        viewModel.sortRows(tableState._sortState);
        tableState._cachedData = viewModel.orderedFeatures();
        tableState._featureIdMap = new Map(viewModel.idIndexEntries());
        tableState._layerFeaturesById = new Map([...idOf].map(([feature, id]) => [id, feature]));
        _TableRenderer.rerender();
        Log.debug("[Table] Data refreshed:", features.length, "entities");
    },

    sortByField(field: string) {
        tableState._sortState = nextSortState(tableState._sortState, field);
        this.refresh();
        fireEvent("geoleaf:table:sortChanged", tableState._sortState);
    },

    setSelection: (ids: unknown[], add = false) => setSelection(ids, add),
    getSelectedIds: () => getSelectedIds(),
    clearSelection: () => clearSelection(),
    zoomToSelection: () => zoomToSelection(),
    highlightSelection: (active: boolean) => highlightSelection(active),
    exportSelection: (format?: ExportFormat, options?: ExportOptions) =>
        exportSelection(format, options),
    exportLayer: (format?: ExportFormat, options?: ExportOptions) =>
        exportLayerAll(format, options),
    exportRows,
    rowsToExport,
};

const Table = TableModule;

// State property forwarding — lets tests access/modify the state via Table._*
// as before the extraction of table-state.ts
for (const key of [
    "_map",
    "_container",
    "_config",
    "_currentLayerId",
    "_selectedIds",
    "_cachedData",
    "_featureIdMap",
    "_highlightLayers",
    "_highlightActive",
    "_sortState",
    "_isVisible",
] as const) {
    Object.defineProperty(TableModule, key, {
        get: () => tableState[key],
        set: (v: unknown) => {
            Reflect.set(tableState, key, v);
        },
        configurable: true,
    });
}
Object.defineProperties(TableModule, {
    // Internal methods exposed for tests (previously on Table, now extracted)
    _getLayerFeatures: {
        value: (layerId: string) => getLayerFeatures(layerId),
        configurable: true,
    },
    _getAvailableLayers: { value: () => getAvailableLayers(), configurable: true },
    _getAvailableVisibleLayers: { value: () => getAvailableVisibleLayers(), configurable: true },
    _extendBoundsFromGeometry: {
        value: (bounds: TableBounds, geometry: TableGeometry) =>
            extendBoundsFromGeometry(bounds, geometry),
        configurable: true,
    },
});

TableContract.register(Table, _TablePanel);

export { Table };
