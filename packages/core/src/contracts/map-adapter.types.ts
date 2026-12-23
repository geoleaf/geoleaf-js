/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Contract — Map Adapter value types (public type boundary)
 *
 * The geographic, layer, marker, popup and control value types that `IMapAdapter`
 * (`./map-adapter.contract.ts`) is expressed in. Split out of the contract module when it
 * crossed the 700-line ceiling; the contract re-exports everything here, so
 * `map-adapter.contract.js` remains the single import surface and no call site changed.
 *
 * All geographic coordinates flow through `GeoLeafLatLng` — never raw tuples.
 * Adapters normalise engine-specific coordinates to/from these types at their
 * boundary; no `maplibregl.*` types must ever appear in this file.
 */

import type { VectorTileLayerSpec, VectorTileStyleInput } from "./vector-tiles.contract.js";
// Re-exported so `map-adapter.contract` stays the single import surface for adapter types.
export type { VectorTileLayerSpec, VectorTileStyleInput };

// ─── Geographic value types ───────────────────────────────────────────────────

/**
 * Immutable geographic coordinate pair.
 *
 * **Order convention — read carefully:**
 * GeoLeaf uses `{ lat, lng }` (latitude first).
 * MapLibre GL uses `[lng, lat]` (longitude first, GeoJSON order).
 * Always convert explicitly when passing coordinates to/from the adapter.
 *
 * @example
 * ```typescript
 * // GeoLeaf
 * const center: GeoLeafLatLng = { lat: 45.764, lng: 4.835 };
 * // MapLibre interop (in the adapter only)
 * const mlCenter: [number, number] = [center.lng, center.lat];
 * ```
 */
export interface GeoLeafLatLng {
    /** Latitude in decimal degrees (WGS 84). Range: −90 … +90. */
    readonly lat: number;
    /** Longitude in decimal degrees (WGS 84). Range: −180 … +180. */
    readonly lng: number;
}

/**
 * Immutable axis-aligned geographic bounding box.
 *
 * All four edges are required; partial bounds are not supported to avoid
 * ambiguity between "not set" and "zero-sized box".
 */
export interface GeoLeafBounds {
    /** Northern edge latitude (decimal degrees). */
    readonly north: number;
    /** Southern edge latitude (decimal degrees). */
    readonly south: number;
    /** Eastern edge longitude (decimal degrees). */
    readonly east: number;
    /** Western edge longitude (decimal degrees). */
    readonly west: number;
}

/**
 * Immutable 2-D screen-space point (pixels, top-left origin).
 *
 * Returned by `IMapAdapter.latLngToPoint()` and consumed by
 * `IMapAdapter.pointToLatLng()`.
 */
export interface GeoLeafPoint {
    /** Horizontal pixel offset from the map container's left edge. */
    readonly x: number;
    /** Vertical pixel offset from the map container's top edge. */
    readonly y: number;
}

// ─── Initialisation ───────────────────────────────────────────────────────────

/**
 * Options passed to `IMapAdapter.init()` to configure the map instance.
 *
 * The index signature allows adapters to forward engine-specific options
 * (e.g. MapLibre `style`) without breaking the contract.
 */
export interface MapInitOptions {
    /** DOM element or CSS selector of the map container. */
    container: string | HTMLElement;
    /** Initial map center. Defaults to the adapter's built-in default. */
    center?: GeoLeafLatLng;
    /** Initial zoom level. */
    zoom?: number;
    /** Minimum allowed zoom level. */
    minZoom?: number;
    /** Maximum allowed zoom level. */
    maxZoom?: number;
    /** Maximum pitch in degrees (0–85). MapLibre default: 60. */
    maxPitch?: number;
    /** Initial bounds — `fitBounds()` is called after map creation when provided. */
    bounds?: GeoLeafBounds;
    /**
     * Keeps the WebGL framebuffer readable after rendering (`canvas.toDataURL` / `toBlob`).
     * Required by the print plugin for off-screen capture and live canvas preview.
     * Incurs a small memory/perf overhead — enable only when needed.
     * Set automatically when the print plugin is registered; opt-in here for manual activation.
     */
    preserveDrawingBuffer?: boolean;
    /** Forward-compatibility escape hatch for engine-specific options. */
    [key: string]: unknown;
}

