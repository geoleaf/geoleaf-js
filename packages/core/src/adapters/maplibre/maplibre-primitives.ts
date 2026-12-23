/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Shared helpers for the MapLibre adapter.
 * Extracted to keep maplibre-adapter.ts under the 700-line limit.
 */

import type {
    GeoLeafLatLng,
    GeoLeafBounds,
    GeoLeafControlPosition,
} from "../../contracts/map-adapter.contract.ts";
import type {
    MaplibreMap,
    MaplibreLayerSpec,
    MaplibreFilter,
    LngLatBounds,
} from "./maplibre-adapter-types.js";

// ─── Paint helpers ────────────────────────────────────────────────────────────

/**
 * Applies one paint property to a layer, from a dynamically-built paint record.
 *
 * MapLibre 6 types `setPaintProperty`'s second parameter as `keyof AllPaintProperties`
 * instead of the v5 `string`. Every caller here iterates `Object.entries()` over a
 * `Record<string, unknown>` produced by the style converters (`toFillPaint`,
 * `styleRulesToPaint`, …), whose keys come from PROFILE JSON at runtime — a nominal
 * key type cannot describe them, and no amount of typing upstream would, since the
 * profile is data and not code.
 *
 * The cast therefore lives HERE, once, rather than at each call site: a single named
 * seam that says why it exists beats two silent `as never` scattered in loops. MapLibre
 * itself validates the property name and warns on an unknown one — this narrows the
 * type, it does not bypass a check.
 */
export function setPaintAt(map: MaplibreMap, layerId: string, prop: string, value: unknown): void {
    (map.setPaintProperty as (id: string, p: string, v: unknown) => void)(layerId, prop, value);
}

/**
 * Writes every LAYOUT property of `layout` onto a live layer — `line-cap` and `line-join` of a
 * restyled line, which the paint cannot carry.
 *
 * @param map - The MapLibre map.
 * @param layerId - The sub-layer.
 * @param layout - The layout properties to write.
 */
export function setLayoutAt(map: MaplibreMap, layerId: string, layout: LineLayout): void {
    for (const [prop, value] of Object.entries(layout)) {
        (map.setLayoutProperty as (id: string, p: string, v: unknown) => void)(
            layerId,
            prop,
            value
        );
    }
}

// ─── Coordinate helpers ───────────────────────────────────────────────────────

/** Converts a GeoLeafLatLng to a MapLibre [lng, lat] tuple. */
export function toMapLibreLngLat(ll: GeoLeafLatLng): [number, number] {
    return [ll.lng, ll.lat];
}

/** Converts a MapLibre {lng, lat} result to a GeoLeafLatLng value object. */
export function fromMapLibreLngLat(ll: { lng: number; lat: number }): GeoLeafLatLng {
    return { lat: ll.lat, lng: ll.lng };
}

/**
 * Converts a GeoLeafBounds to MapLibre LngLatBoundsLike [[w,s],[e,n]].
 * Note the order: MapLibre expects [lng, lat] (longitude first, then latitude).
 */
export function toMapLibreBounds(b: GeoLeafBounds): [[number, number], [number, number]] {
    return [
        [b.west, b.south],
        [b.east, b.north],
    ];
}

/**
 * Widest longitude span handed to the engine as a navigation limit: a full turn, less 1e-6°
 * (about 0.1 m at the equator).
 */
const MAX_BOUNDS_LNG_SPAN = 360 - 1e-6;

/**
 * Converts a GeoLeafBounds to the `maxBounds` the map is constructed with.
 *
 * 🛑 MapLibre 6 THROWS in its constructor on a limit spanning exactly 360° of longitude
 * (`[[-180, s], [180, n]]`): "Cannot read properties of null (reading '0')", raised from the
 * resize that constrains the camera — whatever the centre, the zoom or the latitudes. The map
 * is then never created and the boot fails. That is the very box a near-world `map.bounds`
 * under `positionFixed` yields once `padBounds` (`kernel/map/map-container.ts`) clamps it to
 * ±180°. A span at or above a full turn already allows every longitude, so it is handed over
 * as `[-180, -180 + MAX_BOUNDS_LNG_SPAN]`: the latitudes still bound the navigation, and the
 * unreachable sliver is under a metre wide. A span over 360° does not throw, but the engine
 * then moved the centre onto the antimeridian where it was measured: it is narrowed the same
 * way.
 *
 * @param b - The navigation limit, as GeoLeaf declares it.
 * @returns MapLibre `[[west, south], [east, north]]`, its longitude span below 360°.
 * @example
 * toMapLibreMaxBounds({ south: -85, west: -180, north: 85, east: 180 });
 * // → [[-180, -85], [179.999999, 85]]
 */
