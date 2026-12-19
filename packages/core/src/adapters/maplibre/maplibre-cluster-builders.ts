/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */
/**
 * MapLibre cluster sub-layer builders for GeoJSON sources with native
 * Supercluster. Split out of `maplibre-helpers.ts` (socle B.2) so cluster
 * construction lives in one focused module next to `maplibre-cluster.ts`
 * (the clustered-source fallbacks) — and keeps `maplibre-primitives.ts` comfortably
 * under the 700-line budget as it keeps absorbing helpers.
 */
import { trackMapCleanup } from "./maplibre-event-subscriptions.js";
import { toClusterCirclePaint, toClusterLabelLook } from "./maplibre-style-converter.js";
import { SENTINEL_POI, toSubLayerId } from "./maplibre-layer-registry.js";
import { currentClusterStyle } from "../../kernel/shared/cluster-style-slot.js";
import { isExclusiveMode } from "../../kernel/shared/map-cursor.js";
import { buildZoomProps } from "./maplibre-primitives.js";
import { boldFontStack, type FontStyleLike } from "./maplibre-font-stack.js";
import type { ResolvedClusterStyle } from "../../contracts/map-adapter.types.js";
import type {
    MaplibreMap,
    MaplibreLayerSpec,
    MapLayerMouseEvent,
    ClusterSourceLike,
} from "./maplibre-adapter-types.js";

/**
 * Adds cluster circle + count label sub-layers for a GeoJSON source
 * that has `cluster: true`. Also patches the existing "circle" sub-layer
 * with a filter to exclude clustered points.
 *
 * Both are drawn in `options.clusterStyle`; without it, in the profile's cluster style.
 *
 * @returns The sub-layer type keys added (`"clusters"` and `"cluster-count"`).
 */
export function addClusterSubLayers(
    map: MaplibreMap,
    id: string,
    sourceId: string,
    layoutBase: Record<string, string>,
    beforeId: string | undefined,
    options?: { minZoom?: number; maxZoom?: number; clusterStyle?: ResolvedClusterStyle }
): string[] {
    const look = options?.clusterStyle ?? currentClusterStyle();
    const number = toClusterLabelLook(look.label);
    // Same bounds as the other sub-layers: a cluster circle outliving its layer's zoom
    // range would keep drawing counts for features the engine no longer renders.
    const zoomProps = buildZoomProps(options);

    // Cluster circles
    const clustersId = toSubLayerId(id, "clusters");
    map.addLayer(
        {
            id: clustersId,
            type: "circle",
            source: sourceId,
            filter: ["has", "point_count"],
            paint: toClusterCirclePaint(look),
            layout: { ...layoutBase },
            ...zoomProps,
        } as MaplibreLayerSpec,
        beforeId
    );

    // Cluster count labels, in a font the basemap's glyph server serves. A style switch
    // re-reads it for the incoming style (`maplibre-style-transform.ts`).
    const clusterCountId = toSubLayerId(id, "cluster-count");
    let style: FontStyleLike | undefined;
    try {
        style = map.getStyle() as FontStyleLike | undefined;
    } catch {
        style = undefined; // No style loaded yet: the transform corrects it when one lands.
    }
    map.addLayer(
        {
            id: clusterCountId,
            type: "symbol",
            source: sourceId,
            filter: ["has", "point_count"],
            layout: {
                ...layoutBase,
                "text-field": ["get", "point_count_abbreviated"],
                "text-font": boldFontStack(style),
                ...number.layout,
            },
            paint: number.paint,
            ...zoomProps,
        } as MaplibreLayerSpec,
        // Counts go to the TOP of the ranked band (just under the POI sentinel), not at their
        // layer's rank: each layer clusters on its own, and a higher layer's circle covered a
        // lower layer's count — « 589 » drawn over « 1.xk » on a phone. The circle keeps its
        // rank; only the number it carries is lifted above every circle.
        map.getLayer(SENTINEL_POI) ? SENTINEL_POI : beforeId
    );

    return [clustersId, clusterCountId];
}

/**
 * Binds default cluster interactions on GeoJSON layers:
 * click on cluster → `getClusterExpansionZoom` + `flyTo`.
 */
export function bindGeoJSONClusterEvents(
    map: MaplibreMap,
    sourceId: string,
    clustersLayerId: string
): void {
    const onClusterClick = (e: MapLayerMouseEvent) => {
        const hit = e.features?.[0];
        if (!hit) return;
        const clusterId = hit.properties?.cluster_id as number | undefined;
        if (clusterId === undefined) return;
        const source = map.getSource(sourceId) as ClusterSourceLike | undefined;
        if (!source) return;
        source
            .getClusterExpansionZoom(clusterId)
            .then((zoom: number) => {
                map.flyTo({ center: e.lngLat, zoom });
            })
            .catch(() => {
                map.flyTo({ center: e.lngLat, zoom: map.getZoom() + 2 });
            });
    };
    // Cursor pointer on hover over clusters.
    // Both handlers stand down while a tool owns the interactions, exactly as
    // `kernel/geojson/feature-interaction.ts` already did: without this guard, leaving a
    // cluster wrote `cursor = ""` and wiped an armed measure tool's crosshair for good.
    const setPointer = () => {
        if (isExclusiveMode(map)) return;
        map.getCanvas().style.cursor = "pointer";
    };
    const clearPointer = () => {
        if (isExclusiveMode(map)) return;
        map.getCanvas().style.cursor = "";
    };
    map.on("click", clustersLayerId, onClusterClick);
    map.on("mouseenter", clustersLayerId, setPointer);
    map.on("mouseleave", clustersLayerId, clearPointer);
    trackMapCleanup(map, () => {
        map.off("click", clustersLayerId, onClusterClick);
        map.off("mouseenter", clustersLayerId, setPointer);
        map.off("mouseleave", clustersLayerId, clearPointer);
    });
}
