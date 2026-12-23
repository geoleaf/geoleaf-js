/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */
/**
 * MapLibre GL JS adapter — implements `IMapAdapter`.
 * Coordinates: GeoLeaf `{lat,lng}` ↔ MapLibre `[lng,lat]`.
 */
import type {
    IMapAdapter,
    MapInitOptions,
    MapEvent,
    GeoLeafLatLng,
    GeoLeafBounds,
    GeoLeafPoint,
    GeoLeafLayerOptions,
    GeoLeafStyleOptions,
    GeoLeafMarkerOptions,
    GeoLeafPopupOptions,
    GeoLeafControlPosition,
    GeoLeafControl,
    GeoLeafMarkerHandle,
    LayerDataDiff,
    DeclaredStyleIds,
    GeoLeafRenderedEntity,
    VectorTileLayerSpec,
    VectorTileStyleInput,
} from "../../contracts/map-adapter.contract.ts";
import type { RasterLayerSpec } from "../../contracts/raster-layer.contract.js";

import { dispatchGeoLeafEvent } from "../../kernel/events/event-bus.js";
import { announceMapReady } from "../../kernel/events/map-ready.js";
import { MaplibreLayerRegistry, SENTINEL_POI, toSubLayerId } from "./maplibre-layer-registry.js";
import { applyLayerStyle } from "./maplibre-style-applier.js";
import { applyLayerZIndex } from "./maplibre-layer-order.js";
import {
    armToolCursor,
    disarmToolCursor,
    isExclusiveMode as readExclusiveMode,
} from "../../kernel/shared/map-cursor.js";
import { reregisterHatchPatterns, removeHatchPatterns } from "./maplibre-hatch-patterns.js";
import {
    registerSpriteIcons,
    hasProfileSprite,
    ensureLayerSpriteIcons,
    installSpriteImageResolver,
} from "./maplibre-poi-icons.js";
import {
    buildGeoLeafStyleTransform,
    type StyleTransform,
    type StyleTransformOptions,
} from "./maplibre-style-transform.js";
import { flushMapCleanups } from "./maplibre-event-subscriptions.js";
import { watchAttributionClearance } from "./maplibre-attribution-clearance.js";
import { CoreAttributionControl } from "./maplibre-attribution-control.js";
import { registerPmtilesProtocol } from "./maplibre-pmtiles.js";
import {
    attachWrappedHandler,
    createEventWrapperMap,
    detachWrappedHandler,
    type EventWrapperMap,
} from "./maplibre-event-wrappers.js";
import {
    toMapLibreLngLat,
    fromMapLibreLngLat,
    toMapLibreBounds,
    toMapLibreMaxBounds,
    fromMapLibreBounds,
    POSITION_MAP,
    applyLayerZoomRange,
} from "./maplibre-primitives.js";
import { buildGeoJSONLayer, growGeoJSONLayer } from "./maplibre-layer-builders.js";
import { isDiffableSource, toSourceDiff } from "./maplibre-source-diff.js";
import { ProportionalSymbols } from "./maplibre-proportional.js";
import { buildMarker, dropMarker, moveMarker, turnMarker } from "./maplibre-markers.js";
import {
    buildVectorTileLayer,
    updateVectorTileLayerStyle as applyVectorTileLayerStyle,
} from "./maplibre-vector-tiles.js";
import { buildRasterLayer, setRasterLayerOpacity } from "./maplibre-raster.js";
import * as viewAccess from "./maplibre-view-access.js";
import { buildMaplibreLocale } from "./maplibre-locale.js";
import { getGeoLeaf } from "../../utils/general/geoleaf-global.js";
import { isElement } from "../../utils/general/type-guards.js";
import { Log } from "../../utils/log/index.js";
import type {
    MaplibreMap,
    MaplibreControl,
    MaplibrePopup,
    MaplibreMarker,
    GeoJSONSourceLike,
    MaplibreFilter,
    ControlPosition,
    FlyToOptions,
    FitBoundsOptions,
    MaplibreEventListener,
} from "./maplibre-adapter-types.ts";
// MapLibre GL global — loaded via <script> tag at runtime. Typed canonically in
// `src/global.d.ts` as a type-only `typeof import("maplibre-gl")` (zero bundle emit).

/** Minimal view of the `GeoLeaf.plugins` registry queried before map init. */
interface PluginsRegistryLike {
    isLoaded?: (name: string) => boolean;
}

/** The `name` of the error `init()` throws when no engine is in reach — matched by the boot. */
const ENGINE_MISSING_ERROR = "GeoLeafEngineMissingError";

/** MapLibre GL JS adapter — implements `IMapAdapter`. One instance per map. */
export class MaplibreAdapter implements IMapAdapter {
    private _map: MaplibreMap | null = null;
    private _ready = false;
    /** What the MapLibre constructor threw in `init()` — read through `initError`. */
    private _initError: unknown = null;
    private _prevZoom = 0;
    private _controlIdCounter = 0;
    private readonly _controls: Map<string, MaplibreControl> = new Map();
    private readonly _layerRegistry = new MaplibreLayerRegistry();
    private readonly _openPopups: Set<MaplibrePopup> = new Set();
    private readonly _markers: Map<string, MaplibreMarker> = new Map();
    /** Each layer's filters, by owner — see {@link MaplibreAdapter._composeFilterSlots}. */
    private readonly _filterSlots: Map<string, Map<string, unknown>> = new Map();
    /** Engine layers built outside a layer's sub-layers that follow its filters (its labels). */
    private readonly _filterFollowers: Map<string, Set<string>> = new Map();
    /** The filter each sub-layer was built with — see {@link MaplibreAdapter._builtFilter}. */
    private readonly _builtFilters: Map<string, unknown> = new Map();
    /** What each GeoJSON layer was created with, and the style set on it since — see `_growLayer`. */
    private readonly _createdWith: Map<
        string,
        { options: GeoLeafLayerOptions | undefined; style?: GeoLeafStyleOptions }
    > = new Map();
    /** The proportional symbols the layers wear, and their anchor sources. */
    private readonly _proportional = new ProportionalSymbols();
    /** Engine ids placed outside this adapter and declared to it, by declarer. */
    private readonly _declaredStyleIds: Map<string, Required<DeclaredStyleIds>> = new Map();

