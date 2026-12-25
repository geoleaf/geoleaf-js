/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf MapLibre Adapter — proportional symbols.
 *
 * A circle layer drawn on a polygon source places a circle on every VERTEX: the engine has no
 * way to stand one circle inside each shape. So a layer that wears proportional symbols gets a
 * second source, its ANCHORS — one point per feature, inside its polygon (`interiorPoint`) or on
 * its point, carrying the feature's id and properties — and a `proportional` sub-layer that
 * draws the circles from it. Registered as a sub-layer of the layer, it follows the layer's
 * visibility, rank, zoom range and filters as the others do, and a basemap switch carries its
 * source with it (a source a carried layer reads is carried).
 *
 * The anchors follow every write of the layer: a whole collection is re-anchored (each geometry
 * computed once, remembered by identity), a diff is translated — its geometries replaced by
 * their anchors — and handed to the anchor source as a diff.
 *
 * `interiorPoint` and its dependency are loaded by a dynamic `import()` the first time a layer
 * wears the style: a map without proportional symbols does not carry them.
 */

import type { ResolvedProportional } from "../../contracts/map-adapter.types.js";
import type { LngLat } from "../../utils/geo/interior-point.js";
import { Log } from "../../utils/log/index.js";
import type {
    GeoJSONSourceLike,
    MaplibreFilter,
    MaplibreLayerSpec,
    MaplibreMap,
    MaplibreSourceDiff,
} from "./maplibre-adapter-types.js";
import { toSourceId, toSubLayerId, type MaplibreLayerRegistry } from "./maplibre-layer-registry.js";
import {
    proportionalCircleFilter,
    proportionalCircleLayout,
    proportionalCirclePaint,
} from "./maplibre-style-converter.js";

type InteriorPoint = (geometry: unknown) => LngLat | null;

let _loading: Promise<InteriorPoint> | null = null;

/** Loads `interiorPoint` once, on the first layer that needs it. A failed load is forgotten. */
function _loadInteriorPoint(): Promise<InteriorPoint> {
    _loading ??= import("../../utils/geo/interior-point.js")
        .then((m) => m.interiorPoint)
        .catch((err: unknown) => {
            _loading = null;
            throw err;
        });
    return _loading;
}

/** Anchor of each geometry already computed — a write that keeps a feature keeps its object. */
const _anchors = new WeakMap<object, LngLat | null>();

function _anchorOf(geometry: unknown, interiorPoint: InteriorPoint): LngLat | null {
    if (!geometry || typeof geometry !== "object") return null;
    if (!_anchors.has(geometry)) _anchors.set(geometry, interiorPoint(geometry));
    return _anchors.get(geometry) ?? null;
}

function _anchorFeature(feature: GeoJSON.Feature, at: LngLat): GeoJSON.Feature {
    return {
        type: "Feature",
        ...(feature.id !== undefined && { id: feature.id }),
        properties: feature.properties ?? {},
        geometry: { type: "Point", coordinates: at },
    };
}

/** The anchors of a whole collection: features without an inside (lines) have none. */
function _anchorCollection(data: unknown, interiorPoint: InteriorPoint): GeoJSON.FeatureCollection {
    const features = (data as { features?: unknown } | null)?.features;
    const out: GeoJSON.Feature[] = [];
    if (Array.isArray(features)) {
        for (const f of features as GeoJSON.Feature[]) {
            const at = _anchorOf(f?.geometry, interiorPoint);
            if (at) out.push(_anchorFeature(f, at));
        }
    }
    return { type: "FeatureCollection", features: out };
}

