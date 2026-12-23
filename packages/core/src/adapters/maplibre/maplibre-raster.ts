/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */
/**
 * MapLibre raster layer builder — the engine side of the `raster-layer` capability. Adds a
 * `raster` source (tiles) or an `image` source (one georeferenced image) and its single
 * `raster` sub-layer, registered in the layer registry under the layer's rank.
 *
 * The layer is anchored by its RANK, exactly as a vector layer: `getInsertBeforeId` puts it
 * under the lowest registered layer of higher rank, and the sentinel keeps it under the labels
 * and the points of interest. Registered, it is carried across a basemap change by the style
 * transform, like every registered layer — never by the basemap state, which stays alone of
 * its kind.
 *
 * Kept out of `MaplibreAdapter`, like the vector-tile builder, so the adapter file stays a list
 * of delegations.
 */
import { toSourceId, toSubLayerId, type MaplibreLayerRegistry } from "./maplibre-layer-registry.js";
import { setPaintAt } from "./maplibre-primitives.js";
import type { MaplibreMap, MaplibreSourceSpec } from "./maplibre-adapter-types.ts";
import { sanitizeAttribution } from "../../kernel/security/map-credit.js";
import type { RasterLayerSpec } from "../../contracts/raster-layer.contract.js";

/** Removes what a previous load of the same layer left in the style. */
function _removeStale(map: MaplibreMap, subId: string, sourceId: string): void {
    if (map.getLayer(subId)) map.removeLayer(subId);
    if (map.getSource(sourceId)) map.removeSource(sourceId);
}

/** The declared credit, cleaned like every other before it reaches a source (`sanitizeAttribution`). */
function _creditOf(spec: RasterLayerSpec): string {
    return sanitizeAttribution(spec.attribution ?? "");
}

/**
 * The MapLibre source of a resolved raster spec.
 *
 * 🛑 An `image` source carries NO credit here: the style specification has no `attribution` for
 * that type, and the engine refuses the whole source over the unknown key — the layer then draws
 * nothing. Its credit goes on the live source, after the add (`buildRasterLayer`).
 */
function _sourceOf(spec: RasterLayerSpec): MaplibreSourceSpec {
    if (spec.source === "image") {
        return { type: "image", url: spec.url, coordinates: spec.coordinates };
    }
    const credit = _creditOf(spec);
    return {
        type: "raster",
        tiles: spec.tiles,
        tileSize: spec.tileSize,
        ...(spec.scheme === "tms" && { scheme: "tms" }),
        ...(credit && { attribution: credit }),
    } as MaplibreSourceSpec;
}

/**
 * Gives an image source its credit: on the live source's `attribution`, a member of the engine's
 * public `Source` interface that the credit control reads.
 */
function _creditImageSource(map: MaplibreMap, sourceId: string, spec: RasterLayerSpec): void {
    if (spec.source !== "image") return;
    const credit = _creditOf(spec);
    const source = map.getSource(sourceId) as { attribution?: string } | undefined;
    if (credit && source) source.attribution = credit;
}

/**
 * Adds the raster source and its sub-layer, at the place the layer's rank commands, and
 * registers them.
 *
 * @param map - The underlying `maplibregl.Map`.
 * @param registry - The adapter's layer registry.
 * @param ensureSentinel - Creates the points-of-interest sentinel when it is not there yet.
 * @param layerId - GeoLeaf layer id.
 * @param spec - The resolved source, rank, opacity, blend mode and zoom range.
 * @returns The created sub-layer id, in a list.
 */
export function buildRasterLayer(
    map: MaplibreMap,
    registry: MaplibreLayerRegistry,
    ensureSentinel: () => void,
    layerId: string,
    spec: RasterLayerSpec
): string[] {
    const sourceId = toSourceId(layerId);
    const subId = toSubLayerId(layerId, "raster");
    _removeStale(map, subId, sourceId);
    map.addSource(sourceId, _sourceOf(spec));
    _creditImageSource(map, sourceId, spec);

    ensureSentinel();
    const anchor = registry.getInsertBeforeId(spec.zIndex, undefined, map.getLayersOrder?.());
    const layer = {
        id: subId,
        type: "raster",
        source: sourceId,
        paint: {
            "raster-opacity": spec.opacity,
            ...(spec.blend !== undefined && { "raster-layer-blend": spec.blend }),
        },
        ...(spec.minZoom !== undefined && { minzoom: spec.minZoom }),
        ...(spec.maxZoom !== undefined && { maxzoom: spec.maxZoom }),
    } as Parameters<MaplibreMap["addLayer"]>[0];
    if (map.getLayer(anchor)) map.addLayer(layer, anchor);
    else map.addLayer(layer);

    registry.register(layerId, ["raster"], spec.zIndex);
    return [subId];
}

/**
 * Sets the opacity of a registered raster layer.
 *
 * @param map - The underlying `maplibregl.Map`.
 * @param registry - The adapter's layer registry.
 * @param layerId - GeoLeaf layer id.
 * @param opacity - Opacity; bounded to 0..1.
 * @returns `true` when set; `false` for a layer that is not a registered raster layer, or whose
 *   sub-layer is not in the style, or for an opacity that is not a finite number.
 */
export function setRasterLayerOpacity(
    map: MaplibreMap,
    registry: MaplibreLayerRegistry,
    layerId: string,
    opacity: number
): boolean {
    const entry = registry.get(layerId);
    if (!entry?.subLayerTypes.has("raster") || !Number.isFinite(opacity)) return false;
    const subId = toSubLayerId(layerId, "raster");
    if (!map.getLayer(subId)) return false;
    setPaintAt(map, subId, "raster-opacity", Math.max(0, Math.min(1, opacity)));
    return true;
}
