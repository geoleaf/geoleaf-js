/*!
 * @geoleaf-plugins/table
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Table – Selection and export logic.
 */

import { Log, tLabel } from "@geoleaf/host-runtime";
import {
    _g,
    tableState,
    fireEvent,
    getSelectedEntries,
    getSelectedFeatures,
} from "./table-state.js";
import { downloadFeatures, type ExportFormat, type ExportOptions } from "./export.js";
import { _str } from "./feature-id.js";
import { getAllLayerFeatures } from "./table-layer.js";
import { TableRenderer as _TableRenderer } from "./renderer.js";
import * as viewModel from "./view-model.js";
import { eachPosition } from "./table-highlight.js";
import type { TableConfig, TableFeature } from "./types.js";

/** Returns the IDs of the selected entities. */
export function getSelectedIds(): string[] {
    return Array.from(tableState._selectedIds);
}

/**
 * Selects or deselects entities.
 * @param ids - IDs to select
 * @param add - Add to the existing selection (true) or replace it (false)
 */
export function setSelection(ids: unknown[], add = false): void {
    if (!add) {
        tableState._selectedIds.clear();
    }
    ids.forEach((id: unknown) => tableState._selectedIds.add(_str(id)));
    fireEvent("geoleaf:table:selectionChanged", {
        layerId: tableState._currentLayerId,
        selectedIds: Array.from(tableState._selectedIds),
    });
    if (_TableRenderer && typeof _TableRenderer.updateSelection === "function") {
        _TableRenderer.updateSelection(tableState._container, tableState._selectedIds);
    }
    Log.debug("[Table] Selection updated:", tableState._selectedIds.size, "entities");
}

/** Clears the entire selection. */
export function clearSelection(): void {
    setSelection([]);
}

/**
 * Zoom a selection WITHOUT extent stops at: one point, or several at the same place. A box
 * reduced to a point has no zoom of its own, so the engine goes to its maximum, past what any
 * basemap serves, and the map turns into a flat tint. Street level, within every usual basemap.
 */
const NO_EXTENT_MAX_ZOOM = 15;

/**
 * Frames the selected entities via the adapter. A selection with an extent is framed to it; one
 * without (a single point) is centred at street level.
 */
export function zoomToSelection(): void {
    if (tableState._selectedIds.size === 0) {
        Log.warn("[Table] No entity selected for zoom");
        return;
    }
    const selectedFeatures = getSelectedFeatures();
    if (selectedFeatures.length === 0) {
        Log.warn("[Table] No feature found for selected IDs");
        return;
    }
    // Compute GeoLeafBounds from feature geometries
    let north = -90,
        south = 90,
        east = -180,
        west = 180;
    let hasCoords = false;
    selectedFeatures.forEach((feature: TableFeature) => {
        if (feature.geometry && feature.geometry.coordinates) {
            eachPosition(feature.geometry, (lng: number, lat: number) => {
                if (lat > north) north = lat;
                if (lat < south) south = lat;
                if (lng > east) east = lng;
                if (lng < west) west = lng;
                hasCoords = true;
            });
        }
    });
    if (hasCoords && north >= south && east >= west) {
        const map = tableState._map;
        if (map && typeof map.fitBounds === "function") {
            const noExtent = north === south && east === west;
            map.fitBounds(
                { north, south, east, west },
                { padding: { x: 50, y: 50 }, ...(noExtent && { maxZoom: NO_EXTENT_MAX_ZOOM }) }
            );
        }
        fireEvent("geoleaf:table:zoomToSelection", {
            layerId: tableState._currentLayerId,
            selectedIds: Array.from(tableState._selectedIds),
        });
        Log.debug("[Table] Zoom on selection (", selectedFeatures.length, "entities)");
    } else {
        Log.warn("[Table] Invalid bounds for selection");
    }
}

/** The titles of the columns, those the table shows unless told otherwise. */
function _headers(...from: (ExportOptions | TableConfig | undefined)[]): "labels" | "fields" {
    return from.find((one) => one?.exportHeaders)?.exportHeaders ?? "labels";
}