    // Named handler refs — stored so destroy() can deregister them explicitly.
    private readonly _handleLoad = (): void => {
        // Once per map: the boot's reveal announces it too (`kernel/events/map-ready.ts`).
        announceMapReady(this);
    };
    private readonly _handleZoomStart = (): void => {
        if (this._map) this._prevZoom = this._map.getZoom();
    };
    private readonly _handleZoomEnd = (): void => {
        if (!this._map) return;
        const c = this._map.getCenter();
        dispatchGeoLeafEvent("geoleaf:map:zoom", {
            zoom: this._map.getZoom(),
            oldZoom: this._prevZoom,
            center: { lat: c.lat, lng: c.lng },
        });
    };
    private readonly _handleMoveEnd = (): void => {
        if (!this._map) return;
        const c = this._map.getCenter();
        dispatchGeoLeafEvent("geoleaf:map:move", {
            center: { lat: c.lat, lng: c.lng },
            zoom: this._map.getZoom(),
        });
    };

    // ── Initialisation ────────────────────────────────────────────────────────

    init(options: MapInitOptions): void {
        if (this._ready) throw new Error("MaplibreAdapter: init() has already been called.");
        // Named BEFORE anything reads the engine: without it, `new maplibregl.Map` threw a bare
        // ReferenceError that the boot could only report as `reason: "map"` — the answer it also
        // gives for a missing container.
        if (!MaplibreAdapter.hasEngine()) {
            const err = new Error(
                "MaplibreAdapter: MapLibre GL JS was not found. MapLibre 6 no longer sets " +
                    "`globalThis.maplibregl`: pass the engine to `GeoLeaf.boot({ maplibregl })` " +
                    "or `GeoLeaf.mount(el, { maplibregl })`, or assign it to `globalThis.maplibregl`."
            );
            err.name = ENGINE_MISSING_ERROR;
            this._initError = err;
            throw err;
        }
        // pmtiles:// — registered BEFORE the map exists: MapLibre resolves protocols at
        // source load, and a basemap declared in the initial style would race a later
        // registration. The library itself loads lazily, on the first pmtiles:// request.
        registerPmtilesProtocol();
        const maxBoundsRaw = options["maxBounds"] as GeoLeafBounds | undefined;
        // Auto-activate preserveDrawingBuffer when the print plugin is registered before map init.
        // Also honoured via explicit opt-in `mapOptions.preserveDrawingBuffer`.
        const _plugins = getGeoLeaf()?.plugins as PluginsRegistryLike | undefined;
        const _printRegistered = _plugins?.isLoaded?.("print") === true;
        try {
            this._map = new maplibregl.Map({
                container: options.container,
                style: { version: 8 as const, sources: {}, layers: [] },
                center: options.center ? toMapLibreLngLat(options.center) : [0, 0],
                zoom: options.zoom ?? 5,
                // `MapOptions` is declared outside this repo: we cannot widen it, so we build
                // by conditional insertion — the idiom this literal already uses three lines
                // below for `preserveDrawingBuffer`.
                ...(options.minZoom !== undefined && { minZoom: options.minZoom }),
                ...(options.maxZoom !== undefined && { maxZoom: options.maxZoom }),
                maxPitch: options.maxPitch ?? 80,
                // Through its OWN converter: a limit spanning a full turn of longitude makes the
                // engine throw here, and the map is never created.
                ...(maxBoundsRaw && { maxBounds: toMapLibreMaxBounds(maxBoundsRaw) }),
                // 🛑 THE BASEMAP CREDIT IS SHOWN — by the core's own control, added right after
                // construction (`CoreAttributionControl`), not by the engine's: the engine's
                // hands each credit as a string to `DOMParser`, which a host enforcing Trusted
                // Types refuses. Same markup, same rules as the engine's default — expanded at
                // load, folded at the first drag at most 640 px wide, always expanded wider —
                // which is what the providers' terms ask for.
                attributionControl: false,
                // The engine's own labels (map name, popup close, controls) in the page's
                // language — English otherwise. Read at construction only; see the module.
                locale: buildMaplibreLocale(),
                // 🛑 UNDER `canvasContextAttributes`: that is where the engine reads it. Passed
                // at the top level it was ignored without a word — a spread escapes the
                // excess-property check — and a context asked to keep its buffer did not.
                ...((options.preserveDrawingBuffer || _printRegistered) && {
                    canvasContextAttributes: { preserveDrawingBuffer: true },
                }),
            });
        } catch (err) {
            // Kept, then rethrown: the facade reduces a failed construction to `null`, and this
            // is what still lets the boot say WHY — MapLibre 6 throws `GPUInitializationError`
            // when the browser cannot create a WebGL2 context.
            this._initError = err;
            throw err;
        }
        // Before any layer exists: the engine asks this before it reports a profile icon missing.
        installSpriteImageResolver(this._map);
        // First control of the bottom-right corner, as the engine's own was: added before any
        // other, it stays the bottom-most there.
        this._map.addControl(new CoreAttributionControl(), "bottom-right");
        // On a phone the expanded basemap credit covered the bottom-left controls.
        watchAttributionClearance(this._map);
        if (options.bounds)
            this._map.fitBounds(toMapLibreBounds(options.bounds), { animate: false });
        this._ready = true;
        this._bindEvents();
    }

    isReady(): boolean {
        return this._ready;
    }

    /**
     * The error the MapLibre constructor threw during `init()`, or `null`.
     *
     * The facade turns a failed construction into `null`; this is what lets the boot still
     * name the cause.
     */
    get initError(): unknown {
        return this._initError;
    }

