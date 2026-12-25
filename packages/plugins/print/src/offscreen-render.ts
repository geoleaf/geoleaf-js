/*!
 * @geoleaf-plugins/print — Off-screen map renderer
 *
 * Creates a hidden MapLibre instance the size of the printed map in CSS pixels, drawn at the
 * print density (`offscreen-map.ts`), waits for the 'idle' event, copies the canvas, and
 * cleans up.
 *
 * One-shot instances for captureExtent() / captureViewport(), plus a session mode
 * (single instance reused during the modal lifecycle).
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import type * as MaplibreGL from "maplibre-gl";
import type { CaptureOptions, CaptureResult, EmpriseBbox, PageOrientation } from "./types.js";
import { _getNativeMap, canvasCeiling } from "./internal.js";
import { getPrintConfig } from "./config.js";
import { copyPrintedMap, createOffscreenMap, reframe, type OffscreenMap } from "./offscreen-map.js";
import {
    METERS_PER_PIXEL_AT_ZOOM_0,
    R_EARTH,
    SCREEN_DPI,
    ZONE_OPTS_MAP_ONLY,
    computeBbox,
    computeZones,
    mapViewport,
    mercatorStretch,
    orientationOf,
    type MapViewport,
} from "./page-format.js";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/**
 * Default off-screen render timeout (ms) — the backstop for a MapLibre `idle` that never comes.
 *
 * ⚠️ 180 s, and NOT 30 s — raised on 01/08/2026. The old budget did not sit above the
 * legitimate render time, it sat INSIDE it, so the nominal path reached it and the export died
 * on hardware that merely needed to wait. A backstop the happy path can hit is not a backstop:
 * it is an intermittent failure. And this rejection does not degrade the export, it KILLS it —
 * the user gets nothing rather than a slow sheet.
 *
 * ⚠️ THE FIRST SWITCH IS THE EXPENSIVE ONE, and a single sample hides that. Measured on a
 * 2-core host (`taskset -c 0,1`, the honest model of a CI runner — see `playwright.config.js`),
 * `geoleaf:print:render:start` → `geoleaf:print:render:end` for consecutive format switches:
 *
 *     A4 → A3  (first)   109 280 ms      ← larger canvas, no tile yet cached
 *     A3 → A4              28 062 ms
 *     A4 → A3  (second)    34 819 ms      ← tiles now cached
 *
 * An earlier revision of this comment claimed the render was "bounded, around 36 s" on the
 * strength of ONE measurement — it had caught a warm switch. 90 s was then chosen against that
 * figure and proved marginal in turn: the first switch cleared it by a hair, with no timeout
 * logged. 180 s is picked against the COLD case plus margin, not against the warm one.
 *
 * ⚠️ Read this as a PER-CALL budget: `_waitForIdle` is awaited in one place, `_render`,
 * which `waitReady` and `resize` call, each getting the full amount.
 *
 * ⚠️ Whoever changes this must also raise the E2E wait in `e2e/14-print.spec.js`
 * (`withRenderSettled`): the two are IN SERIES. `geoleaf:print:render:end` is emitted from a `finally`,
 * so it fires only AFTER this budget is spent — an E2E wait equal to it can never observe the
 * event, and the suite reports an opaque wait timeout instead of the console error that says
 * what actually happened. That mistake was made here on 01/08/2026, with both set to 90 s.
 *
 * Discovered only once two E2E budgets above it were lifted — it had been masked by an
 * `actionTimeout` that failed the click first.
 */
const IDLE_TIMEOUT_MS = 180_000;

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Derives the scale denominator from a MapLibre zoom + latitude.
 * Mirrors calculateMapScale (scale-utils.ts), whose screen has {@link SCREEN_DPI}.
 */
function _scaleFromZoom(zoom: number, lat: number): number {
    const metersPerPixel =
        (METERS_PER_PIXEL_AT_ZOOM_0 * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, zoom);
    return Math.round((metersPerPixel * SCREEN_DPI) / 0.0254);
}

/**
 * Converts a geographic bbox to dimensions in Web Mercator metres — not metres of ground.
 * Used to infer the scale denominator from a user-provided bbox.
 */
function _bboxMercatorMeters(bbox: EmpriseBbox): { widthM: number; heightM: number } {
    const R = R_EARTH;
    const xMin = R * ((bbox.minLng * Math.PI) / 180);
    const xMax = R * ((bbox.maxLng * Math.PI) / 180);
    const yMin = R * Math.log(Math.tan(Math.PI / 4 + (bbox.minLat * Math.PI) / 180 / 2));
    const yMax = R * Math.log(Math.tan(Math.PI / 4 + (bbox.maxLat * Math.PI) / 180 / 2));
    return { widthM: xMax - xMin, heightM: yMax - yMin };
}

