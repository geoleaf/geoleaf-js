/*!
 * @geoleaf-plugins/measure — Draw layers
 * © 2026 Mattieu Pottier — MIT License
 *
 * Manages MapLibre GL sources and layers for all measure geometries.
 * All source/layer IDs are prefixed with "gl-measure-" to avoid collisions.
 * https://geoleaf.dev
 */
import { declareOwnedStyleIds } from "@geoleaf/host-runtime";
import { withClosingVertex } from "./compute.js";
import { _getNativeMap } from "./internal.js";
import type { MeasureMap } from "./types.js";

// ---------------------------------------------------------------------------
// Source / layer IDs
// ---------------------------------------------------------------------------

const SRC_LINES = "gl-measure-lines";
const SRC_POLYGONS = "gl-measure-polygons";
const SRC_VERTICES = "gl-measure-vertices";
const SRC_LABELS = "gl-measure-labels";
const SRC_PREVIEW = "gl-measure-preview";

const LYR_LINES = "gl-measure-lines-layer";
const LYR_POLY_FILL = "gl-measure-polygons-fill";
const LYR_POLY_LINE = "gl-measure-polygons-line";
const LYR_VERTICES = "gl-measure-vertices-layer";
const LYR_LABELS = "gl-measure-labels-layer";
const LYR_PREVIEW = "gl-measure-preview-layer";

/** Every source this module places, in creation order. */
const SOURCES = [SRC_LINES, SRC_POLYGONS, SRC_VERTICES, SRC_LABELS, SRC_PREVIEW];

/** Every layer this module places, in creation (hence paint) order. */
const LAYERS = [LYR_POLY_FILL, LYR_POLY_LINE, LYR_LINES, LYR_PREVIEW, LYR_VERTICES, LYR_LABELS];

/** The key this plugin declares its engine ids under. */
const STYLE_OWNER = "measure";

// ---------------------------------------------------------------------------
// Module state
// ---------------------------------------------------------------------------

let _map: MeasureMap | null = null;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function _emptyFC(): GeoJSON.FeatureCollection {
    return { type: "FeatureCollection", features: [] };
}

function _pointFC(coords: [number, number][]): GeoJSON.FeatureCollection {
    return {
        type: "FeatureCollection",
        features: coords.map((c) => ({
            type: "Feature",
            geometry: { type: "Point", coordinates: c },
            properties: {},
        })),
    };
}

function _labelFC(
    labels: Array<{
        coord: [number, number];
        text: string;
        bearing?: number;
        color?: string;
        offsetType?: string;
    }>
): GeoJSON.FeatureCollection {
    return {
        type: "FeatureCollection",
        features: labels.map((l) => ({
            type: "Feature",
            geometry: { type: "Point", coordinates: l.coord },
            properties: {
                text: l.text,
                bearing: l.bearing ?? 0,
                color: l.color ?? null,
                offsetType: l.offsetType ?? "above",
            },
        })),
    };
}

/** Safely sets data on a GeoJSON source (no-op if source or setData missing). */
function _setData(sourceId: string, fc: GeoJSON.FeatureCollection): void {
    const src = _map?.getSource?.(sourceId);
    if (src?.setData) src.setData(fc);
}

/** Adds a source only if it does not already exist. */
function _addSource(map: MeasureMap, id: string): void {
    if (map.getSource?.(id)) return;
    map.addSource(id, { type: "geojson", data: _emptyFC() });
}

/**
 * The font stack the labels ask for: the first one a symbol layer of the map's current style
 * names as a plain array. The engine fetches glyphs per font name from the style's glyph server,
 * and that server serves the fonts its own layers use — not necessarily the engine's default
 * stack, which a label layer without `text-font` asks for (a 404 per glyph range, in vain).
 * A style without any text says nothing of its server: `Noto Sans Regular`, widely served.
 */
function _labelFontStack(map: MeasureMap): string[] {
    try {
        for (const layer of map.getStyle?.()?.layers ?? []) {
            if (layer.type !== "symbol") continue;
            const fonts = layer.layout?.["text-font"];
            // A plain array only: an expression would have to be evaluated to be read.
            if (
                Array.isArray(fonts) &&
                fonts.length > 0 &&
                fonts.every((f) => typeof f === "string")
            ) {
                return fonts as string[];
            }
        }
    } catch {
        // A style that cannot be read yet: fall through to the default.
    }
    return ["Noto Sans Regular"];
}

/**
 * Re-reads the label font after a basemap change: the incoming style may come with another
 * glyph server, and the label layer is carried across the switch with the font it had.
 */
function _onBasemapChange(): void {
    if (!_map?.getLayer?.(LYR_LABELS)) return;
    _map.setLayoutProperty?.(LYR_LABELS, "text-font", _labelFontStack(_map));
}