    /**
     * Whether `error` is MapLibre's `GPUInitializationError` — thrown when the browser cannot
     * create the WebGL2 context MapLibre 6 requires.
     *
     * The class is matched when the MapLibre global exposes it; the `name` is the fallback for
     * a build or a test double that does not.
     *
     * @param error - Whatever the map construction threw.
     * @returns `true` for a WebGL2 context failure.
     */
    static isGpuInitializationError(error: unknown): boolean {
        // The ambient global the adapter builds with. A test double or another MapLibre build
        // may lack the class, hence the lookup before `instanceof` — and no assertion needed.
        const ctor: unknown =
            typeof maplibregl === "undefined" ? undefined : maplibregl.GPUInitializationError;
        if (typeof ctor === "function" && error instanceof ctor) return true;
        return error instanceof Error && error.name === "GPUInitializationError";
    }

    /**
     * Whether a MapLibre GL JS engine is in reach — the ambient `maplibregl` global the adapter
     * builds with, carrying a `Map` constructor.
     *
     * @returns `false` when no engine was installed, `true` otherwise.
     */
    static hasEngine(): boolean {
        return typeof maplibregl !== "undefined" && typeof maplibregl?.Map === "function";
    }

    /**
     * Whether `error` is the one {@link MaplibreAdapter.init} throws when no engine is in reach
     * (see {@link MaplibreAdapter.hasEngine}).
     *
     * @param error - Whatever the map construction threw.
     * @returns `true` for a missing engine.
     */
    static isEngineMissingError(error: unknown): boolean {
        return error instanceof Error && error.name === ENGINE_MISSING_ERROR;
    }

    /** Destroys the map instance and releases all resources. After destroy(), no other method may be called. */
    destroy(): void {
        this._ready = false;
        if (this._map) {
            // Detach delegated layer listeners (feature/POI/cluster binders) before
            // removing named handlers, so nothing survives into a re-init.
            flushMapCleanups(this._map);
            // Deregister named handlers before remove() to prevent listener leaks
            // when the same adapter instance is destroyed and re-initialised.
            this._map.off("load", this._handleLoad);
            this._map.off("zoomstart", this._handleZoomStart);
            this._map.off("zoomend", this._handleZoomEnd);
            this._map.off("moveend", this._handleMoveEnd);
            this._map.remove();
            this._map = null;
        }
        // Cleanup DOM markers
        for (const marker of this._markers.values()) {
            marker.remove();
        }
        this._markers.clear();
        this._filterSlots.clear();
        this._filterFollowers.clear();
        this._builtFilters.clear();
        this._declaredStyleIds.clear();
        this._controls.clear();
        this._layerRegistry.clear();
        this._openPopups.clear();
        this._wrapperMap.clear();
        this._sentinelCreated = false;
    }

    // ── View / Navigation ─────────────────────────────────────────────────────

    setView(center: GeoLeafLatLng, zoom: number): void {
        this._requireMap().jumpTo({ center: toMapLibreLngLat(center), zoom });
    }

    getCenter(): GeoLeafLatLng {
        return fromMapLibreLngLat(this._requireMap().getCenter());
    }

    getZoom(): number {
        return this._requireMap().getZoom();
    }

    setZoom(zoom: number): void {
        this._requireMap().jumpTo({ zoom });
    }

    panTo(center: GeoLeafLatLng): void {
        this._requireMap().easeTo({ center: toMapLibreLngLat(center) });
    }

    flyTo(center: GeoLeafLatLng, zoom?: number): void {
        const opts: FlyToOptions = { center: toMapLibreLngLat(center) };
        if (zoom !== undefined) opts.zoom = zoom;
        this._requireMap().flyTo(opts);
    }

    fitBounds(
        bounds: GeoLeafBounds,
        options?: {
            padding?: GeoLeafPoint | Record<string, number>;
            animate?: boolean;
            maxZoom?: number;
        }
    ): void {
        const mlOpts: FitBoundsOptions = {};
        if (options?.padding) {
            const p = options.padding as Record<string, number>;
            if (typeof p.top === "number" || typeof p.bottom === "number") {
                // MapLibre {top, bottom, left, right} format — pass through
                mlOpts.padding = {
                    top: p.top ?? 0,
                    bottom: p.bottom ?? 0,
                    left: p.left ?? 0,
                    right: p.right ?? 0,
                };
            } else {
                // GeoLeafPoint {x, y} → symmetric conversion
                mlOpts.padding = {
                    top: p.y ?? 0,
                    bottom: p.y ?? 0,
                    left: p.x ?? 0,
                    right: p.x ?? 0,
                };
            }
        }
        if (options?.animate === false) mlOpts.animate = false;
        if (typeof options?.maxZoom === "number" && Number.isFinite(options.maxZoom)) {
            mlOpts.maxZoom = options.maxZoom;
        }
        const map = this._requireMap();
        // 🛑 A FRAMING IS NOT A CHANGE OF VIEWPOINT. `fitBounds` computes a camera from scratch
        // and, given no `pitch`/`bearing`, applies ZERO — silently redressing a tilted map and
        // CUTTING any camera animation in flight. Measured on a plain boot: a basemap declaring
        // `terrain.default3D` posted `easeTo({ pitch: 60 })`, the reveal's own re-framing landed
        // ~120 ms later (`app/init-reveal.ts`), and the camera settled at the requested 60° once
        // in six runs — at 6–9° the other five. The user's "Relief 3D" basemap stayed flat, with
        // the terrain on and nothing logged. Carrying the current angle over makes a re-framing
        // answer the question it is asked: WHAT is on screen, never from which angle.
        //
        // ⚠️ `init()` does NOT go through here, deliberately: it ESTABLISHES the first camera,
        // where MapLibre's zero is the right answer.
        if (typeof map.getPitch === "function") mlOpts.pitch = map.getPitch();
        if (typeof map.getBearing === "function") mlOpts.bearing = map.getBearing();
        map.fitBounds(toMapLibreBounds(bounds), mlOpts);
    }

    getBounds(): GeoLeafBounds {
        return fromMapLibreBounds(this._requireMap().getBounds());
    }

