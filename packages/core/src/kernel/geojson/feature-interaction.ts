/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf GeoJSON Module - Feature interaction events (kernel seam)
 *
 * Registers map-level click / hover handlers on interactive GeoJSON &
 * vector-tile sub-layers and dispatches the geometry-agnostic
 * `geoleaf:feature:click` and `geoleaf:feature:hover` events. This is the
 * kernel-side seam that lets the `feature-info` capability render attribute
 * surfaces (tooltip / popup / side-panel) without the kernel knowing how
 * rendering is done. Cluster aggregates are skipped here.
 *
 * ⚠️ This sentence said "POI markers keep their own `geoleaf:poi:click` path"
 * until 17/08/2026, and **that path does not exist**: measured,
 * `geoleaf:poi:click` is the only one of the 49 declared events no code emits. The
 * sentence pointed at nothing, and it served as justification NOT to cover POI
 * markers here — a false reference costs more than no reference, because it closes
 * the question instead of opening it.
 */

import { dispatchGeoLeafEvent } from "../events/event-bus.js";
import { trackMapCleanup } from "../../adapters/maplibre/maplibre-event-subscriptions.js";
import type { GeoJSONNativeMap, MapInteractionEvent } from "./core-types.js";

/** Structural view of a MapLibre feature as read for interaction events. */
interface InteractionFeature {
    id?: string | number;
    /** `null` for a feature located nowhere (RFC 7946 §3.2). */
    geometry?: { type: string; coordinates?: unknown } | null;
    properties?: Record<string, unknown> | null;
}

/**
 * The sub-layer families a gesture can land on: those that draw FEATURES, and `-hit`, the
 * transparent band under a line that widens where the line is clicked (see
 * {@link resolveLineHitTolerance}). `-proportional` draws one circle per feature, carrying
 * the feature's id and properties: a click on it is a click on the feature.
 */
const _FEATURE_SUFFIXES = [
    "-fill",
    "-fill-extrusion",
    "-line",
    "-hit",
    "-circle",
    "-symbol",
    "-proportional",
] as const;

/**
 * Pixels on each side of a line's axis that a click or a hover still lands on the line, when
 * neither the layer nor the profile says otherwise — a band 12 px wide.
 */
const DEFAULT_LINE_HIT_TOLERANCE = 6;

