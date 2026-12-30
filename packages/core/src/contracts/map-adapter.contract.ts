/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Contract — Map Adapter (public type boundary)
 *
 * The `IMapAdapter` interface abstracting all map-engine operations (MapLibre GL JS).
 * The value types it is expressed in live in `./map-adapter.types.ts` and are re-exported
 * below, so this module stays the single import surface for adapter consumers.
 *
 * No `maplibregl.*` type must ever appear in this file.
 */

import type {
    GeoLeafLatLng,
    GeoLeafBounds,
    GeoLeafPoint,
    MapInitOptions,
    MapEvent,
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
} from "./map-adapter.types.js";
import type { VectorTileLayerSpec, VectorTileStyleInput } from "./vector-tiles.contract.js";
import type { RasterLayerSpec } from "./raster-layer.contract.js";

// The value types keep being reachable from this module: splitting the file must not
// ripple into the call sites that import them from `map-adapter.contract.js`.
// `export type *`, never a bare `export *` — the latter emits a runtime re-export, which
// the contracts-purity gate rejects: a contract must erase completely at compile time.
export type * from "./map-adapter.types.js";

// ─── IMapAdapter ──────────────────────────────────────────────────────────────

/**
 * Engine-agnostic map adapter interface.
 *
 * `MaplibreAdapter` implements this interface. All GeoLeaf modules interact
 * with the map exclusively through this interface — no `maplibregl.*`
 * references outside of the adapter implementation.
 *
 * **Id-based management:** Layers, markers, and cluster groups are managed by
 * string identifiers. The adapter stores native engine objects internally —
 * callers never interact with MapLibre overlays directly.
 *
 * **Opaque handles:** `createPopup()` returns `unknown` because the underlying
 * type differs between engines. Callers must treat popup handles as opaque and
 * pass them back to `openPopup()` / `closePopup()`.
 *
 * @example
 * ```typescript
 * // In a module's init():
 * adapter.init({ container: 'map', center: { lat: 45.76, lng: 4.83 }, zoom: 13 });
 * adapter.on('zoomend', () => console.log('zoom:', adapter.getZoom()));
 * ```
 */
export interface IMapAdapter {
    // ── Initialisation ────────────────────────────────────────────────────────

    /**
     * Creates and mounts the map inside the given container.
     * Must be called exactly once before any other method.
     *
     * @param options - Map creation options.
     */
    init(options: MapInitOptions): void;

    /**
     * Returns `true` after `init()` has completed successfully.
     * Methods that depend on a live map instance should guard on this flag.
     */
    isReady(): boolean;

    /**
     * Destroys the map instance and releases all associated resources.
     * After `destroy()`, no other methods may be called.
     */
    destroy(): void;

    // ── View / Navigation ─────────────────────────────────────────────────────

    /**
     * Sets the map center and zoom level without animation.
     *
     * @param center - New geographic center.
     * @param zoom - New zoom level.
     * @param angle - The rotation and the tilt to take with them, in degrees. Each one left out
     *   keeps the map's own.
     */
    setView(
        center: GeoLeafLatLng,
        zoom: number,
        angle?: { bearing?: number; pitch?: number }
    ): void;

    /**
     * Returns the current geographic center of the map viewport.
     */
    getCenter(): GeoLeafLatLng;

    /**
     * Returns the current zoom level.
     */
    getZoom(): number;

    /**
     * Sets the zoom level without changing the center.
     *
     * @param zoom - New zoom level.
     */
    setZoom(zoom: number): void;

    /**
     * Pans the map to the given center without changing the zoom level.
     *
     * MapLibre uses `easeTo()` without zoom change.
     *
     * @param center - Target geographic center.
     */
    panTo(center: GeoLeafLatLng): void;

    /**
     * Smoothly animates the viewport to the target center and zoom level.
     *
     * @param center - Target geographic center.
     * @param zoom - Target zoom level (optional — keeps current zoom when omitted).
     */
    flyTo(center: GeoLeafLatLng, zoom?: number): void;