    // ── Events ────────────────────────────────────────────────────────────────

    /** Handler → event → attached wrapper. See `maplibre-event-wrappers.ts`. */
    private readonly _wrapperMap: EventWrapperMap = createEventWrapperMap();

    on(event: MapEvent, handler: (e: unknown) => void): void {
        attachWrappedHandler(this._requireMap(), this._wrapperMap, event, handler);
    }

    off(event: MapEvent, handler: (e: unknown) => void): void {
        detachWrappedHandler(this._requireMap(), this._wrapperMap, event, handler);
    }

    once(event: MapEvent, handler: (e: unknown) => void): void {
        const map = this._requireMap();
        // MapLibre types `once` as a SINGLE signature returning `this | Promise<any>`
        // (maplibre-gl.d.ts), not as overloads. The promise branch only exists
        // when `listener` is omitted; passing one returns `this` at runtime. `void` is
        // therefore accurate here — there is no promise to await, only an imprecise
        // upstream type.
        void map.once(event, handler as MaplibreEventListener);
    }

    // ── Layers ────────────────────────────────────────────────────────────────

    /** Creates a GeoJSON source + fill/line/circle sub-layers for the given data. */
    addGeoJSONLayer(id: string, data: unknown, options?: GeoLeafLayerOptions): void {
        buildGeoJSONLayer(
            this._requireMap(),
            this._layerRegistry,
            () => this._ensureSentinel(),
            id,
            data,
            options
        );
        this._createdWith.set(id, { options });
        this._wearProportional(
            id,
            options?.proportional as GeoLeafStyleOptions["proportional"],
            data
        );
        // Taxonomy POI icons: the symbol sub-layer's `icon-image` reads `symbolId`
        // (injected by the GeoJSON loader). Ensure the profile sprite + its MapLibre
        // images are registered — idempotent, no-op without symbolId features.
        ensureLayerSpriteIcons(this._map, data);
    }

    /** The `label` a GeoJSON layer was added with — see `IMapAdapter.getLayerLabel`. */
    getLayerLabel(id: string): string | null {
        const label = this._createdWith.get(id)?.options?.label;
        return typeof label === "string" && label.trim() ? label.trim() : null;
    }

    /**
     * Adds a native vector-tile source + its styled sub-layers (socle B.1). The
     * `vector-tiles` capability resolves config/style and delegates rendering here,
     * mirroring `addGeoJSONLayer`. Returns the created sub-layer ids for the caller
     * to bind interactions and record in shared state.
     */
    addVectorTileLayer(layerId: string, spec: VectorTileLayerSpec): string[] {
        return buildVectorTileLayer(
            this._requireMap(),
            this._layerRegistry,
            () => this._ensureSentinel(),
            layerId,
            spec
        );
    }

    /** Adds a raster layer at its rank — see `IMapAdapter.addRasterLayer`. */
    addRasterLayer(layerId: string, spec: RasterLayerSpec): string[] {
        return buildRasterLayer(
            this._requireMap(),
            this._layerRegistry,
            () => this._ensureSentinel(),
            layerId,
            spec
        );
    }

    /** Sets a raster layer's opacity — see `IMapAdapter.setRasterOpacity`. */
    setRasterOpacity(layerId: string, opacity: number): boolean {
        return setRasterLayerOpacity(this._requireMap(), this._layerRegistry, layerId, opacity);
    }

    /** Updates the paint of an existing vector-tile layer's sub-layers. */
    updateVectorTileLayerStyle(
        layerId: string,
        subLayerIds: string[],
        style: VectorTileStyleInput
    ): void {
        applyVectorTileLayerStyle(this._requireMap(), layerId, subLayerIds, style);
    }

    /**
     * Removes all MapLibre layers and the source for the given GeoLeaf layer.
     */
    removeLayer(id: string): void {
        const map = this._requireMap();
        const entry = this._layerRegistry.get(id);
        if (!entry) return;

        for (const subId of entry.subLayerIds) {
            if (map.getLayer(subId)) map.removeLayer(subId);
            this._builtFilters.delete(subId);
        }
        if (map.getSource(entry.sourceId)) {
            map.removeSource(entry.sourceId);
        }
        this._proportional.drop(map, id);
        // The layer's hatch patterns go with it — off the map, and out of what a style
        // change puts back.
        removeHatchPatterns(map, id);
        this._layerRegistry.unregister(id);
        // A layer created again under this id starts with no filter.
        this._filterSlots.delete(id);
        for (const subId of this._filterFollowers.get(id) ?? []) this._builtFilters.delete(subId);
        this._filterFollowers.delete(id);
        this._createdWith.delete(id);
    }

    /** Returns `true` if the layer is registered in the adapter. */
    hasLayer(id: string): boolean {
        return this._layerRegistry.has(id);
    }

    /** Shows all sub-layers for the given GeoLeaf layer. */
    showLayer(id: string): void {
        const map = this._requireMap();
        const subIds = this._layerRegistry.getSubLayerIds(id);
        for (const subId of subIds) {
            if (map.getLayer(subId)) {
                map.setLayoutProperty(subId, "visibility", "visible");
            }
        }
        this._layerRegistry.setVisible(id, true);
    }

    /** Hides all sub-layers for the given GeoLeaf layer. */
    hideLayer(id: string): void {
        const map = this._requireMap();
        const subIds = this._layerRegistry.getSubLayerIds(id);
        for (const subId of subIds) {
            if (map.getLayer(subId)) {
                map.setLayoutProperty(subId, "visibility", "none");
            }
        }
        this._layerRegistry.setVisible(id, false);
    }

    /** Replaces the GeoJSON data of an existing source. */
    updateLayerData(id: string, data: unknown): void {
        const map = this._requireMap();
        const entry = this._layerRegistry.get(id);
        if (!entry) return;
        const source = map.getSource(entry.sourceId) as GeoJSONSourceLike | undefined;
        this._growLayer(map, id, data);
        if (source && typeof source.setData === "function") {
            source.setData(data);
        }
        this._proportional.reanchor(map, id, data);
        // A layer created empty registered no image: the collection it was added with named
        // no icon. Same idempotent step as `addGeoJSONLayer` — no-op without `symbolId`.
        ensureLayerSpriteIcons(this._map, data);
    }