export function toMapLibreMaxBounds(b: GeoLeafBounds): [[number, number], [number, number]] {
    const box = toMapLibreBounds(b);
    if (box[1][0] - box[0][0] < 360) return box;
    return [
        [-180, b.south],
        [-180 + MAX_BOUNDS_LNG_SPAN, b.north],
    ];
}

/** Converts a MapLibre LngLatBounds to a GeoLeafBounds object. */
export function fromMapLibreBounds(b: LngLatBounds): GeoLeafBounds {
    const sw = b.getSouthWest();
    const ne = b.getNorthEast();
    return { south: sw.lat, west: sw.lng, north: ne.lat, east: ne.lng };
}

// ─── Control position mapping ─────────────────────────────────────────────────

/** Maps GeoLeaf control positions to MapLibre position strings. */
export const POSITION_MAP: Record<GeoLeafControlPosition, string> = {
    topleft: "top-left",
    topright: "top-right",
    bottomleft: "bottom-left",
    bottomright: "bottom-right",
};

// ─── Security constants ───────────────────────────────────────────────────────

/** @security SVG-only tag whitelist for marker icon sanitisation. */
export const SVG_ALLOWED_TAGS = [
    "svg",
    "path",
    "circle",
    "rect",
    "g",
    "use",
    "line",
    "polygon",
    "polyline",
    "ellipse",
    "defs",
    "clipPath",
];

// ─── GeoJSON helpers ──────────────────────────────────────────────────────────

import { toSubLayerId } from "./maplibre-layer-registry.js";
import type { SubLayerType } from "./maplibre-layer-registry.js";

import {
    toFillPaint,
    toFillExtrusionPaint,
    toLinePaint,
    toCirclePaint,
    toCasingPaint,
    toCasingLayout,
    toLineLayout,
    toHitPaint,
    HIT_LAYOUT,
    collectHatchPatterns,
    styleRulesToPaint,
    hideProportionalPoints,
    type CasingConfig,
    type LineLayout,
} from "./maplibre-style-converter.js";
import type { ResolvedProportional } from "../../contracts/map-adapter.types.js";
import { applyPendingBadgePaint, applyPendingLineBadgePaint } from "./maplibre-sync-badge.js";
import { applyCircleSelectionPaint, applyLineSelectionPaint } from "./maplibre-selection-paint.js";
import { applyTaxonomyMarkerPaint, resolveIconSize } from "./maplibre-taxonomy-paint.js";
import { registerHatchPattern } from "./maplibre-hatch-patterns.js";
import type { GeoJSONStyleRule } from "../../kernel/geojson/geojson-types.js";
import { geometryKindToGeoJSONTypes } from "../../kernel/config/layer-geometry.js";

/**
 * What a source of unknown content is assumed to hold.
 *
 * A layer whose data ships empty and is written at runtime says nothing about its geometry,
 * so every sub-layer is built. That over-rendering is HARMLESS — and only harmless — because
 * each sub-layer carries its own geometry guard: see {@link geometryGuard}.
 *
 * ⚠️ Narrowing this would no longer DROP what a later write needs — a write now completes the
 * sub-layers of a family the layer lacks (`growGeoJSONLayer`) — but it would move the cost
 * from creation to the first write, and lose the one case growth does not cover: a clustered
 * source, which is never grown.
 */
const _UNKNOWN_GEOMETRY = ["Point", "LineString", "Polygon"] as const;

/**
 * Reads the geometry types actually present in the data.
 *
 * Unlike {@link detectGeometryTypes}, it answers an EMPTY set when the data shows none — no
 * feature, or features without a geometry — instead of assuming the three families. A caller
 * that must tell "shows nothing" from "shows everything" reads this one.
 *
 * @param data - The GeoJSON to scan: a collection, or a single feature.
 * @returns The geometry types found. Empty when there are none.
 */