    /**
     * Adjusts the viewport to fit the given bounding box.
     *
     * @param bounds - Geographic area to fit.
     * @param options - `padding`: room kept around the bounds, in screen pixels. `animate`:
     *   `false` to jump. `maxZoom`: a ceiling on the zoom the framing may reach — a small
     *   area is then shown from further away instead of filling the viewport.
     */
    fitBounds(
        bounds: GeoLeafBounds,
        options?: { padding?: GeoLeafPoint; animate?: boolean; maxZoom?: number }
    ): void;

    /**
     * Returns the current viewport as a geographic bounding box.
     */
    getBounds(): GeoLeafBounds;

    // ── Events ────────────────────────────────────────────────────────────────

    /**
     * Subscribes to a map event.
     *
     * The handler receives an engine-specific event object (`unknown`).
     * Adapters normalise geographic coordinates to `GeoLeafLatLng` within
     * the event object where applicable.
     *
     * @param event - Event type token.
     * @param handler - Callback invoked on each occurrence.
     */
    on(event: MapEvent, handler: (e: unknown) => void): void;

    /**
     * Unsubscribes a previously registered event handler.
     * Silently does nothing if the handler was not registered.
     *
     * @param event - Event type token.
     * @param handler - The exact function reference passed to `on()`.
     */
    off(event: MapEvent, handler: (e: unknown) => void): void;

    /**
     * Subscribes to a map event for a single occurrence, then auto-unsubscribes.
     *
     * @param event - Event type token.
     * @param handler - Callback invoked on the first occurrence.
     */
    once(event: MapEvent, handler: (e: unknown) => void): void;

    // ── Layers ────────────────────────────────────────────────────────────────

    /**
     * Creates a GeoJSON layer from raw GeoJSON data and adds it to the map.
     *
     * The adapter stores the layer internally keyed by `id`. Use `removeLayer()`,
     * `showLayer()` / `hideLayer()`, `updateLayerData()`, and `setLayerStyle()` to
     * manage it afterwards. The MapLibre adapter throws when `id` is already taken.
     *
     * @param id - Unique layer identifier.
     * @param data - GeoJSON data (`FeatureCollection`, `Feature`, or `Geometry`). The adapter
     *   does not validate it: it is handed to the engine's GeoJSON source as it is.
     * @param options - Optional layer display options. `options.label` names the layer for a
     *   reader — see {@link IMapAdapter.getLayerLabel}.
     */
    addGeoJSONLayer(id: string, data: unknown, options?: GeoLeafLayerOptions): void;

    /**
     * The name a GeoJSON layer was added with — the `label` option of `addGeoJSONLayer`.
     *
     * It is what names a layer no profile declares (a zone a plugin computed, an imported file)
     * wherever layers are listed: without it, such a list can only show the identifier. The
     * label is forgotten when the layer is removed.
     *
     * Optional, like {@link IMapAdapter.setLayerZIndex}: call it as
     * `adapter.getLayerLabel?.(id) ?? id`, so that an adapter without it — an older core, a test
     * double — reads as « no label ».
     *
     * @param id - Layer identifier.
     * @returns The label, trimmed; `null` when `id` names no GeoJSON layer of this adapter, or
     *   the layer was added without a `label` that is a non-blank string.
     * @since 3.32.0
     * @example
     * adapter.addGeoJSONLayer("zone-10", data, { label: "10 min on foot" });
     * const title = adapter.getLayerLabel?.("zone-10") ?? "zone-10"; // "10 min on foot"
     */
    getLayerLabel?(id: string): string | null;

    /**
     * Removes the layer identified by `id` from the map and disposes it.
     *
     * @param id - The layer identifier used in `addGeoJSONLayer()`.
     */
    removeLayer(id: string): void;

    /**
     * Returns `true` if a layer with the given id is currently managed by the adapter.
     *
     * @param id - Layer identifier to check.
     */
    hasLayer(id: string): boolean;

    /**
     * Shows a previously hidden layer.
     *
     * @param id - Layer identifier.
     */
    showLayer(id: string): void;

    /**
     * Hides a layer without removing it from the adapter's internal registry.
     *
     * @param id - Layer identifier.
     */
    hideLayer(id: string): void;

