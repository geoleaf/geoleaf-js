/*!
 * GeoLeaf Core (feature-info capability) — Popup surface (click)
 * © 2026 Mattieu Pottier — MIT License
 *
 * Renders the click popup as a native `maplibregl.Popup` anchored to the
 * feature's geographic coordinate (`lngLat`), so it follows the map on pan/zoom
 * and auto-flips to stay in view. The popup CONTENT is the pre-extraction
 * `gl-poi-popup` DOM produced by the ported `buildPopupContent`, so the rendered
 * markup and theme CSS are identical to before. MapLibre is reached through the
 * runtime global (`globalThis.maplibregl`), never a static import.
 * https://geoleaf.dev
 */
import { buildPopupContent } from "../render/popup-content.js";
import { buildSidePanelBody } from "../render/sidepanel-content.js";
import type { RenderField } from "../render/dom.js";
import { hasFields, resolveSurfaceFields, toRenderFields } from "../convert.js";
import { openSidePanel } from "./sidepanel.js";
import type {
    FeatureSurfaceOpenOptions,
    GeoLeafFeatureClickDetail,
    SidePanelLayout,
} from "../types.js";
import { ownDetail, patchContent, rereadFeature } from "./live-content.js";
import { restoreFocus, setReturnFocus } from "./return-focus.js";
import { getFeatureInfoConfig } from "../config.js";

/** Structural view of the runtime `maplibregl.Popup` (never imported as a value). */
interface MaplibrePopupLike {
    setLngLat(lngLat: { lng: number; lat: number }): MaplibrePopupLike;
    getLngLat?(): { lng: number; lat: number };
    setDOMContent(node: Node): MaplibrePopupLike;
    addTo(map: unknown): MaplibrePopupLike;
    remove(): MaplibrePopupLike;
    on(type: string, listener: () => void): MaplibrePopupLike;
    getElement?(): HTMLElement | undefined;
    setPadding?(padding: { top: number }): void;
}

/** The map's members the popup reads to stay within it. */
interface NativeMapLike {
    getContainer?: () => HTMLElement;
    on?: (type: string, listener: () => void) => void;
    off?: (type: string, listener: () => void) => void;
}

interface MaplibreGlobal {
    Popup: new (opts?: Record<string, unknown>) => MaplibrePopupLike;
}

interface AdapterLike {
    getNativeMap?: () => Record<string, unknown> | null;
}

interface GeoLeafHost {
    GeoLeaf?: { Core?: { getMap?: () => AdapterLike | null | undefined } };
}

/** Returns the runtime `maplibregl` global when it exposes a `Popup` constructor. */
function getMaplibre(): MaplibreGlobal | null {
    const g = globalThis as { maplibregl?: MaplibreGlobal };
    return g.maplibregl && typeof g.maplibregl.Popup === "function" ? g.maplibregl : null;
}

/** Reads the native `maplibregl.Map` via `GeoLeaf.Core.getMap()` (with fallback), never `GeoLeaf.getMap()`. */
function getNativeMap(): Record<string, unknown> | null {
    const g = globalThis as unknown as GeoLeafHost;
    return g.GeoLeaf?.Core?.getMap?.()?.getNativeMap?.() ?? null;
}

let _popup: MaplibrePopupLike | null = null;
// The popup's content root — what the focus return tests containment against.
let _node: HTMLElement | null = null;
let _keyHandler: ((e: Event) => void) | null = null;
// Detaches the map's resize listener that keeps the popup within the map.
let _stopFitting: (() => void) | null = null;

/** Room left between the popup and the map's edge, the tip included. */
const POPUP_EDGE_ROOM = 24;

/** How far apart the points that look for a top bar are, in CSS px. */
const PROBE_STEP = 8;

/**
 * The height of what covers the top of the map — a bar of themes, a search field, a strip —, in
 * CSS px; `0` when nothing does.
 *
 * The page is asked what stands there rather than any component: the application lays its bars
 * BESIDE the map, over it, and none of them is known here. Only what stays within the top quarter
 * counts: a toolbar down the side or a panel over the whole map is no top bar.
 */
function _coveredTop(box: HTMLElement): number {
    if (typeof document.elementFromPoint !== "function") return 0;
    const rect = box.getBoundingClientRect();
    const limit = rect.top + rect.height / 4;
    let bottom = rect.top;
    for (const share of [0.25, 0.5, 0.75]) {
        const x = rect.left + rect.width * share;
        for (let y = rect.top + 1; y < limit; y += PROBE_STEP) {
            const over = document.elementFromPoint(x, y);
            if (!over || box.contains(over) || over.contains(box)) continue;
            const edge = over.getBoundingClientRect().bottom;
            if (edge <= limit) bottom = Math.max(bottom, edge);
        }
    }
    return Math.ceil(bottom - rect.top);
}