    /**
     * Applies a partial update to an existing source, and reports whether it took it.
     *
     * Returns `false` — never throws, never falls back on its own — whenever the live
     * source cannot address features by id. The caller owns the fallback because the
     * caller owns the whole collection; see the contract's note on why that placement
     * is what makes the fallback observable.
     *
     * ⚠️ The promise from `updateData` is dropped, exactly as `setData`'s already is
     * (it is `Promise<void>` too in MapLibre 6). The `catch` is a guard against a
     * FUTURE version rejecting: today `_dispatchWorkerUpdate` swallows everything into
     * an `ErrorEvent`, so this handler cannot fire. Said plainly here so the next
     * reader does not mistake it for a covered case.
     */
    applyDataDiff(id: string, diff: LayerDataDiff): boolean {
        const map = this._requireMap();
        const entry = this._layerRegistry.get(id);
        if (!entry) return false;
        const source = map.getSource(entry.sourceId) as GeoJSONSourceLike | undefined;
        if (!isDiffableSource(source)) return false;
        const sourceDiff = toSourceDiff(diff);
        if (!sourceDiff) return false;
        if (diff.add?.length) this._growLayer(map, id, { features: diff.add });
        void source
            ?.updateData?.(sourceDiff)
            .catch((err: unknown) => Log.error("[MaplibreAdapter] updateData rejected", err));
        this._proportional.reanchorDiff(map, id, sourceDiff);
        // The features a diff ADDS may name icons the engine holds no image for yet — same
        // idempotent step as a whole-collection write, no-op without `symbolId`.
        if (diff.add?.length) ensureLayerSpriteIcons(this._map, { features: diff.add });
        return true;
    }

    /**
     * Sets feature-state on a registered source's feature, targeted by its
     * promoted id. Used for reactive paint (POI sync badge, hover/selection halo)
     * without rebuilding the source data. No-op if the source is gone. The source
     * must declare `promoteId` for a string id to resolve.
     */
    setFeatureState(id: string, featureId: string | number, state: Record<string, unknown>): void {
        const map = this._requireMap();
        const sourceId = this._layerRegistry.get(id)?.sourceId ?? id;
        if (!map.getSource(sourceId)) return;
        map.setFeatureState({ source: sourceId, id: featureId }, state);
    }

    /** Applies a style to an existing layer by updating paint properties on each sub-layer. */
    setLayerStyle(id: string, style: GeoLeafStyleOptions): void {
        applyLayerStyle(this._requireMap(), this._layerRegistry, id, style);
        this._wearProportional(id, style.proportional);
        // Kept for a sub-layer added later: it is built from the creation's options, and
        // must then be repainted with the style the layer wears now.
        const created = this._createdWith.get(id);
        if (created) created.style = style;
    }

    /**
     * Completes a layer's sub-layers for the geometry it is about to receive, then brings
     * the new ones to the state its other sub-layers are in: the style set since the
     * creation, and the filters the layer carries — both live here, which is why the
     * builder (`growGeoJSONLayer`) leaves them to its caller.
     */
    private _growLayer(map: MaplibreMap, id: string, data: unknown): void {
        const created = this._createdWith.get(id);
        if (!created) return;
        const added = growGeoJSONLayer(map, this._layerRegistry, id, data, created.options);
        if (added.length === 0) return;
        if (created.style) applyLayerStyle(map, this._layerRegistry, id, created.style);
        const filter = this._activeFilter(id);
        if (filter == null) return;
        this._filterSubLayers(
            map,
            added.map((type) => toSubLayerId(id, type)),
            filter
        );
    }

    /**
     * Gives a layer the proportional symbols its style declares, or takes them off; a sub-layer
     * built for them draws the filters the layer carries, as a grown one does (`_growLayer`).
     */
    private _wearProportional(
        id: string,
        style: GeoLeafStyleOptions["proportional"],
        data?: unknown
    ): void {
        const map = this._requireMap();
        const subId = this._proportional.wear(map, this._layerRegistry, id, style, data);
        if (!subId) return;
        this._builtFilters.delete(subId);
        const filter = this._activeFilter(id);
        if (filter != null) this._filterSubLayers(map, [subId], filter);
    }

    // ── Layer filtering ──────────────────────────────────────────────────────

    /**
     * Applies `owner`'s filter expression to a registered layer's sub-layers, AND-ed with the
     * other owners' filters (`_composeFilterSlots`). For cluster groups, filters the
     * unclustered-point layer specifically. Pass `null` to clear `owner`'s filter — the other
     * owners' stay.
     *
     * 🛑 The caller's filter is COMPOSED with the filter each sub-layer was BUILT with, never
     * substituted for it. `setFilter` replaces a layer's filter wholesale, and the builders
     * put there predicates the drawing depends on: a typed sub-layer's geometry guard, a
     * clustered layer's `point_count` predicates (the unclustered circle, the bubbles, their
     * count), an icon sub-layer's `symbolId`. A plain assignment stripped them for as long as
     * a filter was active — a clustered layer drew its centroids as points and its points as
     * bubbles — and clearing it stripped them for good. The built filter is read from the
     * engine the first time a caller filters the sub-layer: until then, only the builders
     * have written it — a filter written through `getNativeMap()` before that is taken for
     * the built one, one written after is replaced.
     *
     * ⚠️ A bubble carries none of its points' properties — only `cluster`, `cluster_id`,
     * `point_count` and `point_count_abbreviated`. A filter that REQUIRES a property value
     * therefore hides every bubble; one that passes a feature lacking the property — such as
     * `hideFeatures`' exclusion — keeps them. The core's own filter re-feeds a clustered layer
     * instead (`geojson-filter.ts`).
     *
     * @param id - The layer.
     * @param filter - A MapLibre filter expression, or `null` to clear `owner`'s.
     * @param owner - Whose filter it is: `"filter"` (the default — the panel's and the
     *   visible subset's) or `"hidden"` (`GeoLeaf.Layers.hideFeatures`).
     */
    setLayerFilter(id: string, filter: unknown, owner = "filter"): void {
        const map = this._requireMap();
        filter = this._composeFilterSlots(id, owner, filter);

        // Every sub-layer, whatever built it — a vector-tile one included, built with no
        // filter: the caller's is then drawn as it is —, and the layers that follow them.
        const followers = this._filterFollowers.get(id) ?? [];
        this._filterSubLayers(
            map,
            [...this._layerRegistry.getSubLayerIds(id), ...followers],
            filter
        );
    }

