/*!
 * @geoleaf-plugins/table
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Table – Shared mutable state, utilities.
 */

import type { GeoLeafEventMap } from "@geoleaf/core";

import type { SortState } from "./sort.js";
import type {
    TableConfig,
    TableConfigApi,
    TableFeature,
    TableGeoJSONApi,
    TableMap,
    TableLayersApi,
    TableLayerTableConfig,
} from "./types.js";

/** Subset of the `GeoLeaf` global namespace the table reads at runtime. */
interface GeoLeafTableNamespace {
    GeoJSON?: TableGeoJSONApi;
    Config?: TableConfigApi;
    Layers?: TableLayersApi;
    /**
     * The notify PRIMITIVE, not `UI.notify`.
     *
     * ⚠️ The two degrade differently, and only one suits a warning that must not be lost:
     * `GeoLeaf.UI.notify.*` reads `_UINotifications` through `?.` and silently no-ops when
     * the toast capability is off, while the primitive carries a console fallback. Same
     * reasoning as `kernel/geojson/loader/truncation-notice.ts`, reached here through the
     * global rather than by a static core import.
     *
     * Declared rather than left to the trailing index signature: a member reached through
     * `[key: string]: unknown` types as `unknown`, so its arity is checked by nothing.
     */
    notify?: (message: string, level?: "info" | "success" | "warning" | "error") => void;
    [key: string]: unknown;
}

/** Structural view of the runtime host carrying the `GeoLeaf` namespace. */
interface TableGlobalHost {
    GeoLeaf?: GeoLeafTableNamespace;
    [key: string]: unknown;
}

const _gRaw: TableGlobalHost = (
    typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : {}
) as TableGlobalHost;
_gRaw.GeoLeaf = _gRaw.GeoLeaf || {};
/**
 * The global host, narrowed so `GeoLeaf` is known to exist.
 *
 * `_gRaw.GeoLeaf` is created just above if absent, which is what makes the cast honest: the
 * namespace is guaranteed present by construction, not merely asserted.
 */
export const _g: TableGlobalHost & { GeoLeaf: GeoLeafTableNamespace } = _gRaw as TableGlobalHost & {
    GeoLeaf: GeoLeafTableNamespace;
};

/** What a page that never opened the table holds. */
const blankState = () => ({
    _map: null as TableMap | null,
    _config: null as TableConfig | null,
    _currentLayerId: null as string | null,
    _selectedIds: new Set<string>(),
    _cachedData: [] as TableFeature[],
    _featureIdMap: new Map<string, number>(),
    /** Every feature of the layer by its id — the rows, and those a filter took off the table. */
    _layerFeaturesById: new Map<string, TableFeature>(),
    _highlightLayers: [] as string[],
    _highlightActive: false,
    _sortState: { field: null, direction: null } as SortState,
    _container: null as HTMLElement | null,
    _isVisible: false,
});

/**
 * Mutable state shared by the table's modules — map, config, selection, cached rows.
 *
 * A single mutable object rather than passed parameters: the renderer, the lifecycle and the
 * seams all read it, and threading it through every signature would make the module graph
 * depend on call order. ⚠️ It survives a panel rebuild, so a teardown must reset what it
 * holds — a stale `_cachedData` outlives the rows it describes.
 */
export const tableState = blankState();

/**
 * Reads a layer's `table` config block: its columns, its default sort, its search fields.
 *
 * @param layerId - The layer's id.
 * @returns The block, or `null` when the layer declares none.
 */
export function layerTableConfig(layerId: string): TableLayerTableConfig | null {
    return _g.GeoLeaf?.GeoJSON?.getLayerById?.(layerId)?.config?.table ?? null;
}

/**
 * Puts {@link tableState} back to what a page that never opened the table holds.
 *
 * Called by the teardown of the application: the map it names is going away, and the rows,
 * the selection and the highlight it caches describe layers the next application loads anew.
 * Mutated in place — every module holds this very object.
 */
export function resetTableState(): void {
    Object.assign(tableState, blankState());
}

/**
 * The ten event names this plugin emits — **derived from `GeoLeafEventMap`, not listed here**.
 *
 * ⚠️ **Deriving is the point, and re-listing would undo it.** A hand-written union would be a
 * second copy of the map, and this repo has measured what two copies of one reader do: they
 * diverge, and the divergence is invisible while both sides stay green. Here the map is the
 * only source — add a `geoleaf:table:*` key there and it becomes emittable; remove one and
 * every site that emits it stops compiling.
 */
export type TableEventName = Extract<keyof GeoLeafEventMap, `geoleaf:table:${string}`>;

/**
 * Emits an event on the map and the document DOM.
 *
 * Takes the **COMPLETE** event name, and a `detail` checked against `GeoLeafEventMap`.
 *
 * 🛑 **This took a suffix until 13/08/2026, and that was not a style detail.**
 * The old shape composed `"geoleaf:" + eventName`, so no complete literal
 * existed in source — yet the repo's event gates collect literals off the
 * AST. The nine names were structurally invisible to `EVENT-MAP`,
 * `CONSUMER-CONTRACT` had to declare them out of reach, and two of them were
 * classified "broken" at the downstream consumer on the strength of that
 * blindness — while they were emitted AND listened to.
 *
 * Accepting a bare `string` here would silently reopen the hole: which is why
 * the parameter is constrained, and why the constraint DERIVES from the map
 * rather than being re-copied.
 *
 * ⚠️ Both buses carry each name — `document` **and** the map. A subscriber
 * picks one, it does not take both, otherwise it handles every event twice.
 */
export function fireEvent<K extends TableEventName>(
    eventName: K,
    detail: GeoLeafEventMap[K]
): void {
    if (tableState._map && typeof tableState._map.fire === "function") {
        tableState._map.fire(eventName, detail);
    }
    if (typeof document !== "undefined" && document.dispatchEvent) {
        document.dispatchEvent(new CustomEvent(eventName, { detail }));
    }
}

/**
 * Returns the selected features WITH their identifiers — two arrays positionally aligned. A
 * selected entity that a filter took off the table is among them: it is still selected.
 * An export names a selected feature by the identifier the table
 * gave it, which only this pairing carries: a selection is a subset, and cannot be renumbered.
 */
export function getSelectedEntries(): { ids: string[]; features: TableFeature[] } {
    const ids: string[] = [];
    const features: TableFeature[] = [];
    tableState._selectedIds.forEach((id) => {
        const index = tableState._featureIdMap.get(id);
        const row = index != null ? tableState._cachedData[index] : undefined;
        const feature = row ?? tableState._layerFeaturesById.get(id);
        if (feature) {
            ids.push(id);
            features.push(feature);
        }
    });
    return { ids, features };
}

/** Returns the selected features, those a filter took off the table included. */
export function getSelectedFeatures(): TableFeature[] {
    return getSelectedEntries().features;
}
