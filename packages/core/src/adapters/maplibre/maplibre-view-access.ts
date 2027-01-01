/*!
 * GeoLeaf Core – MapLibre adapter / keyboard access to the view
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * What a keyboard user needs from the engine that a pointer user gets by looking and
 * dragging: the entities drawn in the viewport, the zoom that splits a cluster, the
 * rotation and tilt of the view, and a pixel pan.
 *
 * Kept out of `maplibre-adapter.ts` so the adapter only delegates. Every function takes
 * the native map and the layer registry explicitly: nothing here holds state.
 *
 * ⚠️ `queryRenderedFeatures` without a geometry queries the WHOLE viewport and returns one
 * hit per tile an entity crosses — a line drawn over four tiles comes back four times.
 * The de-duplication below is not an optimisation, it is what makes the list true.
 */

import type { GeoLeafLatLng, GeoLeafRenderedEntity } from "../../contracts/map-adapter.contract.ts";
import type { MaplibreMap, ClusterSourceLike } from "./maplibre-adapter-types.ts";
import type { MaplibreLayerRegistry } from "./maplibre-layer-registry.js";

/** Native rendered feature, narrowed to what is read here. */
interface RenderedHit {
    id?: string | number;
    properties?: Record<string, unknown> | null;
    geometry?: { type?: string; coordinates?: unknown } | null;
    layer?: { id?: string };
}

/**
 * Sub-layers that only decorate an entity drawn by a sibling (no entity of their own). `-hit`,
 * a line's transparent hit band, reports the line's features: what is rendered is what is SEEN.
 */
const DECORATION_SUFFIXES = ["-cluster-count", "-casing", "-hit"];

/** `true` when the user asks the system for reduced motion. */
function prefersReducedMotion(): boolean {
    return (
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
}

/** First coordinate pair found depth-first in a GeoJSON `coordinates` array. */
function _firstPosition(coords: unknown): [number, number] | null {
    let cur: unknown = coords;
    while (Array.isArray(cur) && Array.isArray(cur[0])) cur = cur[0];
    if (Array.isArray(cur) && typeof cur[0] === "number" && typeof cur[1] === "number") {
        return [cur[0], cur[1]];
    }
    return null;
}

/** Same id rule as a click (`kernel/geojson/feature-interaction.ts`). */
function _featureId(hit: RenderedHit): string | number | null {
    if (hit.id !== undefined) return hit.id;
    const pid = hit.properties?.["id"];
    return typeof pid === "string" || typeof pid === "number" ? pid : null;
}

/** Maps each queried engine sub-layer id back to its GeoLeaf layer id. */
function _subLayerOwners(
    map: MaplibreMap,
    registry: MaplibreLayerRegistry,
    layerIds: readonly string[]
): Map<string, string> {
    const owners = new Map<string, string>();
    for (const layerId of layerIds) {
        const entry = registry.get(layerId);
        if (!entry || !entry.visible) continue;
        for (const sub of entry.subLayerIds) {
            if (DECORATION_SUFFIXES.some((s) => sub.endsWith(s))) continue;
            if (map.getLayer(sub)) owners.set(sub, layerId);
        }
    }
    return owners;
}

/** Converts one native hit, or `null` when it carries no usable position. */
function _toEntity(hit: RenderedHit, layerId: string): GeoLeafRenderedEntity | null {
    const pos = _firstPosition(hit.geometry?.coordinates);
    if (!pos) return null;
    const lngLat: GeoLeafLatLng = { lng: pos[0], lat: pos[1] };
    const props = hit.properties ?? {};
    if (props["cluster"] === true && typeof props["cluster_id"] === "number") {
        const count = typeof props["point_count"] === "number" ? props["point_count"] : 0;
        return { kind: "cluster", layerId, clusterId: props["cluster_id"], count, lngLat };
    }
    return { kind: "feature", layerId, featureId: _featureId(hit), properties: props, lngLat };
}

/** Identity used to list an entity once, whatever the number of tiles it crosses. */
function _dedupeKey(e: GeoLeafRenderedEntity): string {
    if (e.kind === "cluster") return `${e.layerId}\u0000c\u0000${e.clusterId}`;
    if (e.featureId !== null) return `${e.layerId}\u0000f\u0000${String(e.featureId)}`;
    // No id at all: the properties are the only identity left.
    return `${e.layerId}\u0000p\u0000${JSON.stringify(e.properties)}`;
}

/**
 * Lists the entities drawn in the viewport for the given GeoLeaf layers.
 * See `IMapAdapter.queryRenderedEntities`.
 */
export function queryRenderedEntities(
    map: MaplibreMap,
    registry: MaplibreLayerRegistry,
    layerIds?: readonly string[]
): GeoLeafRenderedEntity[] {
    const owners = _subLayerOwners(map, registry, layerIds ?? registry.getAllLayerIds());
    if (owners.size === 0) return [];
    const hits = map.queryRenderedFeatures({ layers: [...owners.keys()] }) as RenderedHit[];
    const seen = new Set<string>();
    const out: GeoLeafRenderedEntity[] = [];
    for (const hit of hits) {
        const layerId = hit.layer?.id ? owners.get(hit.layer.id) : undefined;
        if (!layerId) continue;
        const entity = _toEntity(hit, layerId);
        if (!entity) continue;
        const key = _dedupeKey(entity);
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(entity);
    }
    return out;
}

/** See `IMapAdapter.getClusterExpansionZoom`. */
export function getClusterExpansionZoom(
    map: MaplibreMap,
    registry: MaplibreLayerRegistry,
    layerId: string,
    clusterId: number
): Promise<number> {
    if (!registry.has(layerId)) {
        return Promise.reject(new Error(`[GeoLeaf] unknown layer "${layerId}"`));
    }
    const source = map.getSource(registry.getSourceId(layerId)) as
        Partial<ClusterSourceLike> | undefined;
    if (typeof source?.getClusterExpansionZoom !== "function") {
        return Promise.reject(new Error(`[GeoLeaf] layer "${layerId}" is not clustered`));
    }
    return source.getClusterExpansionZoom(clusterId);
}

/**
 * Gives the engine the size its container has now, when it has not read it yet.
 *
 * The engine learns a new size from an observer, after the current task. A pane that closes and a
 * camera move asked in the same gesture therefore flew with the former width: the place arrived
 * beside the middle, by half of the pane. Nothing is done, and no event fired, when the sizes agree.
 *
 * @param map - The native map.
 * @returns The same map, ready to be moved.
 */
export function atCurrentSize(map: MaplibreMap): MaplibreMap {
    const container = map.getContainer?.();
    const canvas = map.getCanvas?.();
    if (!container || !canvas || !container.clientWidth || !canvas.clientWidth) return map;
    const isStale =
        container.clientWidth !== canvas.clientWidth ||
        container.clientHeight !== canvas.clientHeight;
    if (isStale) map.resize();
    return map;
}

/** Camera animation length for a keyboard step: none under reduced motion. */
function _stepDuration(): number {
    return prefersReducedMotion() ? 0 : 150;
}

/** See `IMapAdapter.resetNorthPitch`. */
export function resetNorthPitch(map: MaplibreMap): void {
    map.easeTo({ bearing: 0, pitch: 0, duration: prefersReducedMotion() ? 0 : 300 });
}

/** See `IMapAdapter.panBy`. */
export function panBy(map: MaplibreMap, dx: number, dy: number): void {
    map.panBy([dx, dy], { duration: _stepDuration() });
}