    /**
     * Makes `subId`, built over `id`'s source outside its sub-layers — its labels — follow the
     * filters `id` carries, AND-ed with the one it was built with: the filters active now are
     * drawn at once, the later ones as they come (`setLayerFilter`).
     *
     * 🛑 Without it, a feature the GPU path filtered out kept its label: the label layer is
     * none of the registry's sub-layers, so the filter never reached it. Its builder removes and
     * re-adds it on each render, with a filter of its own — the tilt bound —, so the filter it
     * was built with is read again on each call.
     */
    followLayerFilter(id: string, subId: string): void {
        const map = this._requireMap();
        let followers = this._filterFollowers.get(id);
        if (!followers) this._filterFollowers.set(id, (followers = new Set<string>()));
        followers.add(subId);
        this._builtFilters.delete(subId);
        const filter = this._activeFilter(id);
        if (filter != null) this._filterSubLayers(map, [subId], filter);
    }

    /** What layer `id`'s filter owners draw together: one filter, all of them AND-ed, or `null`. */
    private _activeFilter(id: string): unknown {
        const active = [...(this._filterSlots.get(id)?.values() ?? [])];
        if (active.length === 0) return null;
        return active.length === 1 ? active[0] : ["all", ...active];
    }

    /** Draws `filter` on each of `subIds`, AND-ed with the filter the sub-layer was built with. */
    private _filterSubLayers(map: MaplibreMap, subIds: readonly string[], filter: unknown): void {
        for (const subId of subIds) {
            if (!map.getLayer(subId)) continue;
            const built = this._builtFilter(map, subId);
            const next = built == null ? filter : filter == null ? built : ["all", built, filter];
            map.setFilter(subId, (next ?? null) as MaplibreFilter);
        }
    }

    /**
     * The filter sub-layer `subId` was built with: read from the engine the first time a caller
     * filters it, then kept — from then on, the engine holds a composition.
     */
    private _builtFilter(map: MaplibreMap, subId: string): unknown {
        if (!this._builtFilters.has(subId)) {
            this._builtFilters.set(subId, map.getFilter(subId) ?? null);
        }
        return this._builtFilters.get(subId) ?? null;
    }

    /**
     * Records `filter` as `owner`'s on layer `id`, and returns what the layer must draw: the
     * one filter left, all of them AND-ed, or `null` when none is.
     *
     * 🛑 One filter per OWNER, because two callers write this layer's filter and neither may
     * erase the other: the panel's (and the visible subset's) under `"filter"`, the hidden
     * set of an edited feature under `"hidden"` (`GeoLeaf.Layers.hideFeatures`). With one
     * slot, selecting a feature under an active filter replaced it — every filtered-out
     * feature came back — and releasing it cleared the filter outright.
     */
    private _composeFilterSlots(id: string, owner: string, filter: unknown): unknown {
        let slots = this._filterSlots.get(id);
        if (!slots) this._filterSlots.set(id, (slots = new Map<string, unknown>()));
        if (filter == null) slots.delete(owner);
        else slots.set(owner, filter);
        return this._activeFilter(id);
    }

    /**
     * Sets the zoom range on every sub-layer of a registered layer.
     *
     * Iterates `getSubLayerIds` rather than `subLayerTypes`: only the former carries the
     * cluster sub-layers (they are registered via `customSubLayerIds`), and a cluster
     * left out of the range would keep rendering outside it.
     */
    setLayerZoomRange(id: string, minZoom: number | null, maxZoom: number | null): void {
        const subLayerIds = this._layerRegistry.getSubLayerIds(id);
        applyLayerZoomRange(this._requireMap(), subLayerIds, minZoom, maxZoom);
    }

    /**
     * Re-ranks a GeoJSON layer in place, and reports whether it did. The contract says where
     * the layer lands, what is kept and when the answer is `false`; the move itself is
     * `applyLayerZIndex`.
     */
    setLayerZIndex(id: string, zIndex: number): boolean {
        return applyLayerZIndex(this._requireMap(), this._layerRegistry, id, zIndex);
    }

    // ── Markers ──────────────────────────────────────────────────────────────

    /** Creates a DOM marker at the given position and adds it to the map. */
    createMarker(id: string, position: GeoLeafLatLng, options?: GeoLeafMarkerOptions): void {
        buildMarker(this._requireMap(), this._markers, id, position, options);
    }

    removeMarker(id: string): void {
        dropMarker(this._markers, id);
    }

    updateMarkerPosition(id: string, position: GeoLeafLatLng): void {
        moveMarker(this._markers, id, position);
    }

    /** Rotates an existing marker's icon. See the contract for why alignment matters. */
    setMarkerRotation(id: string, degrees: number): void {
        turnMarker(this._markers, id, degrees);
    }

    /**
     * Returns the native marker registered under `id`, or `null`.
     *
     * `maplibregl.Marker` structurally satisfies `GeoLeafMarkerHandle` (it exposes both
     * `getLngLat()` and `on()`), so the handle needs no wrapper — but the narrow return
     * type keeps the rest of the engine surface out of callers' reach.
     */
    getMarkerHandle(id: string): GeoLeafMarkerHandle | null {
        return this._markers.get(id) ?? null;
    }