export function scanGeometryTypes(data: unknown): Set<string> {
    const types = new Set<string>();
    const d = data as
        | {
              type?: string;
              features?: { geometry?: { type?: string } }[];
              geometry?: { type?: string };
          }
        | null
        | undefined;
    if (d?.type === "FeatureCollection" && Array.isArray(d.features)) {
        for (const f of d.features) {
            if (f?.geometry?.type) types.add(f.geometry.type);
        }
    } else if (d?.type === "Feature" && d.geometry?.type) {
        types.add(d.geometry.type);
    }
    return types;
}

/**
 * Resolves the geometry-type set a layer's sub-layers are built for: what the data shows,
 * UNION what the config declares.
 *
 * 🛑 A declared kind ADDS, it never restricts — and this is not a convenience. A profile
 * declares ONE lowercase kind, which is the layer's SEMANTIC kind (the legend, the editor's
 * dropdown and the theme applier all read the same field). A layer whose kind is narrower
 * than its content — a computed itinerary is a `polyline` that also carries its stops —
 * would lose the sub-layers a restrictive reading leaves out until its first write showed
 * them (`growGeoJSONLayer` completes a layer then) — and for good when the layer ships its
 * data and is never written again.
 *
 * 🛑 Corollary, and it is the half that is easy to get wrong: **only the DATA may say
 * "unknown".** The three-type fallback is keyed on an empty SCAN, never on the absence of a
 * declaration — otherwise declaring `polyline` on a layer that ships empty would narrow it
 * to lines alone, which is precisely how the itinerary's stops would stop being drawn. The
 * declaration's whole effect is to guarantee a sub-layer for what the boot data cannot show.
 *
 * ⚠️ This function accepted GeoJSON names ONLY until 27/08/2026, while the profile schema
 * allows nothing but the lowercase vocabulary — so no profile ever reached it. Both
 * vocabularies are now understood, in {@link geometryKindToGeoJSONTypes}.
 *
 * @param data - The layer's GeoJSON, possibly empty.
 * @param declared - The config-declared kind, in either vocabulary. A list is accepted.
 * @returns The geometry types to build sub-layers for. Never empty.
 */
export function resolveGeometryTypes(data: unknown, declared: unknown): Set<string> {
    const types = scanGeometryTypes(data);
    if (types.size === 0) for (const t of _UNKNOWN_GEOMETRY) types.add(t);
    for (const t of geometryKindToGeoJSONTypes(declared)) types.add(t);
    return types;
}

/**
 * Scans GeoJSON data and returns the set of geometry types present.
 *
 * @param data - The GeoJSON to scan.
 * @returns The types found, or {@link _UNKNOWN_GEOMETRY} when the data shows none.
 */
export function detectGeometryTypes(data: unknown): Set<string> {
    return resolveGeometryTypes(data, undefined);
}

/** Returns `beforeId` if the layer exists, otherwise `undefined`. */
export function safeBeforeId(map: MaplibreMap, beforeId: string): string | undefined {
    return map.getLayer(beforeId) ? beforeId : undefined;
}

interface AddSubLayersOptions {
    styleRules?: GeoJSONStyleRule[];
    /** The layer's proportional symbols: a point that wears a circle draws no symbol of its own. */
    proportional?: ResolvedProportional;
    minZoom?: number;
    maxZoom?: number;
    showIconsOnMap?: boolean;
    /** Config-driven geometry override (e.g. "fill-extrusion"). */
    configGeometry?: string;
    /**
     * Where each sub-layer goes, when one `beforeId` for all is not enough: a layer that
     * GROWS inserts each new sub-layer at its own place among those it already has.
     */
    placeBefore?: (type: SubLayerType) => string | undefined;
    /**
     * Pixels on each side of a line's axis that a click or a hover still lands on it: a
     * transparent `hit` sub-layer, `2 × lineHitTolerance` wide, is drawn under the line.
     * Absent or `0`: no band — the layers a capability draws for itself get none.
     */
    lineHitTolerance?: number;
}

/** Shared rendering context passed to the per-geometry sub-layer builders. */
interface SubLayerCtx {
    map: MaplibreMap;
    id: string;
    sourceId: string;
    flat: Record<string, unknown>;
    layoutBase: Record<string, string>;
    beforeId: string | undefined;
    zoomProps: Record<string, number>;
    // Present carrying `undefined`, like `beforeId` above — not `options?:`: the only
    // constructor of this context (`addSubLayers`) always sets it; the value may be empty
    // but the key never is. Internal interface, not exported.
    options: AddSubLayersOptions | undefined;
    /** The layer holds lines proper — not only polygon outlines: it may get a hit band. */
    lines: boolean;
}