/** Adds a layer only if it does not already exist. */
function _addLayer(map: MeasureMap, spec: Record<string, unknown>): void {
    if (map.getLayer?.(spec["id"] as string)) return;
    map.addLayer(spec);
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Creates all measure sources and layers on the map, and declares them to the GeoLeaf adapter
 * driving it, so that a basemap switch replacing the map's style carries them — and every
 * finished measure in them. Undeclared, they sat outside the adapter's registry and the switch
 * erased them. The labels are drawn with a font read from the map's current style, re-read at
 * every basemap change.
 * Idempotent: safe to call multiple times.
 */
export function initLayers(map: MeasureMap): void {
    _map = map;

    for (const id of SOURCES) _addSource(map, id);

    _addLayer(map, {
        id: LYR_POLY_FILL,
        type: "fill",
        source: SRC_POLYGONS,
        paint: { "fill-color": "#0078FF", "fill-opacity": 0.1 },
    });
    _addLayer(map, {
        id: LYR_POLY_LINE,
        type: "line",
        source: SRC_POLYGONS,
        paint: { "line-color": "#0078FF", "line-width": 2 },
    });
    _addLayer(map, {
        id: LYR_LINES,
        type: "line",
        source: SRC_LINES,
        paint: { "line-color": "#0078FF", "line-width": 2 },
    });
    _addLayer(map, {
        id: LYR_PREVIEW,
        type: "line",
        source: SRC_PREVIEW,
        paint: {
            "line-color": "#0078FF",
            "line-width": 1.5,
            "line-dasharray": [3, 3],
            "line-opacity": 0.6,
        },
    });
    _addLayer(map, {
        id: LYR_VERTICES,
        type: "circle",
        source: SRC_VERTICES,
        paint: {
            "circle-radius": 5,
            "circle-color": "#ffffff",
            "circle-stroke-color": "#0078FF",
            "circle-stroke-width": 2,
        },
    });
    _addLayer(map, {
        id: LYR_LABELS,
        type: "symbol",
        source: SRC_LABELS,
        layout: {
            "text-field": ["get", "text"],
            "text-font": _labelFontStack(map),
            "text-size": 12,
            "text-offset": [
                "case",
                ["==", ["get", "offsetType"], "below"],
                ["literal", [0, 1.0]],
                ["literal", [0, -0.7]],
            ],
            "text-anchor": "center",
            "text-rotate": ["get", "bearing"],
            "text-rotation-alignment": "map",
            // Facing the screen, not lying on the ground: unset, the pitch alignment follows the
            // rotation's (`map`), and on a pitched map the labels shrank with distance to a few
            // unreadable pixels at the desktop. The measure's bearing is kept.
            "text-pitch-alignment": "viewport",
        },
        paint: {
            "text-color": ["coalesce", ["get", "color"], "#0078FF"],
            "text-halo-color": "#ffffff",
            "text-halo-width": 2,
        },
    });

    declareOwnedStyleIds(map, STYLE_OWNER, { layerIds: LAYERS, sourceIds: SOURCES });

    // The event name stays a literal. Adding the same listener twice is a no-op.
    document.addEventListener("geoleaf:basemap:change", _onBasemapChange);
}

/** Updates finished line features in the lines source. */
export function updateLines(features: GeoJSON.Feature[]): void {
    _setData(SRC_LINES, { type: "FeatureCollection", features });
}

/** Updates finished polygon features in the polygons source. */
export function updatePolygons(features: GeoJSON.Feature[]): void {
    _setData(SRC_POLYGONS, { type: "FeatureCollection", features });
}

/** Updates vertex markers (circle layer). */
export function updateVertices(coords: [number, number][]): void {
    _setData(SRC_VERTICES, _pointFC(coords));
}

/** Updates label features (cote midpoints + area/total/perimeter labels). */
export function updateLabels(
    labels: Array<{
        coord: [number, number];
        text: string;
        bearing?: number;
        color?: string;
        offsetType?: string;
    }>
): void {
    _setData(SRC_LABELS, _labelFC(labels));
}

/**
 * Updates the preview source with the elastic-line / in-progress geometry.
 * @param coords Vertices in `[lng, lat]` order — the GeoJSON convention, not `[lat, lng]`.
 * @param closed If true, adds a closing segment back to the first vertex.
 */
export function updatePreview(coords: [number, number][], closed = false): void {
    if (coords.length < 2) {
        _setData(SRC_PREVIEW, _emptyFC());
        return;
    }
    const ring = closed ? withClosingVertex(coords) : coords;
    _setData(SRC_PREVIEW, {
        type: "FeatureCollection",
        features: [
            {
                type: "Feature",
                geometry: { type: "LineString", coordinates: ring },
                properties: {},
            },
        ],
    });
}

/** Clears the preview source. */
export function clearPreview(): void {
    _setData(SRC_PREVIEW, _emptyFC());
}

/** Empties all measure sources (finished geometries + preview). */
export function clearAll(): void {
    for (const src of SOURCES) _setData(src, _emptyFC());
}

/**
 * Forgets the map the layers were created on — called when the application is torn down. The
 * layers and sources go with that map; the next `initLayers()` creates them on the next one.
 */
export function releaseLayers(): void {
    document.removeEventListener("geoleaf:basemap:change", _onBasemapChange);
    _map = null;
}

/**
 * Writes the map canvas's inline cursor. A tool leaving the map passes `""`, never `"grab"`.
 *
 * At rest the canvas carries no inline cursor: the engine paints it from CSS classes on its
 * canvas container — `grab`, and `grabbing` while the map is dragged. An inline `grab` looks
 * identical at rest but overrides that `:active` rule, so the pan lost its `grabbing` feedback
 * for the rest of the page's life after the first measure.
 *
 * @param cursor - A CSS cursor value, or `""` to hand the cursor back to the engine's CSS.
 */
export function setCursor(cursor: string): void {
    const map = _map ?? _getNativeMap();
    if (map?.getCanvas) {
        map.getCanvas().style.cursor = cursor;
    }
}

/** Disables map pan (call before a drag-based drawing interaction). */
export function disableDragPan(): void {
    const map = _map ?? _getNativeMap();
    map?.dragPan?.disable?.();
}

/** Re-enables map pan (call after a drag-based drawing interaction ends). */
export function enableDragPan(): void {
    const map = _map ?? _getNativeMap();
    map?.dragPan?.enable?.();
}