/** A declared tolerance: `false` is `0`, a finite number ≥ 0 is itself, anything else `null`. */
function _tolerance(value: unknown): number | null {
    if (value === false) return 0;
    return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

/**
 * The hit tolerance of a layer's lines, in pixels on each side of the axis: the layer's
 * `interaction.lineHitTolerance`, else the profile's `ui.lineHitTolerance`, else 6.
 *
 * A line is only clicked where its stroke is DRAWN: a line 3 px wide is missed by a click 2 px
 * from its axis — on a touch screen, almost always. The tolerance gives the line a transparent
 * band under it, `2 × tolerance` wide, bound to the same listener as the line; what is drawn
 * above keeps the click it touches.
 *
 * `0` (or `false`) draws no band: the layer behaves as it did before the band existed. A layer
 * that is not interactive (`interactiveShape: false`) gets `0`, whatever is declared.
 *
 * @param def - The layer definition; read for `interactiveShape` and `interaction`.
 * @param profileDefault - The profile's `ui.lineHitTolerance`, as read from the configuration.
 * @returns The tolerance in pixels, `0` for none.
 *
 * @example
 * ```ts
 * resolveLineHitTolerance({ interaction: { lineHitTolerance: 10 } }, 4); // 10
 * resolveLineHitTolerance({}, false); // 0 — the profile turns the band off
 * resolveLineHitTolerance({}, undefined); // 6
 * ```
 */
export function resolveLineHitTolerance(
    def: Record<string, unknown>,
    profileDefault: unknown
): number {
    if (def.interactiveShape === false) return 0;
    const interaction = def.interaction as { lineHitTolerance?: unknown } | undefined;
    return (
        _tolerance(interaction?.lineHitTolerance) ??
        _tolerance(profileDefault) ??
        DEFAULT_LINE_HIT_TOLERANCE
    );
}

/**
 * Returns the sub-layer IDs that carry **interaction** events — click AND hover, which share
 * this selector. Every sub-layer that draws features is listed, whatever its family: fill,
 * extrusion, line, circle, icon. Falls back to the whole list when no suffix is recognised.
 *
 * 🛑 **Every family, because a layer does not know at creation what it will hold.** A layer
 * that ships empty is built with the sub-layers of the three families, and the set is decided
 * once. This selector used to keep ONE family by precedence (fill, else circle, else line):
 * such a layer, filled later with points, drew them and never heard them — a click on a point
 * went to whatever another layer drew underneath.
 *
 * 🛑 **One gesture, one event — and it is the engine that guarantees it, not this list.** The
 * binder hands the whole list to ONE delegated listener (`map.on(type, ids[], fn)`): MapLibre
 * queries the listed sub-layers together and calls the listener once, with the features sorted
 * top-down. Binding each sub-layer on its own — one listener per id — is what emitted 2 events
 * on an icon point, 2 on a cased line, 3 on a cased polygon and 4 on a vector tile, and made
 * `feature-info` close and reopen its popup on each. A sub-layer added to this list costs no
 * event; a second `map.on` would.
 *
 * ⚠️ **Left out, on purpose.** `-casing` lies under its line and is wider: listing it would
 * widen the line's clickable band by the casing's overhang — a width the STYLE decides. The
 * band a gesture is given is `-hit`'s, which the tolerance decides. `-clusters` / `-cluster-count`
 * draw aggregates, which carry no attributes (see `_isCluster`).
 */
function _interactionSubLayerIds(subLayerIds: string[]): string[] {
    const drawn = subLayerIds.filter((id) => _FEATURE_SUFFIXES.some((s) => id.endsWith(s)));
    return drawn.length ? drawn : subLayerIds;
}

/**
 * Every sub-layer a click is bound on, per map — what {@link _isCoveredByAnotherLayer} asks
 * the engine about. Held per map so that a destroyed map takes its set with it.
 */
const _clickableByMap = new WeakMap<object, Set<string>>();

/**
 * The cluster bubbles drawn on each map. Interactive or not, a clustered layer's bubble zooms in
 * when it is clicked. An id whose sub-layer has gone is left out when the set is read.
 */
const _bubblesByMap = new WeakMap<object, Set<string>>();

/** Records the cluster bubbles among a layer's sub-layers. */
function _recordBubbles(nativeMap: GeoJSONNativeMap, subLayerIds: readonly string[]): void {
    const bubbles = _bubblesByMap.get(nativeMap) ?? new Set<string>();
    for (const id of subLayerIds) if (id.endsWith("-clusters")) bubbles.add(id);
    _bubblesByMap.set(nativeMap, bubbles);
}

/**
 * How to bind each bound layer again, by layer id — see {@link _rebindFeatureInteractionEvents}.
 *
 * Keyed by layer id and not by map: the caller is the kernel's write path, which holds a layer
 * id and would otherwise have to reach for the native map only to hand it back here. Each
 * entry closes over the map it was bound on, and leaves with that map's cleanups.
 */
const _rebinders = new Map<string, (subLayerIds: string[]) => void>();

/**
 * The detach of each layer's binding, by layer id.
 *
 * 🛑 A layer removed and created again under the same id kept its first binding — detached only
 * when the MAP went — and every gesture on it emitted twice. A new binding detaches the previous
 * one of its layer first.
 */
const _detachers = new Map<string, () => void>();

/**
 * True when the feature drawn ON TOP at the clicked point, among every sub-layer a click is
 * bound on, belongs to another layer than the one asking.
 *
 * 🛑 **Between two layers, the one the user sees on top answers, and it alone.** Each layer
 * has its own listener, so each layer under the pointer emitted its own
 * `geoleaf:feature:click`, in the order the layers had been CREATED — and the popup shown was
 * the last one's. Which layer answered depended on when it was created, not on what was drawn:
 * a point lying on another layer's polygon opened the polygon's popup whenever the polygon
 * layer happened to be the younger of the two.
 *
 * The engine is the only one that knows the drawing order, so it is asked: one query over
 * the bound sub-layers that exist, features sorted top-down, and the first one decides.
 *
 * ⚠️ Only sub-layers bound HERE are compared, and the cluster bubbles. A layer that is not
 * interactive covers nothing, however opaque it is drawn. A bubble answers the click itself, by
 * the zoom that opens it ({@link _bubblesByMap}): left out, that click also opened the popup of
 * whatever lay under the bubble, on a map already moving away.
 * Hover is not arbitrated here: its event carries a `zIndex` the tooltip already ranks by.
 */
function _isCoveredByAnotherLayer(
    nativeMap: GeoJSONNativeMap,
    point: { x: number; y: number } | undefined,
    ownIds: readonly string[]
): boolean {
    const bound = _clickableByMap.get(nativeMap);
    if (!bound || !point || typeof nativeMap.queryRenderedFeatures !== "function") return false;
    const bubbles = _bubblesByMap.get(nativeMap) ?? [];
    const layers = [...bound, ...bubbles].filter((id) => nativeMap.getLayer(id));
    const top = nativeMap.queryRenderedFeatures([point.x, point.y], { layers })[0];
    const topId = top?.layer?.id;
    return topId !== undefined && !ownIds.includes(topId);
}

/** Reads a stable feature id, falling back to `properties.id`, else `null`. */
function _featureId(feature: InteractionFeature): string | number | null {
    if (feature.id !== undefined) return feature.id;
    const pid = feature.properties?.id;
    return typeof pid === "string" || typeof pid === "number" ? pid : null;
}

/** True when the clicked/hovered feature is a cluster aggregate (no real attributes). */
function _isCluster(feature: InteractionFeature): boolean {
    return feature.properties?.point_count !== undefined;
}

/**
 * Binds click + hover handlers that emit `geoleaf:feature:click` /
 * `geoleaf:feature:hover` for an interactive layer. Kernel-only: no rendering,
 * no popup — only events + the pointer cursor. Safe no-op when the layer is
 * non-interactive (`interactiveShape === false`) or when none of its sub-layers exists.
 *
 * ONE listener per gesture for the whole layer, over every sub-layer that draws features: a
 * gesture on a feature emits one event however many sub-layers render it, and the feature
 * reported is the one drawn on top — a point lying on a polygon of the same layer answers as
 * the point. `leave` fires once the pointer has left every sub-layer of the layer, not when it
 * crosses from one to another.
 *
 * Between two LAYERS under a click, only the one drawn on top emits: see
 * {@link _isCoveredByAnotherLayer}. A hover is emitted by each layer under the pointer, with
 * the `zIndex` its listeners rank by.
 *
 * @param layerId - GeoLeaf layer id (forwarded on every event).
 * @param def - Layer definition; read for `interactiveShape` and `zIndex`.
 * @param nativeMap - The raw `maplibregl.Map` instance.
 * @param subLayerIds - The layer's MapLibre sub-layer IDs; the ones that draw features are bound.
 */
export function bindFeatureInteractionEvents(
    layerId: string,
    def: Record<string, unknown>,
    nativeMap: GeoJSONNativeMap,
    subLayerIds: string[]
): void {
    _detachers.get(layerId)?.();
    _recordBubbles(nativeMap, subLayerIds);
    if (def.interactiveShape === false) return;
    const zIndex = typeof def.zIndex === "number" ? def.zIndex : 0;

    // ── Click → geoleaf:feature:click ──
    const onClick = (e: MapInteractionEvent) => {
        const feature = e.features?.[0];
        if (!feature) return;
        if (nativeMap.__geoleafExclusiveMode) return;
        if (_isCluster(feature)) return;
        const lngLat = e.lngLat;
        if (!lngLat) return;
        if (_isCoveredByAnotherLayer(nativeMap, e.point, bound)) return;
        dispatchGeoLeafEvent("geoleaf:feature:click", {
            layerId,
            featureId: _featureId(feature),
            properties: feature.properties ?? {},
            geometry: feature.geometry,
            lngLat: { lat: lngLat.lat, lng: lngLat.lng },
            point: { x: e.point?.x ?? 0, y: e.point?.y ?? 0 },
        });
    };

    // ── Hover → cursor pointer + geoleaf:feature:hover ──
    const onMove = (e: MapInteractionEvent) => {
        if (nativeMap.__geoleafExclusiveMode) return;
        nativeMap.getCanvas().style.cursor = "pointer";
        const feature = e.features?.[0];
        if (!feature) return;
        if (_isCluster(feature)) return;
        const lngLat = e.lngLat;
        if (!lngLat) return;
        dispatchGeoLeafEvent("geoleaf:feature:hover", {
            layerId,
            featureId: _featureId(feature),
            properties: feature.properties ?? {},
            lngLat: { lat: lngLat.lat, lng: lngLat.lng },
            point: { x: e.point?.x ?? 0, y: e.point?.y ?? 0 },
            zIndex,
            phase: "move",
        });
    };
    const onLeave = () => {
        if (nativeMap.__geoleafExclusiveMode) return;
        nativeMap.getCanvas().style.cursor = "";
        dispatchGeoLeafEvent("geoleaf:feature:hover", {
            layerId,
            featureId: null,
            properties: {},
            lngLat: { lat: 0, lng: 0 },
            point: { x: 0, y: 0 },
            zIndex,
            phase: "leave",
        });
    };

    // The SAME list for the three subscriptions, and one subscription each — see
    // `_interactionSubLayerIds` for why neither may be split per sub-layer. `bound` is what
    // is subscribed NOW: a layer that grows a sub-layer is detached and attached again.
    let bound: string[] = [];
    const detach = (): void => {
        for (const id of bound) _clickableByMap.get(nativeMap)?.delete(id);
        if (bound.length === 0) return;
        nativeMap.off("click", bound, onClick);
        nativeMap.off("mousemove", bound, onMove);
        nativeMap.off("mouseleave", bound, onLeave);
        bound = [];
    };
    const attach = (ids: string[]): void => {
        detach();
        bound = _interactionSubLayerIds(ids).filter((id) => nativeMap.getLayer(id));
        if (bound.length === 0) return;
        let clickable = _clickableByMap.get(nativeMap);
        if (!clickable) _clickableByMap.set(nativeMap, (clickable = new Set()));
        for (const id of bound) clickable.add(id);
        nativeMap.on("click", bound, onClick);
        nativeMap.on("mousemove", bound, onMove);
        nativeMap.on("mouseleave", bound, onLeave);
    };

    attach(subLayerIds);
    // Registered even when nothing could be bound yet: the sub-layer may come with a write.
    _rebinders.set(layerId, attach);
    const release = (): void => {
        detach();
        if (_rebinders.get(layerId) === attach) _rebinders.delete(layerId);
        if (_detachers.get(layerId) === release) _detachers.delete(layerId);
    };
    _detachers.set(layerId, release);
    trackMapCleanup(nativeMap, release);
}

/**
 * Binds a layer's gestures again, on the sub-layers it has NOW — for a layer that was given
 * a sub-layer after its creation.
 *
 * A layer's sub-layers are completed when it receives a geometry it could not draw
 * (`growGeoJSONLayer`), and the engine's delegated listener only knows the list it was
 * subscribed with: without this, the new sub-layer would be drawn and never heard — the very
 * defect a layer created empty had. The handlers are the ones of the first binding, on the
 * map of the first binding; only the list changes.
 *
 * No-op for a layer that was never bound: a layer that is not interactive stays so.
 *
 * @param layerId - GeoLeaf layer id.
 * @param subLayerIds - The layer's MapLibre sub-layer IDs, as they are now.
 */
function _rebindFeatureInteractionEvents(layerId: string, subLayerIds: string[]): void {
    _rebinders.get(layerId)?.(subLayerIds);
}

/**
 * Brings the sub-layer list a layer's entry keeps — and the gestures bound on it — up to date
 * with the sub-layers the adapter holds now.
 *
 * Two moments change them after a layer's load: a write that brings a geometry the layer could
 * not draw (a sub-layer is ADDED), and a style that brings or drops proportional symbols (one
 * is added or REMOVED). Either way the list kept at load would describe the layer as it was,
 * and a sub-layer drawn but not in it would never be heard.
 *
 * @param layerId - GeoLeaf layer id.
 * @param entry - The layer's kernel entry; its `_maplibreSubLayerIds` is replaced when stale.
 * @param now - The layer's sub-layer IDs, as the adapter's registry holds them now.
 * @example
 * followLayerSubLayers("population", entry, registry.getSubLayerIds("population"));
 */
export function followLayerSubLayers(
    layerId: string,
    entry: { _maplibreSubLayerIds?: string[] } | undefined,
    now: readonly string[] | undefined
): void {
    const known = entry?._maplibreSubLayerIds;
    if (!entry || !known || !now) return;
    if (known.length === now.length && known.every((id, i) => id === now[i])) return;
    entry._maplibreSubLayerIds = [...now];
    _rebindFeatureInteractionEvents(layerId, entry._maplibreSubLayerIds);
}