/**
 * Builds the `minzoom`/`maxzoom` props applied to every sub-layer of a layer.
 *
 * Shared with the cluster builder so it posts the SAME bounds: it was the only builder
 * without them, which left cluster circles rendering outside their layer's zoom range.
 */
export function buildZoomProps(options?: {
    minZoom?: number;
    maxZoom?: number;
}): Record<string, number> {
    const zoomProps: Record<string, number> = {};
    if (typeof options?.minZoom === "number") zoomProps.minzoom = options.minZoom;
    if (typeof options?.maxZoom === "number") zoomProps.maxzoom = options.maxZoom;
    return zoomProps;
}

/**
 * Applies a zoom range to each sub-layer that exists on the map.
 *
 * `null` clears a bound: MapLibre wants numbers, and its own defaults for an unbounded
 * layer are exactly [0 ; 24] — so they ARE "no bound".
 */
export function applyLayerZoomRange(
    map: MaplibreMap,
    subLayerIds: string[],
    minZoom: number | null,
    maxZoom: number | null
): void {
    for (const subId of subLayerIds) {
        if (map.getLayer(subId)) map.setLayerZoomRange(subId, minZoom ?? 0, maxZoom ?? 24);
    }
}

/**
 * GeoJSON geometry types each sub-layer family is allowed to paint.
 *
 * 🛑 MapLibre checks NO geometry type when it populates a bucket. `FillBucket` triangulates
 * whatever rings it is handed — a `LineString` included, which it closes into a filled polygon —
 * and `CircleBucket` walks every point of every ring, so a line contributes one circle per
 * vertex. A source carrying more than one geometry kind, or one that ships EMPTY and is written
 * at runtime, therefore renders each of its features in every sub-layer it owns. The filter is
 * what confines a sub-layer to the geometry it was built for.
 *
 * `Multi*` names are listed although a bucket only ever sees the singular form (the tile encoder
 * collapses them): `queryRenderedFeatures` re-evaluates the same filter against raw GeoJSON,
 * where the multi names DO appear, and a picker that disagrees with the renderer is worse than
 * no picker.
 */
const _GUARDED_GEOMETRY: Readonly<Partial<Record<SubLayerType, readonly string[]>>> = {
    fill: ["Polygon", "MultiPolygon"],
    "fill-extrusion": ["Polygon", "MultiPolygon"],
    // Lines also draw polygon OUTLINES — the same widening the geometry test below applies.
    line: ["LineString", "MultiLineString", "Polygon", "MultiPolygon"],
    casing: ["LineString", "MultiLineString", "Polygon", "MultiPolygon"],
    // Lines ONLY: the inside of a polygon is clicked through its fill, and a band along its
    // outline would widen the polygon outwards.
    hit: ["LineString", "MultiLineString"],
    circle: ["Point", "MultiPoint"],
    symbol: ["Point", "MultiPoint"],
};

/**
 * The geometry filter a sub-layer must carry, or `null` when it needs none.
 *
 * `clusters` / `cluster-count` answer `null`: a clustered source is point-only by construction,
 * and the `point_count` filters are the ones that matter there.
 *
 * ⚠️ NOT exported, and it should stay that way: a builder outside this module that composes a
 * guard takes it through {@link withGeometryGuard}, together with whatever filter the sub-layer
 * needs. Exporting the bare guard would offer the wrong door.
 *
 * @param type - The sub-layer family.
 * @returns A MapLibre filter expression, or `null`.
 */
function geometryGuard(type: SubLayerType): MaplibreFilter | null {
    const allowed = _GUARDED_GEOMETRY[type];
    return allowed
        ? (["match", ["geometry-type"], [...allowed], true, false] as MaplibreFilter)
        : null;
}