/**
 * Bounds the popup to half the map's height, the rest scrolled inside it. A popup taller than
 * the map was cut by it with nothing to bring the rest back: measured at 320 × 256 (a 400 %
 * zoom), the address, the badge and « Voir plus » sat under the map's lower edge (RGAA 10.11).
 * Half and not all: MapLibre anchors the popup on whichever side of the entity has room, and
 * an entity opened by identifier is kept away from the edges — half the map fits on one side.
 * What covers the top of the map is left out of it, and named to the engine as its padding: the
 * bar of themes, on a phone, hid the title of a popup placed above its entity.
 * Followed on every resize of the map while the popup is open.
 *
 * The engine chooses the popup's side from its size at that moment, and looks again only when
 * the map moves or settles. A popup that grows afterwards — a taller map lifts its bound, a font
 * or a spaced text makes it taller — grew past the map's edge, its title cut. Its own size is
 * therefore watched, and the engine asked to place it again.
 */
function _fitToMap(popup: MaplibrePopupLike, map: NativeMapLike): void {
    const fit = (): void => {
        const box = map.getContainer?.();
        const el = popup.getElement?.();
        if (!box || !el || !box.clientHeight) return;
        const top = _coveredTop(box);
        popup.setPadding?.({ top });
        const room = Math.max(96, Math.floor((box.clientHeight - top) / 2) - POPUP_EDGE_ROOM);
        el.style.setProperty("--gl-fi-popup-max-height", `${room}px`);
    };
    /** Naming the same point again is what makes the engine choose the side anew. */
    const place = (): void => {
        const at = popup.getLngLat?.();
        if (at) popup.setLngLat(at);
    };
    fit();
    map.on?.("resize", fit);
    const el = popup.getElement?.();
    const sizes = el && typeof ResizeObserver !== "undefined" ? new ResizeObserver(place) : null;
    if (el) sizes?.observe(el);
    _stopFitting = () => {
        map.off?.("resize", fit);
        sizes?.disconnect();
        _stopFitting = null;
    };
}

// Retained so "Voir plus" opens the side-panel for the originating feature after
// the popup DOM has been built, forwarding the same override layout if any.
let _currentDetail: GeoLeafFeatureClickDetail | null = null;
let _currentLayout: SidePanelLayout | undefined;
/** The content as it was drawn, for {@link refreshPopup} to tell what changed. */
let _drawn: Node | null = null;

function _detachKeyHandler(): void {
    if (_keyHandler) {
        document.removeEventListener("keydown", _keyHandler);
        _keyHandler = null;
    }
}

/** Clears all popup state (no map/DOM side effects — the caller removes the popup). */
function _resetState(): void {
    // Before the node leaves the DOM: the focus still sits inside it when the popup was
    // closed from within (Escape, close cross).
    restoreFocus(_node);
    _node = null;
    _stopFitting?.();
    _detachKeyHandler();
    _currentDetail = null;
    _currentLayout = undefined;
    _drawn = null;
    _popup = null;
}

/**
 * The entity the open popup shows: its layer and identifier, or `null` when no popup is open
 * or the entity has no identifier.
 */
export function getPopupFeature(): { layerId: string; featureId: string | number } | null {
    const d = _currentDetail;
    if (!_popup || !d || d.featureId === null || d.featureId === undefined) return null;
    return { layerId: d.layerId, featureId: d.featureId };
}

/** Closes the popup and clears its state. */
export function closePopup(): void {
    const p = _popup;
    _resetState();
    if (p) p.remove();
}

/**
 * Whether the side panel would show anything for THIS entity — not merely whether fields are
 * declared: a panel whose fields are all empty on the entity opened an empty drawer. Built the
 * way the panel builds it, so the two cannot disagree on what is empty.
 */
function _panelWouldShow(
    fields: readonly RenderField[],
    detail: Pick<GeoLeafFeatureClickDetail, "layerId" | "featureId" | "properties" | "lngLat">
): boolean {
    if (fields.length === 0) return false;
    const body = buildSidePanelBody(fields, detail.properties, {
        layerId: detail.layerId,
        featureId: detail.featureId,
        lngLat: detail.lngLat,
    });
    return body.childElementCount > 0;
}