    // ── Popups ───────────────────────────────────────────────────────────────

    /** Creates a popup (not opened — call `openPopup()` after). Content must be pre-sanitised. */
    createPopup(content: string | HTMLElement, options?: GeoLeafPopupOptions): unknown {
        const mlOpts: Record<string, unknown> = {};
        if (options?.maxWidth) mlOpts.maxWidth = `${options.maxWidth}px`;
        if (options?.minWidth) mlOpts.minWidth = `${options.minWidth}px`;
        if (options?.maxHeight) mlOpts.maxHeight = `${options.maxHeight}px`;
        if (typeof options?.closeOnClick === "boolean") mlOpts.closeOnClick = options.closeOnClick;
        if (options?.className) mlOpts.className = options.className;

        const popup = new maplibregl.Popup(mlOpts);
        if (typeof content === "string") {
            popup.setHTML(content);
        } else {
            popup.setDOMContent(content);
        }
        return popup;
    }

    openPopup(popup: unknown, position?: GeoLeafLatLng): void {
        const map = this._requireMap();
        const p = popup as MaplibrePopup;
        if (position) {
            p.setLngLat(toMapLibreLngLat(position));
        }
        p.addTo(map);
        this._openPopups.add(p);

        // Auto-remove from tracking when the popup is closed by the user.
        // See the `once()` note above: listener supplied ⇒ returns `this`, not a promise.
        void p.once("close", () => {
            this._openPopups.delete(p);
        });
    }

    closePopup(popup?: unknown): void {
        if (popup) {
            const p = popup as MaplibrePopup;
            p.remove();
            this._openPopups.delete(p);
        } else {
            for (const p of this._openPopups) {
                p.remove();
            }
            this._openPopups.clear();
        }
    }

    // ── Controls ──────────────────────────────────────────────────────────────

    /** Adds a control (HTMLElement or native IControl) at the given position. */
    addControl(control: unknown, position: GeoLeafControlPosition): GeoLeafControl {
        const map = this._requireMap();

        const mlControl = this._resolveControl(control, position);
        const mlPosition = (POSITION_MAP[position] || "top-right") as ControlPosition;
        map.addControl(mlControl, mlPosition);

        const controlId = `ctrl_${++this._controlIdCounter}`;
        this._controls.set(controlId, mlControl);

        return {
            position,
            remove: () => {
                this._map?.removeControl(mlControl);
                this._controls.delete(controlId);
            },
        };
    }

    removeControl(control: GeoLeafControl): void {
        this._assertReady();
        control.remove();
    }

    // ── Keyboard access to the map (see maplibre-view-access.ts) ─────────────

    queryRenderedEntities(layerIds?: readonly string[]): GeoLeafRenderedEntity[] {
        return viewAccess.queryRenderedEntities(this._requireMap(), this._layerRegistry, layerIds);
    }

    getClusterExpansionZoom(layerId: string, clusterId: number): Promise<number> {
        const map = this._requireMap();
        return viewAccess.getClusterExpansionZoom(map, this._layerRegistry, layerId, clusterId);
    }

    getBearing(): number {
        return this._requireMap().getBearing();
    }

    getPitch(): number {
        return this._requireMap().getPitch();
    }

    resetNorthPitch(): void {
        viewAccess.resetNorthPitch(this._requireMap());
    }

    panBy(dx: number, dy: number): void {
        viewAccess.panBy(this._requireMap(), dx, dy);
    }

    // ── Utilities ─────────────────────────────────────────────────────────────

    latLngToPoint(latlng: GeoLeafLatLng): GeoLeafPoint {
        const pt = this._requireMap().project(toMapLibreLngLat(latlng));
        return { x: pt.x, y: pt.y };
    }

    pointToLatLng(point: GeoLeafPoint): GeoLeafLatLng {
        const ll = this._requireMap().unproject([point.x, point.y]);
        return fromMapLibreLngLat(ll);
    }

    getContainer(): HTMLElement {
        return this._requireMap().getContainer();
    }

    /**
     * Returns the WebGL drawing canvas.
     *
     * The element cursor changes must target — see the contract for why `getContainer()`
     * is not a substitute.
     */
    getCanvas(): HTMLCanvasElement {
        return this._requireMap().getCanvas();
    }

    /**
     * Re-reads the container size and resizes the WebGL drawing buffer.
     *
     * The third of the three gestures `resize` needs: declaring it on the contract and
     * calling it from `reattach()` is not enough — without an implementation the call
     * lands on `undefined` and, the member being optional, does so in SILENCE.
     */
    resize(): void {
        this._requireMap().resize();
    }

    /** Escape hatch — returns the underlying `maplibregl.Map` instance. */
    getNativeMap(): MaplibreMap | null {
        return this._map;
    }

    // ── Exclusive mode ───────────────────────────────────────────────────────

    /**
     * Enters exclusive mode, painting `cursor` on the canvas when given. The contract says
     * what the mode stops and why there is no token; the bookkeeping is `armToolCursor`'s.
     */
    enterExclusiveMode(cursor?: string): void {
        armToolCursor(this._requireMap(), cursor);
    }

    /**
     * Exits exclusive mode, restoring a cursor the entry painted. A no-op on a map not yet
     * created or already destroyed: a tool's teardown must not throw for that.
     */
    exitExclusiveMode(): void {
        if (this._map) disarmToolCursor(this._map);
    }

    /** Whether a tool holds exclusive mode; `false` while there is no map. */
    isExclusiveMode(): boolean {
        return this._map ? readExclusiveMode(this._map) : false;
    }

    // ── Private helpers ───────────────────────────────────────────────────────

    private _assertReady(): void {
        if (!this._ready || !this._map) {
            throw new Error("MaplibreAdapter: map is not ready. Call init() first.");
        }
    }

    /**
     * Returns the live MapLibre map after asserting readiness.
     * Centralises the non-null narrowing so callers avoid scattered `!` operators;
     * `_assertReady()` throws before this returns when the map is absent.
     */
    private _requireMap(): MaplibreMap {
        this._assertReady();
        // Safe: `_assertReady()` throws above when `_map` is null.
        return this._map as MaplibreMap;
    }