/**
 * Combines a sub-layer's geometry guard with a caller-supplied filter.
 *
 * ⚠️ A builder that composes a guard with a filter of its own goes through this — the icon
 * sub-layer, the cluster patch (`maplibre-layer-builders.ts`); the cluster bubbles need no guard
 * and set their filter as it is. A filter set LATER does not come here:
 * `MaplibreAdapter.setLayerFilter` composes the caller's with the filter the sub-layer was
 * built with, read back from the engine, so the guard comes along with the rest of it.
 *
 * @param type - The sub-layer family.
 * @param filter - The caller's filter, or `null` / `undefined` for none.
 * @returns The composed filter, one of the two alone, or `null` when neither exists.
 */
export function withGeometryGuard(type: SubLayerType, filter: unknown): MaplibreFilter | null {
    const guard = geometryGuard(type);
    if (filter === null || filter === undefined) return guard;
    if (!guard) return filter as MaplibreFilter;
    // Built as `unknown[]` on purpose. MapLibre's filter type is a union of an expression
    // form and a legacy form, and an `["all", …]` whose members straddle the two fits
    // neither branch — although MapLibre itself evaluates exactly that. Every branch of
    // the union IS an array, so `unknown[]` overlaps it and ONE conversion suffices; the
    // inline literal needed two, and an assertion must never be born as debt.
    const composed: unknown[] = ["all", guard, filter];
    return composed as MaplibreFilter;
}

/** Creates fill/line/circle sub-layers for detected geometry types. */
export function addSubLayers(
    map: MaplibreMap,
    id: string,
    sourceId: string,
    geomTypes: Set<string>,
    flat: Record<string, unknown>,
    layoutBase: Record<string, string>,
    beforeId: string | undefined,
    options?: AddSubLayersOptions
): SubLayerType[] {
    const has = (...t: string[]) => t.some((v) => geomTypes.has(v));
    const cfgGeom = options?.configGeometry?.toLowerCase();

    // Zoom constraints applied to every sub-layer
    const zoomProps = buildZoomProps(options);

    const ctx: SubLayerCtx = {
        map,
        id,
        sourceId,
        flat,
        layoutBase,
        beforeId,
        zoomProps,
        options,
        lines: has("LineString", "MultiLineString"),
    };
    const created: SubLayerType[] = [];

    if (has("Polygon", "MultiPolygon")) {
        created.push(..._addPolygonSubLayers(ctx, cfgGeom));
    }
    if (
        has("LineString", "MultiLineString", "Polygon", "MultiPolygon") &&
        cfgGeom !== "fill-extrusion"
    ) {
        created.push(..._addLineSubLayers(ctx));
    }
    if (has("Point", "MultiPoint")) {
        created.push(..._addPointSubLayers(ctx));
    }
    return created;
}

/**
 * Adds one sub-layer, unless the layer already has it, and says whether it did.
 *
 * Every builder below goes through here rather than calling `map.addLayer` itself, because
 * the same builders serve two moments: a layer's creation, where nothing exists yet, and its
 * GROWTH — a layer that receives a geometry it has no sub-layer for (`growGeoJSONLayer`).
 * Growing a layer that draws lines with a polygon needs the fill and not a second line, and
 * MapLibre throws on an id it already holds.
 *
 * @param ctx - The rendering context of the layer being built.
 * @param type - The sub-layer family, which names its id and its place in the stack.
 * @param spec - The MapLibre layer to add.
 * @returns `true` when the sub-layer was added, `false` when it already existed.
 */
function _place(ctx: SubLayerCtx, type: SubLayerType, spec: MaplibreLayerSpec): boolean {
    if (ctx.map.getLayer(spec.id)) return false;
    const placeBefore = ctx.options?.placeBefore;
    ctx.map.addLayer(spec, placeBefore ? placeBefore(type) : ctx.beforeId);
    return true;
}