/**
 * What tells two readings of a field apart: a widget renders the same way on every surface. A
 * button is told by its action: several may stand on one property, each doing something else.
 */
function _readingOf(field: RenderField): string {
    const { field: path, type, variant, style, maxCount, actionId } = field;
    return JSON.stringify([path, type, variant, style, maxCount, actionId]);
}

/**
 * Whether the side panel would show something the popup does not: the « see more » link leads to
 * it, and led for some layers to the very same lines in a larger frame.
 */
function _panelSaysMore(
    popup: readonly RenderField[],
    panel: readonly RenderField[],
    detail: GeoLeafFeatureClickDetail
): boolean {
    const shown = new Set(popup.filter((field) => !field.hidden).map(_readingOf));
    return _panelWouldShow(
        panel.filter((field) => !shown.has(_readingOf(field))),
        detail
    );
}

/**
 * Whether a click on an entity of the layer would open a surface — the decision
 * {@link handleClick} takes without a `layout`, asked beforehand.
 *
 * @param layerId - The entity's layer.
 * @param properties - The entity's properties.
 * @returns `true` when the popup has a field to paint, or when the side panel has something to
 *   show for this entity.
 */
export function wouldOpen(layerId: string, properties: Record<string, unknown>): boolean {
    const popup = resolveSurfaceFields(layerId, "popup");
    if (!hasFields(popup)) return false;
    if (popup.length > 0) return true;
    const side = resolveSurfaceFields(layerId, "sidepanel");
    const detail = { layerId, featureId: null, properties, lngLat: { lng: 0, lat: 0 } };
    return hasFields(side) && _panelWouldShow(side, detail);
}

/**
 * The element the focus returns to after a POINTER opening: the map's canvas, which
 * MapLibre makes focusable. A click names no trigger, and without one the closing surface
 * dropped the focus on `<body>`, sending a keyboard user back to the top of the page.
 */
function mapFocusTarget(map: Record<string, unknown>): HTMLElement | null {
    const getCanvas = map.getCanvas;
    const canvas: unknown = typeof getCanvas === "function" ? getCanvas.call(map) : null;
    return canvas instanceof HTMLElement ? canvas : null;
}

/** What a popup shows, and whether the side panel would say more; `null` for an undeclared layer. */
function _resolvePopup(
    detail: GeoLeafFeatureClickDetail,
    layout: SidePanelLayout | undefined
): { fields: readonly RenderField[]; hasSidepanel: boolean } | null {
    // "See more" is offered only when the side panel would show at least one field.
    // `hasFields` alone is not enough: an empty list is a declaration ("this surface
    // is empty"), and linking to it would open an empty drawer.
    if (layout) {
        const fields = toRenderFields(layout.fields);
        // The side panel reuses the same override list (see `sidepanel.ts`).
        return { fields, hasSidepanel: _panelWouldShow(fields, detail) };
    }
    // ⚠️ The former fallback — "no binding, so render every property" — is gone with
    // the `"all"` mode it duplicated. A layer that declares no reading paints nothing.
    const fields = resolveSurfaceFields(detail.layerId, "popup");
    if (!hasFields(fields)) return null;
    const side = resolveSurfaceFields(detail.layerId, "sidepanel");
    if (!hasFields(side)) return { fields, hasSidepanel: false };
    return {
        fields,
        hasSidepanel:
            fields.length === 0
                ? _panelWouldShow(side, detail)
                : _panelSaysMore(fields, side, detail),
    };
}

/** Draws the content of the popup. */
function _buildNode(
    fields: readonly RenderField[],
    detail: GeoLeafFeatureClickDetail,
    hasSidepanel: boolean
): HTMLElement {
    return buildPopupContent(
        fields,
        detail.properties,
        {
            layerId: detail.layerId,
            featureId: detail.featureId,
            lngLat: detail.lngLat,
            // Closes THIS surface, not both — `FeatureInfo.close()` would also close the side
            // panel and emit a `geoleaf:poi:panel:close` nobody performed. Passed as a value
            // rather than imported by the renderer, which would close a cycle.
            onClose: closePopup,
        },
        { hasSidepanel }
    );
}

/**
 * Brings the open popup to what its entity now says, when its layer was written again, and to where
 * a point now is.
 *
 * @param layerId - The layer that was written.
 */