    /**
     * Replaces the GeoJSON data of an existing layer.
     *
     * Internally clears the current features and adds the new data.
     * The layer keeps its id, options, and style.
     *
     * @param id - Layer identifier.
     * @param data - New GeoJSON data (`FeatureCollection`, `Feature`, or `Geometry`).
     */
    updateLayerData(id: string, data: unknown): void;

    /**
     * Applies a {@link LayerDataDiff} to an existing layer — what MOVED, instead of
     * the whole collection — and reports whether it took it.
     *
     * 🛑 **The return value is the whole point, and it is a BOOLEAN, not a promise.**
     * The only question the caller has is "did you take it?", and that is decidable
     * synchronously: the source is present or it is not, it can identify its features
     * or it cannot. `false` means the caller must fall back to
     * {@link IMapAdapter.updateLayerData} with the full collection — which the caller
     * holds and the adapter deliberately does not. Keeping the fallback on the caller's
     * side is what makes it OBSERVABLE from a test with a fake adapter, and a fallback
     * nobody can see fire is a fallback that silently becomes the only path.
     *
     * ⚠️ **Not a promise, even though the underlying write is asynchronous.** None of
     * the public write methods promises completion today — `setData` is already
     * asynchronous underneath and its promise is already dropped — so returning one
     * here would widen a contract nobody asked to widen.
     *
     * ⚠️ **Optional (`?`), like `setFeatureState`.** One real adapter implements this
     * interface, but a number of narrower structural look-alikes stand in for it; a
     * required member would redden each of them and force an engine with no diff
     * primitive to fake one out of `setData`, which is exactly the silent
     * always-fallback this seam exists to prevent.
     *
     * @param id - Layer identifier.
     * @param diff - The change to apply.
     * @returns `true` when the diff was applied; `false` when the caller must re-feed
     *   the whole collection.
     */
    applyDataDiff?(id: string, diff: LayerDataDiff): boolean;

    /**
     * Sets feature-state on a layer's source feature, targeted by its promoted
     * id — reactive paint (e.g. POI sync badge, hover/selection halo) without a
     * source data rebuild. Maps to `map.setFeatureState()`. The source must
     * declare `promoteId` for a string id to resolve.
     *
     * @param id - Layer identifier (resolves to the backing source).
     * @param featureId - Promoted feature id to target.
     * @param state - Feature-state key/values to set.
     */
    setFeatureState?(id: string, featureId: string | number, state: Record<string, unknown>): void;

    /**
     * Applies a style to an existing GeoJSON layer.
     *
     * @param id - Layer identifier.
     * @param style - Vector fill and stroke style options.
     */
    setLayerStyle(id: string, style: GeoLeafStyleOptions): void;

    /**
     * Applies a filter expression to an existing layer.
     *
     * Maps to `map.setFilter()` with a MapLibre expression
     * array (e.g. `["==", ["get", "type"], "park"]`).
     *
     * A layer holds one filter PER OWNER, and draws what passes all of them: a call writes and
     * clears its own owner's filter only. The default owner, `"filter"`, is the panel's and the
     * visible subset's; `GeoLeaf.Layers.hideFeatures` writes `"hidden"`. Until 3.12.0 a layer
     * held one filter, and hiding an edited feature replaced the panel's.
     *
     * @param id - Layer identifier.
     * @param filter - Engine-specific filter expression (`unknown`).
     *   Pass `null` to clear this owner's filter.
     * @param owner - The filter slot written. Defaults to `"filter"`.
     */
    setLayerFilter(id: string, filter: unknown, owner?: string): void;

    /**
     * Makes a layer drawn over `id`'s source, but built outside `id`'s own sub-layers — its
     * labels — follow the filters `id` carries, AND-ed with the filter it was built with.
     *
     * Called by its builder after each (re)creation: the filters active at that moment are
     * drawn at once, and every later {@link IMapAdapter.setLayerFilter} on `id` reaches it too.
     * Without it, a feature filtered out on the GPU path kept its label on the map.
     *
     * @param id - The layer whose filters are followed.
     * @param subLayerId - The engine layer that follows them.
     */
    followLayerFilter?(id: string, subLayerId: string): void;