/** Adds the fill (or fill-extrusion) sub-layer for polygon geometries. */
function _addPolygonSubLayers(ctx: SubLayerCtx, cfgGeom: string | undefined): SubLayerType[] {
    const { map, id, sourceId, flat, layoutBase, zoomProps, options } = ctx;
    if (cfgGeom === "fill-extrusion") {
        // fill-extrusion: extruded 3D polygons. Rules colour the volumes as they colour a fill:
        // without them, every building of a style keyed on a class drew in the base colour.
        const extPaint = options?.styleRules?.length
            ? styleRulesToPaint(options.styleRules, flat, "fill-extrusion", id)
            : toFillExtrusionPaint(flat);
        const placedExtrusion = _place(ctx, "fill-extrusion", {
            id: toSubLayerId(id, "fill-extrusion"),
            type: "fill-extrusion",
            source: sourceId,
            filter: geometryGuard("fill-extrusion"),
            paint: extPaint,
            layout: { ...layoutBase },
            ...zoomProps,
        } as MaplibreLayerSpec);
        return placedExtrusion ? ["fill-extrusion"] : [];
    }
    // Register hatch patterns before creating the fill layer
    const hatchPatterns = collectHatchPatterns(flat, options?.styleRules, id);
    for (const { patternId, hatchConfig } of hatchPatterns) {
        registerHatchPattern(map, patternId, hatchConfig);
    }

    const fillPaint = options?.styleRules?.length
        ? styleRulesToPaint(options.styleRules, flat, "fill", id)
        : toFillPaint(flat, id);

    const placedFill = _place(ctx, "fill", {
        id: toSubLayerId(id, "fill"),
        type: "fill",
        source: sourceId,
        filter: geometryGuard("fill"),
        paint: fillPaint,
        layout: { ...layoutBase },
        ...zoomProps,
    } as MaplibreLayerSpec);
    return placedFill ? ["fill"] : [];
}

/** Adds the optional casing + main line sub-layers for line/polygon outlines. */
function _addLineSubLayers(ctx: SubLayerCtx): SubLayerType[] {
    const { id, sourceId, flat, layoutBase, zoomProps, options } = ctx;
    const created: SubLayerType[] = [];

    // Casing: thicker line behind the main stroke for outline effect
    const casing = flat.casing as CasingConfig | undefined;
    if (casing?.enabled) {
        const mainWeight = typeof flat.weight === "number" ? flat.weight : 1;
        const placedCasing = _place(ctx, "casing", {
            id: toSubLayerId(id, "casing"),
            type: "line",
            source: sourceId,
            filter: geometryGuard("casing"),
            paint: toCasingPaint(casing, mainWeight),
            layout: { ...layoutBase, ...toCasingLayout(casing) },
            ...zoomProps,
        } as MaplibreLayerSpec);
        if (placedCasing) created.push("casing");
    }

    // Between the casing and the line: sub-layers sharing one `beforeId` stack in the order
    // they are added, so the band must come before the line to be drawn under it.
    if (ctx.lines) created.push(..._addHitSubLayer(ctx));

    const linePaint = (
        options?.styleRules?.length
            ? styleRulesToPaint(options.styleRules, flat, "line")
            : toLinePaint(flat)
    ) as Record<string, unknown>;
    // The pending-sync badge first, then the selection around it — the order of the circle.
    applyPendingLineBadgePaint(linePaint);
    // The `selected` feature-state, set by `GeoLeaf.Layers.focus` (maplibre-selection-paint.ts).
    applyLineSelectionPaint(linePaint);
    const placedLine = _place(ctx, "line", {
        id: toSubLayerId(id, "line"),
        type: "line",
        source: sourceId,
        filter: geometryGuard("line"),
        paint: linePaint,
        layout: { ...layoutBase, ...toLineLayout(flat) },
        ...zoomProps,
    } as MaplibreLayerSpec);
    if (placedLine) created.push("line");
    return created;
}

/**
 * Adds the hit band of a line layer: a transparent `line`, `2 × lineHitTolerance` wide, drawn
 * right UNDER the line — between `casing` and `line`, at a creation as at a growth.
 *
 * Under it, so that what is drawn above — another layer's point, a polygon, this layer's own
 * points — keeps the click it touches: the band only answers where nothing interactive is
 * drawn above it. Same source, and every filter the layer will carry, so the feature a gesture
 * reports is the line's: same `id`, same `properties`.
 *
 * No band without a tolerance: a layer a capability draws for itself, which is handed none,
 * and a layer whose tolerance is `0`, are exactly what they were before the band existed.
 */
function _addHitSubLayer(ctx: SubLayerCtx): SubLayerType[] {
    const tolerance = ctx.options?.lineHitTolerance;
    if (typeof tolerance !== "number" || !(tolerance > 0)) return [];
    const { id, sourceId, layoutBase, zoomProps } = ctx;
    const placed = _place(ctx, "hit", {
        id: toSubLayerId(id, "hit"),
        type: "line",
        source: sourceId,
        filter: geometryGuard("hit"),
        paint: toHitPaint(tolerance),
        layout: { ...layoutBase, ...HIT_LAYOUT },
        ...zoomProps,
    } as MaplibreLayerSpec);
    return placed ? ["hit"] : [];
}

