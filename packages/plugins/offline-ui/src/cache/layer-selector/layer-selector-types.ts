/*!
 * @geoleaf-plugins/offline-ui
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Shared types for the Layer Selector namespace (LS).
 * LS is built via Object.assign from core, data-fetching, row-rendering, selection-cache.
 */

export interface LayerLike {
    id?: string;
    /** Config carried by a FILE — `layers/<id>/<id>_config.json`, fetched on demand. */
    configFile?: string;
    /**
     * Config carried IN LINE, as `expandLayerTemplates` produces it for every instance of
     * a `layerTemplates` block. Mutually exclusive with `configFile`.
     *
     * ⚠️ Explicitly declared since 07/08/2026. It fell into the
     * `[key: string]: unknown` tail, so the selector's three sites could ignore
     * it with the typecheck having nothing to say — one of the reasons the
     * defect lived. Do not widen it back into the tail.
     */
    inlineConfig?: Record<string, unknown>;
    layerDir?: string;
    dataFile?: string;
    url?: string;
    [key: string]: unknown;
}

/**
 * The minimum a basemap must expose to be offered for offline caching.
 *
 * Structural on purpose: the selector accepts any basemap-shaped object, so it does not
 * depend on the core's basemap registry.
 */
export interface BasemapLike {
    id?: string;
    label?: string;
    url?: string;
    offline?: boolean;
    offlineBounds?: { north: number; south: number; east: number; west: number };
    cacheMinZoom?: number;
    cacheMaxZoom?: number;
    [key: string]: unknown;
}

/** Geographic bounds for offline tile enumeration. */
export interface SelectionBounds {
    north: number;
    south: number;
    east: number;
    west: number;
}

/**
 * Download zone for vector basemaps (S3): bbox + zoom ceiling. Fed to the
 * StyleResolver to enumerate .pbf tiles, glyphs and sprite for offline use.
 */
export interface VectorZone {
    bounds: SelectionBounds;
    cacheMinZoom: number;
    cacheMaxZoom: number;
    /** Human-readable source of the bbox ("view" | "profile"). */
    source?: string;
}

/**
 * A previously saved layer/basemap selection, restored when the panel remounts.
 *
 * Without it the user's choice would reset on every open — the panel is destroyed and rebuilt
 * rather than hidden.
 */
export interface SavedSelection {
    layers?: string[];
    /** Layers read online only: their data is not prepared, their configuration is. */
    describedLayers?: string[];
    basemaps?: string[];
    styles?: Record<string, string>;
    includeTiles?: boolean;
    timestamp?: number;
    totalEstimatedSize?: number;
    vectorZone?: VectorZone;
}

/**
 * One tracked listener, kept so the selector can release all of them on teardown.
 *
 * The panel is rebuilt on each open; untracked listeners would accumulate one set per open.
 */
// ⚠️ No longer exported: the type is only named here, by the `_eventListeners`
// field below. The `export` had no consumer.
interface EventListenerEntry {
    element: EventTarget;
    event: string;
    handler: (e?: Event) => void;
}

/**
 * What the cache column says of a layer: its entities are stored, they are not, or they never
 * will be — the preparation does not download a file read by window (`unavailable`), nor a
 * source read from the network such as a remote image or tiles (`online`).
 */
export type LayerCacheState = "cached" | "missing" | "unavailable" | "online";

/** Estimate result for basemap size */
export interface BasemapSizeEstimate {
    tileCount: number;
    estimatedSize: number;
}

/** One filling of the table: what a save waits for, and whether every row came. */
export interface TableFill {
    /** Settles when the filling ends: `true` when every row is in, `false` when it failed. */
    done: Promise<boolean>;
    /** Ends the filling; later calls change nothing. */
    end(filled: boolean): void;
}

/**
 * Full Layer Selector API (LS namespace).
 * Used to type the object that is mutated by Object.assign across modules.
 */
export interface LayerSelectorAPI {
    _control: unknown;
    _selectAllCheckbox: HTMLInputElement | null;
    _layersContent: HTMLElement | null;
    _eventListeners: EventListenerEntry[];
    _layers: LayerLike[];
    _basemaps: BasemapLike[];
    /** The filling in progress, or the one that failed; `null` when the table is whole. */
    _fill: TableFill | null;
    /** The filling the last {@link populate} started; an earlier one gives way to it. */
    _run: { fill: TableFill } | null;
    /** Whether a download is running: the button is then the download's, not the selection's. */
    _isDownloading: boolean;
    /** The save a filling holds back, shared by every caller until it lands. */
    _deferredSave: Promise<void> | null;

    init(control: unknown, layersContent: HTMLElement): void;
    beginFill(): TableFill;
    populate(): Promise<void>;
    cleanup(): void;

    loadSelection(profileId: string): Promise<SavedSelection | null>;
    saveSelection(): Promise<void>;
    _writeSelection(): Promise<void>;
    _saveOnceFilled(): Promise<void>;
    handleSelectAllChange(): Promise<void>;
    updateSelectAllCheckbox(): void;
    updateWarning(): Promise<void>;
    /** Rewrites the « Cache » cell of a basemap's row from the manifest as it is now. */
    refreshBasemapCell(cell: HTMLTableCellElement, basemap: BasemapLike): Promise<void>;

    getLayerGeometryType(layer: LayerLike): Promise<string | null>;
    getLayerLabel(layer: LayerLike): Promise<string | null>;
    estimateLayerSize(layer: LayerLike): Promise<number>;
    estimateBasemapSize(basemap: BasemapLike): BasemapSizeEstimate;
    latLngToTile(lat: number, lng: number, zoom: number): { x: number; y: number };

    _createTableHeader(table: HTMLTableElement): void;
    createLayerRow(
        tbody: HTMLTableSectionElement,
        layer: LayerLike,
        savedSelection: SavedSelection | null,
        profileCacheEnabled?: boolean
    ): Promise<void>;
    createBasemapRow(
        tbody: HTMLTableSectionElement,
        basemap: BasemapLike,
        savedSelection: SavedSelection | null,
        tileCacheEnabled?: boolean
    ): Promise<void>;
    createStyleSelector(
        parentEl: HTMLElement,
        layer: LayerLike,
        savedSelection: SavedSelection | null
    ): Promise<void>;

    layerCacheState(layer: LayerLike): Promise<LayerCacheState>;
    /** Whether the layer's ENTITIES are stored — its configuration alone does not count. */
    isLayerCached(layer: LayerLike): Promise<boolean>;
    isBasemapCached(basemap: BasemapLike): Promise<boolean>;
    refreshCacheIcons(): Promise<void>;
}