    /**
     * Updates the zoom range of an existing layer, on every one of its sub-layers.
     *
     * Maps to `map.setLayerZoomRange()`. Needed because a scale bound converts to a zoom
     * level THROUGH THE LATITUDE: the same 1:X sits at different zooms in Cayenne and in
     * Tromsø. A range posted at load time therefore drifts as the user pans north or
     * south, and has to be re-pushed — but never on zoom, which does not affect the
     * conversion.
     *
     * @param id - Layer identifier.
     * @param minZoom - Lowest zoom at which the layer renders, or `null` to clear.
     * @param maxZoom - Highest zoom at which the layer renders, or `null` to clear.
     */
    setLayerZoomRange(id: string, minZoom: number | null, maxZoom: number | null): void;

    /**
     * Re-ranks an existing GeoJSON layer in place, and reports whether it did.
     *
     * The layer lands where an insertion at that rank would put it NOW: under the lowest layer
     * of strictly higher rank — at the top of the ranked layers when there is none —, hence
     * above the layers already holding that rank. Its sub-layers move together and keep their
     * order: a fill stays under its outline.
     *
     * Nothing is rebuilt. The source and its data, the filters, the zoom range, the visibility
     * and the listeners are kept: a hidden layer is re-ranked and stays hidden. The order
     * obtained crosses a basemap switch.
     *
     * 🛑 **`false` means nothing moved, and the caller rebuilds** — `removeLayer`, then
     * `addGeoJSONLayer` at the rank it wants. It is the answer when:
     * - `id` names no layer of this adapter;
     * - `zIndex` is not a finite number;
     * - the layer is a vector-tile layer;
     * - none of its sub-layers is in the style;
     * - the layer it should go under is not in the style — the engine would then take the
     *   layer out of the drawing order instead of moving it.
     *
     * Asking for the rank the layer already holds answers `true` and moves nothing: the layer
     * is NOT lifted above the layers sharing that rank.
     *
     * ⚠️ **What does not follow.** The `zIndex` a layer was DECLARED with is not rewritten: the
     * layer manager still orders its rows by it, and the hover tooltip still arbitrates two
     * overlapping layers by it. A layer's labels do not move with it. No event is emitted.
     *
     * Optional and boolean, for the two reasons {@link IMapAdapter.applyDataDiff} gives. Call it
     * as `adapter.setLayerZIndex?.(id, zIndex) === true`, so that an adapter without it — an
     * older core — reads as a refusal.
     *
     * @param id - Layer identifier.
     * @param zIndex - The rank to give the layer; higher is drawn on top. Need not be an integer.
     * @returns `true` when the layer holds that rank on return; `false` when nothing moved and
     *   the caller must rebuild.
     * @example
     * // Draw the layer above one ranked 60 — and rebuild it if the adapter refuses.
     * if (adapter.setLayerZIndex?.("zones", 61) !== true) {
     *     adapter.removeLayer("zones");
     *     adapter.addGeoJSONLayer("zones", data, { zIndex: 61 });
     * }
     */
    setLayerZIndex?(id: string, zIndex: number): boolean;

    // ── Markers ───────────────────────────────────────────────────────────────

    /**
     * Creates a marker at the given position and adds it to the map.
     *
     * The adapter stores the marker internally keyed by `id`.
     *
     * @param id - Unique marker identifier.
     * @param position - Geographic position of the marker anchor.
     * @param options - Marker display options.
     *
     * @security The `options.icon` field, if provided, must be a static
     * hardcoded SVG string. Never pass user-provided or network-fetched content
     * as `icon` — SVG can carry executable payloads (XSS).
     */
    createMarker(id: string, position: GeoLeafLatLng, options?: GeoLeafMarkerOptions): void;

    /**
     * Removes a marker from the map and releases its resources.
     *
     * @param id - The marker identifier used in `createMarker()`.
     */
    removeMarker(id: string): void;