/**
 * Infers the scale denominator from a bbox + map zone dimensions, at the latitude the sheet is
 * centred on. Chooses the scale that makes the entire bbox fit in the zone (larger of the two
 * scales).
 */
function _inferScaleDenominator(
    bbox: EmpriseBbox,
    mapZoneWidthMm: number,
    mapZoneHeightMm: number,
    lat: number
): number {
    const { widthM, heightM } = _bboxMercatorMeters(bbox);
    const scaleW = (widthM * 1000) / mapZoneWidthMm;
    const scaleH = (heightM * 1000) / mapZoneHeightMm;
    return Math.round(Math.max(scaleW, scaleH) / mercatorStretch(lat));
}

/**
 * Waits for MapLibre's 'idle' event; rejects after timeoutMs.
 *
 * A tile that fails is marked errored and reported through `error`, without painting again —
 * and `idle` is only fired at the end of a render. So when the last tiles in flight fail, the
 * map is loaded and no `idle` comes: the composition waited for the backstop. On an `error` that
 * leaves the map loaded, a repaint is asked for, and its render ends with the `idle` awaited
 * here — the canvas is painted before it is copied.
 *
 * A device short of memory takes the drawing context back: nothing will ever be painted, and it
 * is said at once rather than after the backstop.
 */
function _waitForIdle(map: MaplibreGL.Map, timeoutMs = IDLE_TIMEOUT_MS): Promise<void> {
    return new Promise<void>((resolve, reject) => {
        const settle = (error?: Error): void => {
            clearTimeout(timer);
            map.off("error", repaintIfLoaded);
            map.off("webglcontextlost", contextLost);
            if (error) reject(error);
            else resolve();
        };
        const repaintIfLoaded = (): void => {
            if (map.loaded()) map.triggerRepaint();
        };
        const contextLost = (): void =>
            settle(new Error("[GeoLeaf.Print] The device lost the off-screen drawing context."));
        const timer = setTimeout(
            () => settle(new Error("[GeoLeaf.Print] Off-screen render timed out.")),
            timeoutMs
        );
        map.on("error", repaintIfLoaded);
        map.on("webglcontextlost", contextLost);
        void map.once("idle", () => settle());
    });
}