export function refreshPopup(layerId: string): void {
    const detail = _currentDetail;
    if (!_popup || !_node || !_drawn || !detail || !rereadFeature(detail, layerId)) return;
    const shown = _resolvePopup(detail, _currentLayout);
    if (!shown) return;
    const next = _buildNode(shown.fields, detail, shown.hasSidepanel);
    const drawn = next.cloneNode(true);
    // The root stays: the map holds it.
    if (_node.childNodes.length === next.childNodes.length) {
        patchContent(_node, _drawn, next);
    } else if (!_drawn.isEqualNode(next)) {
        _node.replaceChildren(...next.childNodes);
    }
    _drawn = drawn;
    _popup.setLngLat(detail.lngLat);
}

/**
 * Handles a `geoleaf:feature:click` event and opens / replaces the popup.
 * `layout` — when given — fully overrides the auto-resolved layer binding
 * (no merge). No-op when MapLibre or the map is unavailable.
 *
 * The close cross follows `modules.feature-info.popup.closeButton`, read at each
 * opening — shown only when the value is exactly `true`.
 *
 * The "see more" link is rendered only when the side panel would show at least one
 * field for this entity that the popup does not show already — the layer's side-panel list;
 * with a `layout`, at least one of its fields. A declared but empty list gets no link, nor a
 * list whose fields are all empty on the entity.
 *
 * A layer that sends no field to the popup gets no popup: the click opens the side panel
 * directly when it has something to show for this entity, and nothing otherwise.
 *
 * An opening that names no `returnFocusTo` (a click on the map) names the map's canvas
 * instead: closing the popup or the side panel then gives the focus back to the map.
 */
export function handleClick(
    clicked: GeoLeafFeatureClickDetail,
    layout?: SidePanelLayout,
    options?: FeatureSurfaceOpenOptions
): void {
    const mgl = getMaplibre();
    const map = getNativeMap();
    if (!mgl || !map) return;
    // Only an opening that names its trigger moves the focus INTO the popup: a mouse click
    // on the map keeps the focus where it is, and only borrows the map as its return target.
    const namedTrigger = !!options?.returnFocusTo;
    if (!namedTrigger) {
        const canvas = mapFocusTarget(map);
        if (canvas) options = { ...options, returnFocusTo: canvas };
    }

    const detail = ownDetail(clicked);
    const shown = _resolvePopup(detail, layout);
    if (!shown) return;
    const { fields, hasSidepanel } = shown;
    // No field for the popup: it is not painted (FE-13). A popup holding nothing but "see
    // more" was the panel's only door — the click opens the panel itself instead.
    if (!layout && fields.length === 0) {
        closePopup();
        if (hasSidepanel) openSidePanel(detail, undefined, options);
        return;
    }

    const node = _buildNode(fields, detail, hasSidepanel);

    // "Voir plus" (`.gl-poi-popup__link`) opens the side-panel. Heard on the root: the link may be
    // drawn again while the popup is open.
    node.addEventListener("click", (e) => {
        if (!(e.target instanceof Element) || !e.target.closest(".gl-poi-popup__link")) return;
        if (_currentDetail) openSidePanel(_currentDetail, _currentLayout);
        closePopup();
    });

    // Replace any existing popup, then anchor the new one to the feature. The trigger is
    // named AFTER the close: closing the previous popup must not hand the focus to it.
    closePopup();
    if (options?.returnFocusTo) setReturnFocus(options.returnFocusTo);
    _node = node;
    _drawn = node.cloneNode(true);
    _currentDetail = detail;
    _currentLayout = layout;
    _popup = new mgl.Popup({
        // A setting since 11/09/2026, and off unless it is exactly `true`: the default
        // does not move under a host that never asked. Escape and a map click close the
        // popup either way.
        closeButton: getFeatureInfoConfig().popup?.closeButton === true,
        closeOnClick: true,
        maxWidth: "320px",
        className: "gl-fi-popup-ml",
    })
        .setLngLat({ lng: detail.lngLat.lng, lat: detail.lngLat.lat })
        .setDOMContent(node)
        .addTo(map);
    _popup.on("close", _resetState);
    _fitToMap(_popup, map);
    // A keyboard opening lands inside the popup. MapLibre already focuses its first
    // focusable element (`focusAfterOpen`); a popup with none takes the focus on its root.
    if (namedTrigger && !node.contains(document.activeElement)) {
        node.tabIndex = -1;
        node.focus();
    }

    _keyHandler = (e: Event) => {
        if ((e as KeyboardEvent).key !== "Escape" || e.defaultPrevented) return;
        // The press is spent: what the popup was opened from does not close with it.
        e.preventDefault();
        closePopup();
    };
    document.addEventListener("keydown", _keyHandler);
}

/** Removes the popup from the map. Called on plugin destroy / reset. */
export function destroyPopup(): void {
    closePopup();
}