function _resolveOptions(options?: ExportOptions): ExportOptions {
    const cfg: TableConfig = tableState._config ?? {};
    const csvSeparator = options?.csvSeparator ?? cfg.csvSeparator;
    const csvIncludeGeometry = options?.csvIncludeGeometry ?? cfg.csvIncludeGeometry;
    return {
        exportHeaders: _headers(options, cfg),
        ...(csvSeparator !== undefined && { csvSeparator }),
        ...(csvIncludeGeometry !== undefined && { csvIncludeGeometry }),
    };
}

/** Says on screen, and in the console, that an export gave no file. */
function _sayNothingToExport(): void {
    Log.warn("[Table] Nothing to export");
    _g.GeoLeaf?.notify?.(tLabel("ui.table.nothingToExport"), "warning");
}

/**
 * Exports the whole selection in the given format (default: geojson) — the selected entities a
 * filter took off the table included. Says so on screen when there is nothing to export.
 */
export function exportSelection(format: ExportFormat = "geojson", options?: ExportOptions): void {
    if (tableState._selectedIds.size === 0) {
        _sayNothingToExport();
        return;
    }
    // The identifiers travel with the features: KML and GPX name each one by them.
    const { ids, features: selectedFeatures } = getSelectedEntries();
    if (selectedFeatures.length === 0) {
        _sayNothingToExport();
        return;
    }
    const layerId = tableState._currentLayerId ?? "";
    downloadFeatures(
        selectedFeatures,
        format,
        layerId,
        "selection",
        _resolveOptions(options),
        ids
    ).catch((e: unknown) => {
        Log.error("[Table] Error during export:", e);
    });
    Log.info("[Table] Export (" + format + "):", selectedFeatures.length, "entities");
    fireEvent("geoleaf:table:exportSelection", {
        layerId,
        format,
        selectedIds: Array.from(tableState._selectedIds),
        rows: selectedFeatures,
    });
}

/** How many rows {@link exportRows} would write, and whether they are the ticked ones. */
export function rowsToExport(): { count: number; isSelection: boolean } {
    const isSelection = tableState._selectedIds.size > 0;
    const count = isSelection
        ? getSelectedEntries().features.length
        : viewModel.visibleIds().length;
    return { count, isSelection };
}

/**
 * Exports what the table shows in the given format (default: geojson): the ticked rows when there
 * are any, else every displayed row — what the filters and the search keep, in the order on screen.
 */
export function exportRows(format: ExportFormat = "geojson", options?: ExportOptions): void {
    if (tableState._selectedIds.size > 0) {
        exportSelection(format, options);
        return;
    }
    const rows = viewModel.visibleRows();
    if (rows.length === 0) {
        _sayNothingToExport();
        return;
    }
    const layerId = tableState._currentLayerId ?? "";
    downloadFeatures(
        rows.map((row) => row.feature),
        format,
        layerId,
        "rows",
        _resolveOptions(options),
        rows.map((row) => row.id)
    ).catch((e: unknown) => {
        Log.error("[Table] Error during export:", e);
    });
    fireEvent("geoleaf:table:exportRows", { layerId, format, count: rows.length });
}

/** Exports all features of the current layer in the given format (default: geojson). */
export function exportLayerAll(format: ExportFormat = "geojson", options?: ExportOptions): void {
    const layerId = tableState._currentLayerId ?? "";
    if (!layerId) {
        Log.warn("[Table] No active layer for export");
        return;
    }
    const features = getAllLayerFeatures(layerId);
    if (features.length === 0) {
        _sayNothingToExport();
        return;
    }
    downloadFeatures(features, format, layerId, "layer", _resolveOptions(options)).catch(
        (e: unknown) => {
            Log.error("[Table] Error during layer export:", e);
        }
    );
    Log.info("[Table] Layer export (" + format + "):", features.length, "features");
    fireEvent("geoleaf:table:exportLayer", { layerId, format, count: features.length });
}