// ─── Events ───────────────────────────────────────────────────────────────────

/**
 * Normalised set of map events exposed by `IMapAdapter`.
 *
 * Adapters translate engine-specific event names to these tokens.
 * Additional engine-specific events are not exposed through this interface —
 * use the adapter's native instance via a downcast if necessary.
 */
export type MapEvent =
    | "click"
    | "dblclick"
    | "contextmenu"
    | "moveend"
    | "movestart"
    | "zoomend"
    | "zoomstart"
    | "load"
    | "resize"
    // The view is drawn and nothing is loading or moving — the moment what is rendered
    // can be read (the keyboard entity list rebuilds on it).
    | "idle"
    // The bearing or the pitch changed (the compass shows and hides on them).
    | "rotate"
    | "pitch";
// ⚠️ `"unload"` was removed here: it sat in this contract from the start WITHOUT EXISTING
// in the engine — neither in MapLibre 5 nor 6 (`grep` over both `.d.ts`: no `Map` event of
// that name). It only compiled through v5's catch-all `on(type: string, …)` overload, which
// v6 removes by typing the events. Zero callers in the whole repo. So this is not a
// concession to v6 but the purge of a dead token from the public contract: exposing it
// promised a subscription the adapter could never have honoured.

// ─── Layer & style options ────────────────────────────────────────────────────

/**
 * Common options for GeoJSON and vector layers.
 *
 * The index signature allows adapters to accept engine-specific style
 * overrides from advanced callers without losing type safety on the
 * known properties.
 */
export interface GeoLeafLayerOptions {
    /** Whether the layer is rendered on the map. @default true */
    visible?: boolean;
    /** Layer opacity. Range: 0 (transparent) … 1 (opaque). @default 1 */
    opacity?: number;
    /** Stacking order relative to other layers. Higher = on top. */
    zIndex?: number;
    /** Whether the layer responds to pointer events. @default true */
    interactive?: boolean;
    /**
     * The layer's credit, shown by the engine's attribution control — set on the layer's source
     * by `addGeoJSONLayer`. HTML is cleaned first: inline formatting and links with a safe URL are
     * kept, any other markup becomes text. Ignored when nothing is left to show.
     */
    attribution?: string;
    /**
     * The layer's name for a reader — what a list of the map's layers titles it with, in place
     * of its identifier. Kept by the adapter for a layer added by `addGeoJSONLayer` and read back
     * through `getLayerLabel`; a layer declared by a profile is named by its definition's `label`,
     * which comes first. Plain text, in the language of the interface when it is set: it is not
     * translated afterwards.
     *
     * @since 3.32.0
     */
    label?: string;
    /** Enable MapLibre native Supercluster on this GeoJSON source (Point layers only). */
    cluster?: boolean;
    /** Cluster radius in pixels. @default 50 */
    clusterRadius?: number;
    /** Max zoom at which clusters are generated. @default 14 */
    clusterMaxZoom?: number;
    /**
     * How the layer's clusters are drawn, complete. Absent, they are drawn in the profile's
     * `modules.cluster.style`, or in the built-in style when the profile declares none.
     *
     * @since 3.30.0
     */
    clusterStyle?: ResolvedClusterStyle;
    /**
     * Lowest zoom at which the layer renders — a MapLibre ZOOM LEVEL (0-24), not a scale
     * denominator. Profiles express the constraint as `scaleConfig.minScale` (1:X); the
     * loader converts it with `scaleToZoom(scale, lat)` before it reaches the adapter.
     *
     * Distinct from {@link clusterMaxZoom}, which is a Supercluster threshold on the
     * SOURCE, not a rendering bound on the layer.
     */
    minZoom?: number;
    /** Highest zoom at which the layer renders — a zoom level, see {@link minZoom}. */
    maxZoom?: number;
    /** Forward-compatibility escape hatch for engine-specific options. */
    [key: string]: unknown;
}

