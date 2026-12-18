/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Contract — Vector Tiles (public type boundary)
 *
 * Engine-agnostic description of a vector-tile layer, consumed by
 * `IMapAdapter.addVectorTileLayer` / `updateVectorTileLayerStyle`. Split out of
 * `map-adapter.contract.ts` (socle B.1) to keep that file under the 700-line budget.
 * Pure type surface — no runtime value (see `scripts/check-contracts-pure.cjs`).
 */

/**
 * Raw GeoLeaf style inputs for a vector-tile layer — the adapter normalises these to
 * engine paint (no MapLibre paint object ever crosses this boundary). Socle B.1.
 */
export interface VectorTileStyleInput {
    /** Profile-level default style (e.g. `state.options.defaultStyle`). */
    defaultStyle?: unknown;
    /** Layer-resolved style object, if any. */
    resolvedStyle?: unknown;
    /** Data-driven style rules (GeoLeaf `GeoJSONStyleRule[]`, opaque here). */
    styleRules?: unknown[];
}

/**
 * Engine-agnostic description of a vector-tile layer to add via
 * `IMapAdapter.addVectorTileLayer`. Socle B.1 — lets the `vector-tiles` capability
 * describe *what* to render without importing MapLibre builders.
 */
export interface VectorTileLayerSpec {
    /**
     * Full tile URL template (`.../{z}/{x}/{y}.pbf`), or the `pmtiles://` address of a PMTiles
     * archive — then a source URL, its zoom range and bounds read from the archive.
     */
    tileUrl: string;
    /** MVT source-layer name to render. */
    sourceLayer: string;
    /**
     * Declared geometry, case-insensitive: any kind the layer schema admits (`"point"`,
     * `"polyline"`, `"multipolygon"`, `"fill-extrusion"`…), the GeoJSON name of a point, line
     * or polygon type, or `"mixed"` for a source-layer holding several. A value that names no
     * family draws nothing, and a warning says so.
     */
    geometryType: string;
    /**
     * Stacking rank among the other layers, GeoJSON included — higher is drawn on top. The
     * layer is inserted under the lowest layer of strictly higher rank, above its equals.
     * @default 0
     */
    zIndex?: number;
    /** Vector source bounds. */
    source?: {
        minZoom?: number;
        maxNativeZoom?: number;
        scheme?: string;
        bounds?: number[];
    };
    /** Per-sub-layer zoom constraints. */
    subLayerZoom?: { minZoom?: number; maxZoom?: number };
    /** Raw GeoLeaf style — normalised by the adapter. */
    style?: VectorTileStyleInput;
    /**
     * Pixels on each side of a line's axis that a click or a hover still lands on it: a
     * transparent band `2 × lineHitTolerance` wide is drawn under the line. Absent or `0`: none.
     */
    lineHitTolerance?: number;
    /**
     * The layer's credit, shown in the map's attribution while the layer is drawn — set on its
     * vector source. HTML is cleaned first, as for a GeoJSON layer's credit. Absent or blank: none.
     */
    attribution?: string;
}