    private _bindEvents(): void {
        const map = this._requireMap();
        map.on("load", this._handleLoad);
        map.on("zoomstart", this._handleZoomStart);
        map.on("zoomend", this._handleZoomEnd);
        map.on("moveend", this._handleMoveEnd);
    }

    private _resolveControl(control: unknown, _position: GeoLeafControlPosition): MaplibreControl {
        if (isElement(control)) {
            // MapLibre's `removeControl()` only calls `onRemove()`: leaving the DOM is the
            // control's job. A no-op here left every removed GeoLeaf control on screen, for
            // each one that relied on `handle.remove()` (branding, theme-toggle, geolocation).
            // `remove()` on an already-detached element is a no-op, so controls that also
            // detach their own container (scale, coordinates) stay correct.
            return { onAdd: () => control, onRemove: () => control.remove() };
        }
        return control as MaplibreControl;
    }

    // ── Sentinel ─────────────────────────────────────────────────────────────

    private _sentinelCreated = false;
    private _ensureSentinel(): void {
        if (this._sentinelCreated) return;
        const map = this._requireMap();
        if (map.getLayer(SENTINEL_POI)) {
            this._sentinelCreated = true;
            return;
        }
        map.addLayer({
            id: SENTINEL_POI,
            type: "background",
            paint: { "background-opacity": 0 },
        });
        this._sentinelCreated = true;
    }

    /**
     * Builds a `transformStyle` callback that preserves the GeoLeaf-owned sources
     * and layers across a `map.setStyle()` basemap swap, so they survive natively
     * instead of being torn down and re-injected from JS (the former
     * `geoleaf:style:rebuild` dance — audit redundancy #1).
     *
     * What GeoLeaf owns — the layer registry (GeoJSON sub-layers + sources), the POI
     * cluster ids, the sentinel z-anchor, and what code outside the adapter declared through
     * {@link declareOwnedStyleIds} — is read when MapLibre RUNS the callback, not here. For a
     * style given by URL that is once the style has downloaded, and the layers created in
     * between must be carried too.
     *
     * 🛑 Never `null`, even with nothing owned and no credit declared: an empty registry
     * NOW says nothing about the registry when the style lands. Returning `null` handed
     * the caller a plain `setStyle()`, which diffs the arriving style all the same and
     * erased every layer created during the download — the boot of a vector default
     * basemap, whose data layers land exactly then.
     *
     * Called by the basemap registry immediately before `setStyle()`.
     *
     * @param options - The incoming basemap's declared credit, set on its sources that carry
     *   none — from the very first style load.
     * @returns The transform.
     */
    buildStyleChangeTransform(options: StyleTransformOptions = {}): StyleTransform {
        return buildGeoLeafStyleTransform(() => this._ownedStyleIds(), options);
    }

    /**
     * Declares engine layers and sources placed on the map outside this adapter, so that a
     * basemap swap carries them. See the contract: keyed by `owner`, `null` withdraws, read
     * when the swap runs, forgotten on `destroy()`.
     *
     * @param owner - The declarer's key; a new call under it replaces its ids.
     * @param ids - The engine ids to carry, or `null` to withdraw.
     */
    declareOwnedStyleIds(owner: string, ids: DeclaredStyleIds | null): void {
        if (ids === null) {
            this._declaredStyleIds.delete(owner);
            return;
        }
        // Copied: the caller keeps its arrays, and a later mutation of them is not a declaration.
        this._declaredStyleIds.set(owner, {
            layerIds: [...(ids.layerIds ?? [])],
            sourceIds: [...(ids.sourceIds ?? [])],
        });
    }

    /**
     * The MapLibre ids GeoLeaf owns at this moment: every registered layer's sub-layers and
     * source, the sentinel, and what code outside the adapter declared.
     */
    private _ownedStyleIds() {
        const layerIds = new Set<string>();
        const sourceIds = new Set<string>();
        for (const layerId of this._layerRegistry.getAllLayerIds()) {
            const entry = this._layerRegistry.get(layerId);
            if (!entry) continue;
            for (const subId of entry.subLayerIds) layerIds.add(subId);
            sourceIds.add(entry.sourceId);
        }
        // The sentinel is added directly (not via the registry) but must be carried
        // over so its z-order boundary between GeoJSON and POI layers is preserved.
        if (this._sentinelCreated) layerIds.add(SENTINEL_POI);
        for (const declared of this._declaredStyleIds.values()) {
            for (const lid of declared.layerIds) layerIds.add(lid);
            for (const sid of declared.sourceIds) sourceIds.add(sid);
        }
        return { layerIds, sourceIds };
    }

    /**
     * Puts back the runtime images a `map.setStyle()` may have left behind: the hatch
     * patterns, then the POI sprite icons.
     *
     * The `transformStyle` merge (see {@link buildStyleChangeTransform}) carries sources and
     * layers. Images added via `map.addImage()` are not part of the style spec, and what
     * becomes of them depends on the engine: a style change it can DIFF keeps them, one it
     * cannot — it then rebuilds the style from scratch — starts with an empty image store.
     * Both steps only add what is missing, so they cost nothing on the first path.
     *
     * The sprite step is skipped when no profile sprite is present, so sprite-less profiles
     * pay nothing and log no warning; the hatch step runs regardless.
     *
     * Called by the basemap registry inside the post-swap `style.load` handler.
     */
    reregisterStyleImages(): void {
        if (!this._map) return;
        reregisterHatchPatterns(this._map);
        if (!hasProfileSprite()) return;
        void registerSpriteIcons(this._map).catch((err) =>
            Log.warn("[POI] sprite re-registration failed:", err)
        );
    }

    /** Returns the layer registry (read-only, for popup-tooltip event binding). */
    getLayerRegistry(): MaplibreLayerRegistry {
        return this._layerRegistry;
    }
}