    /**
     * Updates the geographic position of an existing marker.
     *
     * @param id - The marker identifier used in `createMarker()`.
     * @param position - New geographic position.
     */
    updateMarkerPosition(id: string, position: GeoLeafLatLng): void;

    /**
     * Rotates an existing marker's icon.
     *
     * Pair it with `rotationAlignment: "map"` at creation: the engine then re-derives the
     * on-screen angle from the map bearing on every frame, so a caller updating this once per
     * position fix still gets a continuously correct icon during an animated camera move.
     *
     * Optional: an adapter whose engine has no marker-rotation model may omit it, and callers
     * must handle `undefined` as they do for the other optional members.
     *
     * @param id - The marker identifier used in `createMarker()`.
     * @param degrees - Rotation clockwise, in degrees.
     */
    setMarkerRotation?(id: string, degrees: number): void;

    /**
     * Returns a handle on an existing marker, or `null` when no marker carries that id.
     *
     * The id-based surface above covers the common cases; this exists for the two things
     * it cannot express — reading a marker's position *after the user dragged it*, and
     * subscribing to its own events. Prefer `updateMarkerPosition()` and the map-level
     * `on()` whenever they suffice.
     *
     * Optional: an adapter whose engine has no per-marker event model may omit it, and
     * callers must handle `undefined` as they do for the other optional members.
     *
     * @param id - The marker identifier used in `createMarker()`.
     */
    getMarkerHandle?(id: string): GeoLeafMarkerHandle | null;

    // ── Popups ────────────────────────────────────────────────────────────────

    /**
     * Creates a popup with the given content.
     *
     * Returns an opaque handle (`unknown`) to pass to `openPopup()` /
     * `closePopup()`. The popup is not opened automatically — call `openPopup()`
     * after creation.
     *
     * @param content - HTML string or DOM element to display inside the popup.
     * @precondition When `content` is a string, it **must** be sanitised by the
     * caller before being passed here. The adapter does not sanitise content.
     * Use `GeoLeaf.Security.sanitizeHTML()` (allowlist) or `stripHtml()`, or pass an
     * already-built `HTMLElement` — the internal renderers use `setDOMContent`, never a
     * raw string.
     */
    createPopup(content: string | HTMLElement, options?: GeoLeafPopupOptions): unknown;

    /**
     * Opens (displays) a popup on the map.
     *
     * @param popup - The opaque handle returned by `createPopup()`.
     * @param position - Geographic position at which to anchor the popup.
     * When omitted, the popup opens at its previously stored position.
     */
    openPopup(popup: unknown, position?: GeoLeafLatLng): void;

    /**
     * Closes a popup without destroying it.
     * When `popup` is omitted, all open popups are closed.
     *
     * @param popup - The opaque handle returned by `createPopup()`. Optional.
     */
    closePopup(popup?: unknown): void;

    // ── Controls ──────────────────────────────────────────────────────────────

    /**
     * Adds a native control object to the map at the specified corner.
     *
     * Returns a `GeoLeafControl` handle that can be passed to `removeControl()`.
     *
     * @param control - Native control object (engine-specific, typed `unknown`).
     * @param position - Map corner where the control is rendered.
     */
    addControl(control: unknown, position: GeoLeafControlPosition): GeoLeafControl;

    /**
     * Removes a control from the map.
     *
     * @param control - The `GeoLeafControl` handle returned by `addControl()`.
     */
    removeControl(control: GeoLeafControl): void;

    // ── Utilities ─────────────────────────────────────────────────────────────

    /**
     * Projects a geographic coordinate to a pixel point relative to the
     * map container's top-left corner.
     *
     * @param latlng - Geographic coordinate to project.
     */
    latLngToPoint(latlng: GeoLeafLatLng): GeoLeafPoint;

    /**
     * Unprojects a pixel point (relative to the map container) back to a
     * geographic coordinate.
     *
     * @param point - Pixel coordinate to unproject.
     */
    pointToLatLng(point: GeoLeafPoint): GeoLeafLatLng;