/**
 * Vector fill and stroke style options, engine-agnostic.
 *
 * The index signature allows adapters to accept engine-specific style
 * extensions without breaking the contract.
 */
export interface GeoLeafStyleOptions {
    /** Fill colour (CSS colour string). */
    fillColor?: string;
    /** Fill opacity. Range: 0 … 1. */
    fillOpacity?: number;
    /** Stroke colour (CSS colour string). */
    color?: string;
    /** Stroke width in pixels. */
    weight?: number;
    /** Stroke opacity. Range: 0 … 1. */
    opacity?: number;
    /** Stroke dash pattern (SVG `stroke-dasharray` format, e.g. `"5, 10"`). */
    dashArray?: string;
    /** SVG `stroke-linecap` value (`"butt"`, `"round"`, `"square"`). */
    lineCap?: string;
    /** SVG `stroke-linejoin` value (`"miter"`, `"round"`, `"bevel"`). */
    lineJoin?: string;
    /**
     * Proportional symbols drawn over the layer, already resolved on its loaded values. The
     * kernel sets it from a style document's `proportional` block; absent, the layer draws none.
     */
    proportional?: ResolvedProportional;
    /** Forward-compatibility escape hatch for engine-specific options. */
    [key: string]: unknown;
}

/**
 * Proportional symbols, as a style document's `proportional` block declares them: one circle
 * per feature, whose AREA is proportional to a numeric field — the radius grows with the square
 * root of the value, so a value four times as large draws a radius twice as large. A polygon's
 * circle stands on a point inside it; a point's circle stands on the point; lines draw none.
 */
export interface ProportionalDeclaration {
    /** The numeric field the circles size. A feature without a finite positive value draws none. */
    field: string;
    /** Radius, in pixels, of the circle of the largest value. 2 to 80. */
    maxRadius: number;
    /** Smallest radius drawn, in pixels, so a small value stays visible. Default: 0. */
    minRadius?: number;
    /**
     * The value drawn at `maxRadius`. Default: the largest value loaded when the style is
     * applied. Declared, it keeps the same scale whatever the data loaded.
     */
    maxValue?: number;
    /** Hex fill colour of the circles. Default: a neutral blue. */
    fillColor?: string;
    /** Fill opacity, 0 to 1. Default: 0.6, so the shape under it stays readable. */
    fillOpacity?: number;
    /** Hex colour of the circles' outline. Default: white. */
    strokeColor?: string;
    /** Width of the outline, in pixels, 0 to 10. Default: 1. */
    strokeWidth?: number;
    /**
     * The radius of the largest circle per zoom level, so the circles grow as the map is zoomed
     * in and do not cover each other on a small screen at the overall view. Two to eight steps,
     * zooms strictly increasing; between two steps the radius is interpolated linearly, and held
     * beyond the first and the last. Declared, it replaces `maxRadius` on the map and in the
     * legend, which redraws its circles at the end of every zoom. Absent: `maxRadius` at every
     * zoom.
     */
    radiusByZoom?: readonly {
        /** Map zoom of the step, 0 to 24. */
        zoom: number;
        /** Radius, in pixels, of the largest circle at that zoom. 2 to 80. */
        maxRadius: number;
    }[];
}

/** A {@link ProportionalDeclaration} whose `maxValue` is known — declared or computed. */
export interface ResolvedProportional extends ProportionalDeclaration {
    /** The value drawn at `maxRadius`. */
    maxValue: number;
}