/** A layer's diff, translated for its anchor source: each geometry becomes its anchor. */
function _anchorDiff(diff: MaplibreSourceDiff, interiorPoint: InteriorPoint): MaplibreSourceDiff {
    const remove = [...(diff.remove ?? [])];
    const add: GeoJSON.Feature[] = [];
    for (const f of diff.add ?? []) {
        const at = _anchorOf(f.geometry, interiorPoint);
        if (at) add.push(_anchorFeature(f, at));
    }
    const update: NonNullable<MaplibreSourceDiff["update"]> = [];
    for (const entry of diff.update ?? []) {
        if (!entry.newGeometry) {
            update.push(entry);
            continue;
        }
        const at = _anchorOf(entry.newGeometry, interiorPoint);
        // A shape that lost its inside loses its circle.
        if (!at) remove.push(entry.id);
        else update.push({ ...entry, newGeometry: { type: "Point", coordinates: at } });
    }
    return {
        ...(diff.removeAll && { removeAll: true }),
        ...(remove.length > 0 && { remove }),
        ...(add.length > 0 && { add }),
        ...(update.length > 0 && { update }),
    };
}

/** The anchor source of a layer. */
function toAnchorSourceId(layerId: string): string {
    return `${toSourceId(layerId)}-anchors`;
}

/** What a layer wearing proportional symbols holds. */
interface Worn {
    style: ResolvedProportional;
    /** Writes are applied in their order, each after the loading of `interiorPoint`. */
    chain: Promise<void>;
}

/**
 * The proportional symbols of one adapter's layers.
 *
 * The adapter calls it at each moment the symbols must follow: the layer's creation and each
 * style it wears ({@link ProportionalSymbols.wear}), each write of its data
 * ({@link ProportionalSymbols.reanchor}, {@link ProportionalSymbols.reanchorDiff}), and its
 * removal ({@link ProportionalSymbols.drop}).
 */
export class ProportionalSymbols {
    private readonly _worn = new Map<string, Worn>();

    /**
     * Gives a layer the proportional symbols its style declares — or takes them off when it
     * declares none. A style that changes them rebuilds the sub-layer.
     *
     * @param map - The engine map.
     * @param registry - The adapter's layer registry.
     * @param id - The layer.
     * @param style - The resolved `proportional` block, or `undefined`.
     * @param data - The layer's collection when the caller holds it; else the anchors are read
     *   from the layer's own source.
     * @returns The sub-layer id when one was (re)built — the caller then draws its filters on
     *   it — else `null`.
     */
    wear(
        map: MaplibreMap,
        registry: MaplibreLayerRegistry,
        id: string,
        style: ResolvedProportional | undefined,
        data?: unknown
    ): string | null {
        const worn = this._worn.get(id);
        if (worn && style && JSON.stringify(worn.style) === JSON.stringify(style)) return null;
        if (worn) this._takeOff(map, registry, id);
        if (!style || !registry.get(id)) return null;
        if (!this._standsOnShapes(registry, id)) return null;
        const subId = this._build(map, registry, id, style);
        this._worn.set(id, { style, chain: Promise.resolve() });
        if (data !== undefined) this.reanchor(map, id, data);
        else this._reanchorFromSource(map, id);
        return subId;
    }

    /**
     * Re-anchors a layer on a whole new collection.
     *
     * @param map - The engine map.
     * @param id - The layer.
     * @param data - Its new collection.
     */
    reanchor(map: MaplibreMap, id: string, data: unknown): void {
        this._enqueue(id, (interiorPoint) => {
            const source = map.getSource(toAnchorSourceId(id)) as GeoJSONSourceLike | undefined;
            source?.setData(_anchorCollection(data, interiorPoint));
        });
    }

    /**
     * Re-anchors a layer on a diff its own source took.
     *
     * @param map - The engine map.
     * @param id - The layer.
     * @param diff - The diff, in the engine's shape.
     */
    reanchorDiff(map: MaplibreMap, id: string, diff: MaplibreSourceDiff): void {
        this._enqueue(id, (interiorPoint) => {
            const source = map.getSource(toAnchorSourceId(id)) as GeoJSONSourceLike | undefined;
            void source?.updateData?.(_anchorDiff(diff, interiorPoint));
        });
    }