    /**
     * Returns the map's root DOM container element.
     * Useful for positioning custom overlays or reading container dimensions.
     */
    getContainer(): HTMLElement;

    /**
     * Returns the engine's drawing canvas — the element that actually paints the pointer.
     *
     * ⚠️ **Not interchangeable with {@link IMapAdapter.getContainer}.** MapLibre styles the
     * cursor through CSS classes on `.maplibregl-canvas-container`, an element BETWEEN the
     * root container and the canvas (`cursor: grab` on `.maplibregl-interactive`). A rule
     * set on that descendant beats anything inherited from the root, so writing
     * `getContainer().style.cursor` is silently overridden and never shows. Any code
     * changing the map cursor must target the canvas.
     *
     * Optional, like {@link IMapAdapter.resize}: test doubles implement the contract
     * without it, and making it required would turn every mock red for a capability none
     * of them exercise. Call it as `adapter.getCanvas?.() ?? adapter.getContainer()` — the
     * same fallback the editor plugin already uses.
     */
    getCanvas?(): HTMLCanvasElement;

    /**
     * Asks the engine to re-read its container size and resize its drawing buffer.
     *
     * Needed after the container is moved into a parent of different dimensions —
     * `Core.reattach()` calls it — because the WebGL canvas keeps the size it was
     * built with and would otherwise render at the old dimensions in the new slot.
     *
     * Optional, like {@link IMapAdapter.getNativeMap}: test doubles implement the
     * contract without it, and making it required would turn every mock red for a
     * capability none of them exercise. ⚠️ Optional means a caller can invoke it on
     * `undefined` and never notice — call it as `adapter.resize?.()` and treat its
     * absence as "the engine does not need telling", never as success.
     */
    resize?(): void;

    /**
     * Returns the underlying native map instance (MapLibre GL `Map` object).
     *
     * Intended for low-level integrations that cannot be expressed through the
     * standard adapter interface. Use sparingly — direct access bypasses the
     * adapter contract and may break on engine upgrades.
     *
     * Returns `unknown` to avoid importing engine-specific types in this file.
     */
    getNativeMap?(): unknown;

    /**
     * Builds a `transformStyle` callback (`setStyle` option, since MapLibre v5) that
     * preserves the adapter-owned sources and layers across a basemap style swap — with
     * those declared to it through {@link IMapAdapter.declareOwnedStyleIds} —, so they
     * survive natively rather than being torn down and re-injected, and carries the
     * incoming basemap's declared credit onto its sources.
     *
     * 🛑 What the adapter owns must be read when the engine RUNS the callback, not when it
     * is built: for a style given by URL, that is once the style has downloaded, and the
     * layers created in between are the adapter's too. For the same reason an empty
     * registry at call time is no ground for returning nothing.
     *
     * Called by the basemap registry immediately before `setStyle()`. The return
     * type is intentionally opaque here to keep the contract engine-agnostic. A falsy
     * return makes the registry call a plain `setStyle()`, which carries nothing over.
     *
     * @param options - `attribution`: the incoming basemap's declared credit.
     */
    buildStyleChangeTransform?(options?: { attribution?: string }): unknown;

    /**
     * Declares engine layers and sources placed on the map OUTSIDE this adapter — a plugin's
     * own, drawn straight on the engine — so that a basemap switch replacing the style carries
     * them into the incoming one, as it carries the adapter's own.
     *
     * Undeclared, such a layer is erased by the switch: the transform claims what is DECLARED,
     * never what an id's shape suggests.
     *
     * Declarations are keyed by `owner`: a second call under the same key replaces the first,
     * and `null` withdraws it. They are read when the switch RUNS, so a declaration made while
     * a style downloads counts; an id no longer in the style by then is skipped, which makes a
     * declaration that outlives its layers harmless. They die with the map, on `destroy()`.
     *
     * ⚠️ Only what does not depend on the basemap belongs here. A label layer resolves its font
     * against the style's glyph server: carried as-is into another style, it would ask the new
     * server for a font it may not serve. The labels capability rebuilds its layers on the new
     * style instead.
     *
     * Optional, like {@link IMapAdapter.buildStyleChangeTransform}: an adapter without it
     * carries nothing it did not create. Call it as `adapter.declareOwnedStyleIds?.(…)`.
     *
     * @param owner - A stable key naming the declarer, e.g. `"measure"` or `"cog:<layerId>"`.
     * @param ids - The engine ids to carry, or `null` to withdraw the declaration.
     * @example
     * // A plugin placed its own source and line layer on the engine behind `adapter`.
     * adapter.declareOwnedStyleIds?.("my-plugin", { layerIds: ["my-line"], sourceIds: ["my-src"] });
     * // Once it removes them:
     * adapter.declareOwnedStyleIds?.("my-plugin", null);
     */
    declareOwnedStyleIds?(owner: string, ids: DeclaredStyleIds | null): void;