/** One step of a {@link ClusterStyle}: the look of a cluster from a number of points on. */
export interface ClusterStep {
    /** Number of points from which the step applies. The first step starts at 0. */
    from: number;
    /** Hex colour of the disc. */
    fillColor: string;
    /** Radius of the disc, in pixels, 2 to 80. The outline adds its own width around it. */
    radius: number;
    /** Hex colour of the outline on this step. Default: the style's `color`. */
    color?: string;
}

/** The number a cluster carries. Same keys as a layer's labels. */
export interface ClusterLabelStyle {
    /** Hex colour of the number. Default: `#333333`. */
    color?: string;
    /** `sizePt`: size in points, 1 to 72. Default: 9, which is 12 px. */
    font?: { sizePt?: number };
    /** Halo around the number: off by default. `sizePx`: its width, 0 to 10. */
    buffer?: { enabled?: boolean; color?: string; sizePx?: number };
}

/**
 * How clusters are drawn, as a profile declares it: `modules.cluster.style`, and a layer's
 * `clustering.style`, which overrides it key by key. `steps` is replaced as a whole.
 */
export interface ClusterStyle {
    /** The look by number of points, in increasing `from`. */
    steps?: ClusterStep[];
    /** Opacity of the disc, 0 to 1. Default: 1. */
    fillOpacity?: number;
    /** Blur of the disc and its outline, 0 to 1. Default: 0. */
    blur?: number;
    /** Hex colour of the outline. Default: white. */
    color?: string;
    /** Width of the outline, in pixels, 0 to 30. Default: 2. */
    weight?: number;
    /** Opacity of the outline, 0 to 1. Default: 1. */
    opacity?: number;
    /** The number drawn on the cluster. */
    label?: ClusterLabelStyle;
}

/** A {@link ClusterStyle} whose every key is known. */
export interface ResolvedClusterStyle extends Required<ClusterStyle> {
    /** The number drawn on the cluster. */
    label: {
        color: string;
        font: { sizePt: number };
        buffer: { enabled: boolean; color: string; sizePx: number };
    };
}

// ─── Marker & popup options ───────────────────────────────────────────────────

/**
 * Options for creating a map marker.
 *
 * **Security note on `icon`:** The `icon` field must be a static, hardcoded
 * SVG string authored by the module developer. Never assign content that
 * originates from user input, network responses, or profile data — doing so
 * creates an XSS vector via SVG injection.
 */
export interface GeoLeafMarkerOptions {
    /** Accessible title for the marker (tooltip / screen reader). */
    title?: string;
    /** Alt text for the marker icon image. */
    alt?: string;
    /** Marker opacity. Range: 0 … 1. @default 1 */
    opacity?: number;
    /** Whether the marker can be repositioned by the user. @default false */
    draggable?: boolean;
    /**
     * SVG icon string.
     * @security Must be a static hardcoded string — never from external or user input.
     */
    icon?: string;
    /** Icon size in pixels as `[width, height]`. */
    iconSize?: readonly [number, number];
    /** Pixel offset from the icon top-left corner to the geographic anchor point. */
    iconAnchor?: readonly [number, number];
    /**
     * CSS class(es) applied to the marker element (space-separated). Use this
     * instead of inline styles so the marker can be themed via a stylesheet
     * under a strict CSP (`style-src` without `'unsafe-inline'`, roadmap B.5).
     */
    className?: string;
    /**
     * Rotation of the marker icon, in degrees clockwise. Interpreted against
     * {@link GeoLeafMarkerOptions.rotationAlignment}.
     */
    rotation?: number;
    /**
     * What the rotation is measured against.
     *
     * 🛑 `"map"` is the one that matters, and it buys something no caller can reproduce
     * cheaply: the engine RE-APPLIES `rotation − mapBearing` on every rendered frame. A caller
     * computing that angle itself, once per position fix, freezes the icon while the map is
     * still turning — through a 90° corner it points 90° wrong for the whole turn, which is
     * precisely when someone is looking at it. `"viewport"` pins the icon to the screen.
     */
    rotationAlignment?: "map" | "viewport" | "auto";
    /**
     * What the marker is aligned against when the map is TILTED.
     *
     * `"map"` lays the icon flat on the ground, foreshortened with it — a position marker that
     * reads as a thing ON the map rather than a sticker on the screen. `"viewport"` keeps it
     * facing the screen. Decided at creation, like {@link GeoLeafMarkerOptions.rotationAlignment}.
     *
     * @since 3.23.0
     */
    pitchAlignment?: "map" | "viewport" | "auto";
    /** Forward-compatibility escape hatch for engine-specific options. */
    [key: string]: unknown;
}