/** Dispatches a CustomEvent on document (drives the modal spinner). */
function _emit(name: "geoleaf:print:render:start" | "geoleaf:print:render:end"): void {
    document.dispatchEvent(new CustomEvent(name));
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Re-renders the map off-screen over the given geographic extent at the
 * requested format and DPI. Returns the map zone canvas (before composition).
 *
 * If `opts.scaleDenominator` is provided (locked by the print flow), the bbox is
 * recomputed from that scale + format. Otherwise the scale is inferred from the
 * provided bbox dimensions.
 */
export async function captureExtent(
    bbox: EmpriseBbox,
    opts: CaptureOptions = {}
): Promise<CaptureResult> {
    const nativeMap = _getNativeMap();
    if (!nativeMap) throw new Error("[GeoLeaf.Print] captureExtent: map not initialised.");

    const config = getPrintConfig();
    const { view, scaleDenominator, renderedBbox } = _resolveRenderParams(bbox, opts, config);

    const session = new OffscreenSession(nativeMap, view);
    try {
        await session.waitReady();
        const canvas = session.getCanvas();
        return {
            canvas,
            dataUrl: canvas.toDataURL("image/jpeg", config.jpgQuality),
            widthPx: canvas.width,
            heightPx: canvas.height,
            bbox: renderedBbox,
            scaleDenominator,
        };
    } finally {
        session.destroy();
    }
}

/**
 * Computes the render parameters for {@link captureExtent}: size, density and camera of the
 * off-screen map, locked/inferred scale, rendered bbox.
 */
function _resolveRenderParams(
    bbox: EmpriseBbox,
    opts: CaptureOptions,
    config: ReturnType<typeof getPrintConfig>
): { view: MapViewport; scaleDenominator: number; renderedBbox: EmpriseBbox } {
    const formatName = opts.format ?? config.defaultFormat;

    const orientation: PageOrientation = opts.orientation ?? orientationOf(bbox);

    // No overlays at this stage — the composition adds them.
    const mapZone = computeZones(formatName, orientation, ZONE_OPTS_MAP_ONLY).map;

    // Centre from opts, or bbox midpoint
    const center = {
        lng: opts.center?.[0] ?? (bbox.minLng + bbox.maxLng) / 2,
        lat: opts.center?.[1] ?? (bbox.minLat + bbox.maxLat) / 2,
    };

    // Scale denominator: locked (from modal) or inferred from the provided bbox
    const scaleDenominator =
        opts.scaleDenominator ??
        _inferScaleDenominator(bbox, mapZone.width, mapZone.height, center.lat);

    const view = mapViewport(
        formatName,
        orientation,
        scaleDenominator,
        center,
        opts.dpi ?? config.dpi,
        canvasCeiling(config)
    );
    if (!view) throw new Error(`[GeoLeaf.Print] Unknown paper format: ${formatName}`);

    return {
        view,
        scaleDenominator,
        renderedBbox: computeBbox(formatName, scaleDenominator, orientation, center),
    };
}

// ---------------------------------------------------------------------------
// Session mode — reused during the preview modal lifecycle
// ---------------------------------------------------------------------------

/**
 * Persistent off-screen MapLibre instance for the preview modal.
 * Created when the modal opens, destroyed on close.
 * Avoids repeated map construction (expensive) on every format/DPI change.
 */
export class OffscreenSession {
    private _offscreen: OffscreenMap | null = null;
    private _isDestroyed = false;

    /**
     * @param liveMap - The map on screen: its style, its images, its request transform.
     * @param _view - Size, resolution and camera of the first render.
     */
    constructor(
        private readonly liveMap: MaplibreGL.Map | null,
        private _view: MapViewport
    ) {}

    /** Creates the map and waits for its first tiles. Call once after new. */
    async waitReady(): Promise<void> {
        await this._render(() => {
            this._offscreen = createOffscreenMap(this.liveMap, this._view);
        });
    }

    /**
     * Gives the map another size, resolution or camera, and waits for idle.
     * Use when the paper format changes.
     */
    async resize(view: MapViewport): Promise<void> {
        await this._render(() => {
            this._view = view;
            if (this._offscreen) reframe(this._offscreen, view);
        });
    }

    /** Applies `change`, then waits for the render that follows. */
    private async _render(change: () => void): Promise<void> {
        if (this._isDestroyed) return;
        _emit("geoleaf:print:render:start");
        try {
            change();
            if (this._offscreen) await _waitForIdle(this._offscreen.map);
        } finally {
            _emit("geoleaf:print:render:end");
        }
    }

    /** Returns a copy of the printed map (safe for 2D composition). */
    getCanvas(): HTMLCanvasElement {
        if (!this._offscreen) throw new Error("[GeoLeaf.Print] OffscreenSession: map not ready.");
        return copyPrintedMap(this._offscreen, this._view);
    }

    /** Destroys the map instance and removes the container. Call on modal close. */
    destroy(): void {
        this._isDestroyed = true;
        this._offscreen?.map.remove?.();
        this._offscreen?.container.remove?.();
        this._offscreen = null;
    }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Reads a bbox from a MapLibre `LngLatBounds` (with legacy _sw/_ne fallback). */
function _bboxFromBounds(bounds: MaplibreGL.LngLatBounds): EmpriseBbox {
    // Legacy maplibre exposed the corners as _sw/_ne; v5 uses the getter API.
    const legacy = bounds as unknown as {
        _sw?: { lng: number; lat: number };
        _ne?: { lng: number; lat: number };
    };
    return {
        minLng: bounds.getWest?.() ?? legacy._sw?.lng ?? 0,
        minLat: bounds.getSouth?.() ?? legacy._sw?.lat ?? 0,
        maxLng: bounds.getEast?.() ?? legacy._ne?.lng ?? 0,
        maxLat: bounds.getNorth?.() ?? legacy._ne?.lat ?? 0,
    };
}

/**
 * Captures the current viewport extent (format from config, A4 by default), centred on what the
 * screen is centred on, the page turned as the screen is: on a tilted view, the bounds reach
 * toward the horizon — their middle is far beyond the view, and they are taller than it is.
 * The scale denominator is read from the live map at capture time.
 */
export async function captureViewport(opts: CaptureOptions = {}): Promise<CaptureResult> {
    const nativeMap = _getNativeMap();
    if (!nativeMap) throw new Error("[GeoLeaf.Print] captureViewport: map not initialised.");

    const bounds = nativeMap.getBounds?.();
    if (!bounds) throw new Error("[GeoLeaf.Print] captureViewport: could not get map bounds.");

    // Public `LngLatBounds` API (with legacy _sw/_ne fallback)
    const bbox = _bboxFromBounds(bounds);

    // Lock the current map scale for the viewport capture
    const zoom: number = nativeMap.getZoom?.() ?? 12;
    const center = nativeMap.getCenter?.();
    const lat: number = center?.lat ?? 0;
    const lockedScale = _scaleFromZoom(zoom, lat);

    const screen = nativeMap.getContainer?.();
    const isTall = !!screen && screen.clientHeight > screen.clientWidth;

    return captureExtent(bbox, {
        ...(screen?.clientWidth && { orientation: isTall ? "portrait" : "landscape" }),
        ...(center && { center: [center.lng, center.lat] }),
        ...opts,
        scaleDenominator: lockedScale,
    });
}