    /**
     * Enters exclusive mode: a tool now owns the map's clicks and cursor. While it holds, the
     * core opens no feature popup on click and its hover handlers leave the cursor alone.
     *
     * With `cursor`, that CSS cursor is painted on the drawing canvas — the element that shows
     * the pointer (see {@link IMapAdapter.getCanvas}) — and the one shown before is kept, to
     * be restored by {@link IMapAdapter.exitExclusiveMode}. Without it, only the mode is
     * entered and the cursor is left as it is, for a tool that manages its own or shows none.
     *
     * There is no ownership token: tools exclude each other. A tool exits the others before
     * it enters; the last entry wins, and any exit releases the mode. Entering twice keeps the
     * cursor shown before the first entry.
     *
     * Optional, like {@link IMapAdapter.declareOwnedStyleIds}: an adapter without it offers no
     * exclusive mode, and nothing throws. Call it as `adapter.enterExclusiveMode?.(…)`.
     *
     * @param cursor - CSS cursor keyword, e.g. `"crosshair"`; omit it to leave the cursor alone.
     * @example
     * // A pick-on-map tool takes the next click for itself.
     * adapter.enterExclusiveMode?.("crosshair");
     * // Once the point is picked, or the tool is cancelled:
     * adapter.exitExclusiveMode?.();
     */
    enterExclusiveMode?(cursor?: string): void;

    /**
     * Exits exclusive mode: the core's click and hover handlers resume. When
     * {@link IMapAdapter.enterExclusiveMode} painted a cursor, the one shown before it comes
     * back; otherwise the cursor is left untouched.
     *
     * Safe without a prior entry, and releases the mode whichever tool entered it — see
     * {@link IMapAdapter.enterExclusiveMode} for why there is no token. Optional: call it as
     * `adapter.exitExclusiveMode?.()`.
     */
    exitExclusiveMode?(): void;

    /**
     * Reports whether a tool currently holds exclusive mode — for a handler that must stand
     * aside while another tool owns the map, e.g. one that writes the cursor on hover.
     *
     * Optional: call it as `adapter.isExclusiveMode?.() === true`, which reads `false` on an
     * adapter that offers no exclusive mode.
     *
     * @returns `true` between an {@link IMapAdapter.enterExclusiveMode} and the next exit.
     */
    isExclusiveMode?(): boolean;

    /**
     * Puts back the runtime images (hatch patterns, POI sprite icons) a style change may
     * have left behind. Sources and layers are carried by the style transform; images are
     * not part of the style spec, and an engine that rebuilds the style instead of diffing
     * it starts with none. Only what is missing is added.
     *
     * Called by the basemap registry inside the post-swap `style.load` handler.
     */
    reregisterStyleImages?(): void;

    /**
     * Adds a native vector-tile source and its styled sub-layers (fill / line /
     * circle / fill-extrusion / casing), registering them in the adapter's layer
     * registry. Returns the created sub-layer ids (for interaction binding and layer
     * bookkeeping). Engine-specific (vector tiles are a MapLibre-native concept) — a
     * non-MapLibre adapter may omit it. The `vector-tiles` capability
     * resolves config/style and delegates all rendering here.
     */
    addVectorTileLayer?(layerId: string, spec: VectorTileLayerSpec): string[];