/**
 * Options controlling popup behaviour and dimensions.
 */
export interface GeoLeafPopupOptions {
    /** Maximum popup width in pixels. */
    maxWidth?: number;
    /** Minimum popup width in pixels. */
    minWidth?: number;
    /** Maximum popup height in pixels (enables internal scrolling). */
    maxHeight?: number;
    /** Close the popup when the map is clicked. @default true */
    closeOnClick?: boolean;
    /** Pan the map to keep the popup fully visible. @default true */
    autoPan?: boolean;
    /** Additional CSS class name(s) applied to the popup element. */
    className?: string;
}

// ─── Controls ─────────────────────────────────────────────────────────────────

/**
 * Cardinal corner position for map controls.
 */
export type GeoLeafControlPosition = "topleft" | "topright" | "bottomleft" | "bottomright";

/**
 * Handle returned by `IMapAdapter.addControl()`.
 * Callers use it to later remove the control via `IMapAdapter.removeControl()`.
 */
export interface GeoLeafControl {
    /** Corner where the control is anchored. */
    readonly position: GeoLeafControlPosition;
    /**
     * Removes the control from the map.
     * Equivalent to calling `IMapAdapter.removeControl(this)`.
     */
    remove(): void;
}

// ─── Layer data diff ──────────────────────────────────────────────────────────

/**
 * One property assignment inside a {@link LayerFeatureDiff}.
 *
 * A list of key/value pairs rather than an object, because the order in which a
 * feature's properties are applied is part of the diff's meaning: `removeProperties`
 * runs first, then these, and a key appearing twice resolves to its last entry.
 */
export interface LayerFeaturePropertyEntry {
    readonly key: string;
    readonly value: unknown;
}

/** A change to ONE already-present feature, addressed by its stable id. */
export interface LayerFeatureDiff {
    /** Stable feature id — the same id space `setFeatureState` targets. */
    readonly id: string | number;
    /** Replacement geometry, when the feature moved or was reshaped. */
    readonly newGeometry?: GeoJSON.Geometry;
    /** Drops every property before the additions below are applied. */
    readonly removeAllProperties?: boolean;
    /** Property keys to drop. */
    readonly removeProperties?: readonly string[];
    /** Properties to set or overwrite. */
    readonly addOrUpdateProperties?: readonly LayerFeaturePropertyEntry[];
}

/**
 * A change to a layer's features, expressed as what MOVED rather than as the
 * resulting collection — the input of {@link IMapAdapter.applyDataDiff}.
 *
 * **Applied in the order `removeAll` → `remove` → `add` → `update`.** The order is
 * part of the contract, not an implementation detail: it is what lets a single diff
 * express an id change (`remove` the old, `add` the new) and what makes an `update`
 * on a feature added by the same diff meaningful.
 *
 * 🛑 **Every feature named here must carry a UNIQUE, RESOLVABLE id** — an engine
 * addresses a feature by id and by nothing else. A diff naming a feature the layer
 * cannot identify is not an error the caller will be told about; it is a feature
 * silently skipped. Deciding eligibility BEFORE building a diff is therefore the
 * caller's job, and `GeoJSONCore` is where that decision lives.
 *
 * ⚠️ **Declared here rather than imported from the engine, deliberately.** A
 * type-only import of MapLibre's own diff type is permitted by the lint rules
 * (`allowTypeImports`), so this is not a rule being obeyed — it is ADR-01 one level
 * up. `IMapAdapter` is the seam that makes the engine replaceable; typing one of its
 * parameters with an engine type would make the SHAPE of the seam depend on that
 * engine's `.d.ts`, and would oblige any second adapter to satisfy MapLibre's type.
 * The translation belongs in the adapter, which is the only place that knows an
 * engine at all.
 */