/**
 * Adds the circle (and optional icon symbol) sub-layers for point geometries.
 *
 * ⚠️ **Points are circles, and `style.shape` does not change that** (backlog B.20).
 * The key exists in the style schema but is **inert — nothing reads it here** — and is
 * now restricted to `"circle"` by the schema, because it used to advertise `"square"`
 * while the engine never rendered one. MapLibre's `circle` layer draws circles only;
 * a square needs a whole second render path: a `symbol` layer over a generated SDF
 * icon, with `radius`→`icon-size`, `fillColor`→`icon-color` and the stroke emulated by
 * a halo (which does not look like a bordered circle).
 *
 * The expensive part is not the shape, it is everything wired onto the circle paint
 * below and which a second path would silently lose: `styleRules` expressions,
 * {@link applyTaxonomyMarkerPaint} and {@link applyPendingBadgePaint}. Plus
 * `kernel/geojson/feature-interaction.ts` selects the sub-layers that carry **both**
 * interaction gestures — click and hover — through `_interactionSubLayerIds`, which lists
 * the families by suffix (`-circle` and `-symbol` for points); a square drawn by a sub-layer
 * of another suffix would receive neither gesture until declared there.
 *
 * Treat it as a feature with its own CDC, not as a style option to slot in.
 */
function _addPointSubLayers(ctx: SubLayerCtx): SubLayerType[] {
    const { id, sourceId, flat, layoutBase, zoomProps, options } = ctx;
    const created: SubLayerType[] = [];

    const circlePaint = options?.styleRules?.length
        ? styleRulesToPaint(options.styleRules, flat, "circle")
        : toCirclePaint(flat);

    // ⚠ Order matters, and the two steps are not commutative.
    // 1. Taxonomy replaces the DEFAULT branch of the circle paint with its marker
    //    expression — the layer's own style rules keep their branches and keep
    //    winning. No-op when no taxonomy is bound to this layer.
    applyTaxonomyMarkerPaint(circlePaint, id);
    // 2. The pending-sync badge then WRAPS the resolved stroke in a `case`, taking
    //    whatever step 1 left as its fallback. Swapping these two would overwrite
    //    the badge. Visually neutral for features with no `_syncStatus` flag.
    applyPendingBadgePaint(circlePaint);
    // 3. The selection halo wraps the badge in turn: the user's current gesture outranks
    //    it while it lasts, and the badge comes back as its fallback.
    applyCircleSelectionPaint(circlePaint);
    // 4. Last: where a proportional circle stands, it is the point's symbol.
    hideProportionalPoints(circlePaint as Record<string, unknown>, options?.proportional);

    const placedCircle = _place(ctx, "circle", {
        id: toSubLayerId(id, "circle"),
        type: "circle",
        source: sourceId,
        filter: geometryGuard("circle"),
        paint: circlePaint,
        layout: { ...layoutBase },
        ...zoomProps,
    } as MaplibreLayerSpec);
    if (placedCircle) created.push("circle");

    if (options?.showIconsOnMap) {
        const placedSymbol = _place(ctx, "symbol", {
            id: toSubLayerId(id, "symbol"),
            type: "symbol",
            source: sourceId,
            // Only features the symbol injector actually tagged carry an icon;
            // without this filter MapLibre allocates a symbol bucket for every
            // feature in the layer and evaluates `icon-image` to null on most.
            filter: withGeometryGuard("symbol", ["has", "symbolId"]),
            layout: {
                ...layoutBase,
                "icon-image": ["get", "symbolId"],
                "icon-size": resolveIconSize(),
                "icon-allow-overlap": true,
                "icon-ignore-placement": true,
            },
            paint: {},
            ...zoomProps,
        } as MaplibreLayerSpec);
        if (placedSymbol) created.push("symbol");
    }
    return created;
}

// Re-export for adapter convenience
export { toFillPaint, toLinePaint, toCirclePaint } from "./maplibre-style-converter.js";
export { toSubLayerId } from "./maplibre-layer-registry.js";
export type { SubLayerType } from "./maplibre-layer-registry.js";