    /**
     * Updates the paint of an existing vector-tile layer's sub-layers from raw
     * GeoLeaf style objects (normalised by the adapter). Companion to
     * {@link addVectorTileLayer}.
     */
    updateVectorTileLayerStyle?(
        layerId: string,
        subLayerIds: string[],
        style: VectorTileStyleInput
    ): void;

    /**
     * Adds a raster source — tiles or one georeferenced image — and its single `raster`
     * sub-layer, registered under `spec.zIndex` and anchored like a vector layer of that rank:
     * between the vector layers, always under the labels and the points of interest. A basemap
     * change carries it, as it carries every registered layer.
     *
     * Optional: an adapter without it draws no raster layer, and the `raster-layer` capability
     * says so instead of drawing it elsewhere.
     *
     * @param layerId - GeoLeaf layer id.
     * @param spec - The resolved source, rank, opacity and zoom range.
     * @returns The created sub-layer ids; empty when nothing was drawn.
     */
    addRasterLayer?(layerId: string, spec: RasterLayerSpec): string[];

    /**
     * Keeps a layer off the map whatever else switches it on — the user, a theme, a zoom range —
     * until its owner lets it go: a layer that stands for one date, out of that date. Its switch
     * and its state do not move, and the tiles of a muted layer do not load.
     *
     * A layer may be muted before it is loaded: it is then added without being drawn. Since
     * 4.0.0.
     *
     * @param layerId - GeoLeaf layer id.
     * @param isMuted - `true` to mute, `false` to let go.
     * @param owner - Who mutes; a layer is drawn once no owner mutes it.
     */
    setLayerMuted?(layerId: string, isMuted: boolean, owner: string): void;

    /**
     * Sets the opacity of a raster layer added by {@link IMapAdapter.addRasterLayer}.
     *
     * @param layerId - GeoLeaf layer id.
     * @param opacity - Opacity, bounded to 0..1.
     * @returns `true` when the layer is a registered raster layer and was set; `false`, and
     *   nothing changed, otherwise.
     */
    setRasterOpacity?(layerId: string, opacity: number): boolean;

    // ── Keyboard access to the map ────────────────────────────────────────────
    // Optional, like {@link IMapAdapter.resize}: test doubles implement the contract
    // without them. A caller treats an absent method as "this engine offers no keyboard
    // access", never as an empty map.

    /**
     * Lists the entities the engine draws in the current viewport, for the given GeoLeaf
     * layers (every registered, visible layer when omitted).
     *
     * What is drawn is what is listed: the active filter, the zoom range and the
     * visibility of each layer are already applied. An entity split across tiles is
     * listed once. Cluster bubbles come out as `kind: "cluster"`.
     *
     * @param layerIds - GeoLeaf layer ids to query; all registered layers when omitted.
     * @returns The rendered entities, in no guaranteed order.
     */
    queryRenderedEntities?(layerIds?: readonly string[]): GeoLeafRenderedEntity[];

    /**
     * Resolves the zoom level at which a cluster bubble splits into its members.
     *
     * @param layerId - The GeoLeaf layer the cluster belongs to.
     * @param clusterId - The `clusterId` of a `kind: "cluster"` rendered entity.
     * @returns The expansion zoom; rejects when the layer is not clustered.
     */
    getClusterExpansionZoom?(layerId: string, clusterId: number): Promise<number>;

    /** Returns the map's rotation in degrees, `0` when north is up. */
    getBearing?(): number;

    /** Returns the map's tilt in degrees, `0` when the view is flat. */
    getPitch?(): number;

    /**
     * Turns the map back to north-up and flat, keeping centre and zoom. Animated unless
     * the user asks for reduced motion.
     */
    resetNorthPitch?(): void;

    /**
     * Moves the view by a pixel offset, the way a drag would — positive `dx` shows what
     * lies east, positive `dy` what lies south. Animated briefly unless the user asks
     * for reduced motion.
     *
     * @param dx - Horizontal offset in CSS pixels.
     * @param dy - Vertical offset in CSS pixels.
     */
    panBy?(dx: number, dy: number): void;
}