    /**
     * Forgets a removed layer and takes its anchor source off the map — the adapter has removed
     * its sub-layers with the layer's others.
     *
     * @param map - The engine map.
     * @param id - The layer.
     */
    drop(map: MaplibreMap, id: string): void {
        if (!this._worn.delete(id)) return;
        if (map.getSource(toAnchorSourceId(id))) map.removeSource(toAnchorSourceId(id));
    }

    /**
     * Proportional symbols stand on polygons and points of a GeoJSON source. A layer of lines
     * alone has none; nor has a vector-tile layer, whose shapes the client only ever holds cut
     * into tiles — no whole polygon to stand a circle in.
     */
    private _standsOnShapes(registry: MaplibreLayerRegistry, id: string): boolean {
        const tiled = registry.get(id)?.isVectorTile === true;
        const types = registry.getGeometryTypes(id);
        const stands = !tiled && ["Polygon", "MultiPolygon", "Point"].some((t) => types?.has(t));
        if (!stands) {
            Log.warn(
                `[MaplibreAdapter] Layer "${id}" ` +
                    (tiled ? "is a vector-tile layer" : "holds no polygon and no point") +
                    ": its style's proportional symbols are not drawn."
            );
        }
        return stands;
    }

    private _build(
        map: MaplibreMap,
        registry: MaplibreLayerRegistry,
        id: string,
        style: ResolvedProportional
    ): string {
        const entry = registry.get(id);
        const sourceId = toAnchorSourceId(id);
        const subId = toSubLayerId(id, "proportional");
        map.addSource(sourceId, {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] },
            promoteId: "id",
        });
        // Zoom range of the layer's own sub-layers, which all share it.
        const sibling = entry?.subLayerIds.map((s) => map.getLayer(s)).find(Boolean);
        const beforeId = registry.getInsertBeforeId(entry?.zIndex ?? 0, id, map.getLayersOrder());
        map.addLayer(
            {
                id: subId,
                type: "circle",
                source: sourceId,
                paint: proportionalCirclePaint(style),
                layout: {
                    ...proportionalCircleLayout(style),
                    visibility: entry?.visible === false ? "none" : "visible",
                },
                filter: proportionalCircleFilter(style) as MaplibreFilter,
                ...(sibling?.minzoom !== undefined && { minzoom: sibling.minzoom }),
                ...(sibling?.maxzoom !== undefined && { maxzoom: sibling.maxzoom }),
            } as MaplibreLayerSpec,
            map.getLayer(beforeId) ? beforeId : undefined
        );
        registry.extend(id, ["proportional"], [], map.getLayersOrder());
        return subId;
    }

    private _takeOff(map: MaplibreMap, registry: MaplibreLayerRegistry, id: string): void {
        const subId = toSubLayerId(id, "proportional");
        if (map.getLayer(subId)) map.removeLayer(subId);
        registry.retract(id, "proportional");
        this.drop(map, id);
    }

    /** A layer restyled with no collection in hand: its source tells what it holds. */
    private _reanchorFromSource(map: MaplibreMap, id: string): void {
        const source = map.getSource(toSourceId(id)) as { getData?: () => Promise<unknown> };
        if (typeof source?.getData !== "function") return;
        source.getData().then(
            (data) => this.reanchor(map, id, data),
            (err: unknown) => Log.warn(`[MaplibreAdapter] Layer "${id}": data unreadable`, err)
        );
    }

    /** Runs `write` after the writes queued before it, once `interiorPoint` is loaded. */
    private _enqueue(id: string, write: (interiorPoint: InteriorPoint) => void): void {
        const worn = this._worn.get(id);
        if (!worn) return;
        worn.chain = worn.chain
            .then(_loadInteriorPoint)
            .then((interiorPoint) => {
                // Taken off while it waited: nothing to write any more.
                if (this._worn.get(id) === worn) write(interiorPoint);
            })
            .catch((err: unknown) =>
                Log.error(`[MaplibreAdapter] Layer "${id}": proportional symbols failed`, err)
            );
    }
}