export interface LayerDataDiff {
    /** Removes every feature. Mutually exclusive in practice with the fields below. */
    readonly removeAll?: boolean;
    /** Ids of features to remove. */
    readonly remove?: readonly (string | number)[];
    /** Whole features to add. */
    readonly add?: readonly GeoJSON.Feature[];
    /** In-place changes to features already present. */
    readonly update?: readonly LayerFeatureDiff[];
}

/**
 * Engine layers and sources placed on the map OUTSIDE the adapter — by a capability or a plugin
 * that talks to the engine directly — as declared through `IMapAdapter.declareOwnedStyleIds()`,
 * so that a basemap switch replacing the style carries them.
 */
export interface DeclaredStyleIds {
    /** Layer ids to carry. They keep the order they have in the live style, above the basemap. */
    readonly layerIds?: readonly string[];
    /**
     * Source ids to carry with them. A source a carried layer reads is carried anyway; declaring
     * it says so outright.
     */
    readonly sourceIds?: readonly string[];
}

/**
 * Handle on a marker previously created through `IMapAdapter.createMarker()`,
 * returned by `IMapAdapter.getMarkerHandle()`.
 *
 * Deliberately narrow: id-based management stays the rule, and this handle exists
 * only for the interactions the id-based surface cannot express — reading a marker's
 * live position after the user has dragged it, and subscribing to its own events.
 * It is typed rather than opaque so callers need no cast; keep it minimal, and add a
 * member only when a real consumer needs one.
 */
export interface GeoLeafMarkerHandle {
    /** Current position of the marker, which drag interactions move away from its initial one. */
    getLngLat(): GeoLeafLatLng;
    /** Subscribes to a native marker event (e.g. `"dragend"`). */
    on(event: string, callback: () => void): void;
}

// ─── Rendered entities (keyboard access to the map) ──────────────────────────

/**
 * One entity the engine currently draws in the viewport, as listed by
 * `IMapAdapter.queryRenderedEntities`.
 *
 * Two kinds, because a clustered layer draws bubbles in place of the points they
 * stand for: a `"feature"` is a real entity of a GeoLeaf layer; a `"cluster"` is a
 * bubble, whose members are reached by zooming in
 * (`IMapAdapter.getClusterExpansionZoom`).
 *
 * The list reflects what is DRAWN: a layer's active filter, its zoom range and its
 * visibility are already applied by the engine, so no caller re-applies them.
 */
export type GeoLeafRenderedEntity =
    | {
          /** A real entity of a GeoLeaf layer. */
          kind: "feature";
          /** The GeoLeaf layer id (not the engine's sub-layer id). */
          layerId: string;
          /** `feature.id`, else `properties.id`, else `null` — the same rule as a click. */
          featureId: string | number | null;
          /** The entity's properties, as drawn. */
          properties: Record<string, unknown>;
          /**
           * A representative point of the entity: the point itself, or the first vertex of
           * a line or polygon as drawn in the viewport. Used to centre a keyboard pointer,
           * never as the entity's true geometry.
           */
          lngLat: GeoLeafLatLng;
      }
    | {
          /** A cluster bubble standing for several entities. */
          kind: "cluster";
          /** The GeoLeaf layer id the bubble belongs to. */
          layerId: string;
          /** The engine's cluster id, passed back to `getClusterExpansionZoom`. */
          clusterId: number;
          /** How many entities the bubble stands for. */
          count: number;
          /** The bubble's position. */
          lngLat: GeoLeafLatLng;
      };
