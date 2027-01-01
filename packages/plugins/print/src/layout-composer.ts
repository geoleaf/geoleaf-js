/*!
 * @geoleaf-plugins/print — Layout composer
 *
 * Assembles the final print canvas from the off-screen map capture and the
 * various content zones (title, legend, scale bar, north arrow, footer).
 *
 * Design:
 *  - `createComposedCanvas()` is the main entry point. It is pure (no side
 *    effects on the DOM) and can be called repeatedly for live preview updates.
 *  - When only title/description/checkboxes change, the caller should pass the
 *    same `mapCanvas` (cached from the last off-screen render) — no re-render
 *    is triggered.
 *  - External modules can add custom content via `registerSlot()`.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import type {
    ComposeSlot,
    EmpriseBbox,
    PageOrientation,
    PageZones,
    PrintableAnnotation,
    Rect,
    ZoneOptions,
} from "./types.js";
import { getGeoLeaf } from "@geoleaf/host-runtime";
import { computeZones, mmToPx } from "./page-format.js";
import type { LegendPlan, PreparedLegend } from "./overlays/legend-inline.js";

/**
 * Brings the code that draws over the map and writes around it: the scale bar, the north arrow,
 * the annotations, the title, the footer.
 * Called ahead — once the plugin is there and idle, then when a flow opens —, so that a page
 * printed away from the network keeps them; a download that failed is tried again at the next
 * call.
 *
 * @returns The overlays' module. Rejects when its file does not come: a page is refused then,
 *   never printed without what it was asked for.
 */
function _loadMapOverlays(): Promise<typeof import("./overlays/map-overlays.js")> {
    return import("./overlays/map-overlays.js");
}

/**
 * Brings the code that lays the legend out and draws it, called ahead like
 * the code of the overlays and for the same reason. Rejects when its file does not come: a
 * page is refused then, never printed without the legend it was asked for.
 *
 * @returns The legend of the layers now drawn, ready for any page.
 */
export async function prepareLegend(): Promise<PreparedLegend> {
    return (await import("./overlays/legend-inline.js")).prepareLegend();
}

/** Brings, ahead of any page, the code a page printed away from the network may need. */
export function preloadOverlays(): void {
    _loadMapOverlays().catch(() => {});
    import("./overlays/legend-inline.js").catch(() => {});
}

// ---------------------------------------------------------------------------
// Slot registry
// ---------------------------------------------------------------------------

const _slots: ComposeSlot[] = [];

/**
 * Registers a custom composition slot.
 * Slots are rendered after all built-in zones.
 */
export function registerSlot(slot: ComposeSlot): void {
    const existing = _slots.findIndex((s) => s.id === slot.id);
    if (existing >= 0) {
        _slots[existing] = slot;
    } else {
        _slots.push(slot);
    }
}

/** Least height of the legend band (mm) when a custom slot is drawn in it. */
const LEGEND_SLOT_MM = 24;

/** A page's bands, sized to its legend. */
interface PageLayout {
    zones: PageZones;
    /** What the zones were computed from: the extent of the map is computed from the same. */
    zoneOpts: ZoneOptions;
    legend: LegendPlan | null;
}

/**
 * Sizes the bands of a page to what its legend needs: the map gives the height up, and takes it
 * back when no layer has anything to say.
 *
 * @param format - Paper format.
 * @param orientation - Page orientation.
 * @param opts - The bands asked for.
 * @param prepared - The legend read from the map; `null` when the page carries none.
 */
export function layOutPage(
    format: string,
    orientation: PageOrientation,
    opts: ZoneOptions,
    prepared: PreparedLegend | null
): PageLayout {
    const bare = { ...opts, includeLegend: false };
    const free = computeZones(format, orientation, bare);
    if (!opts.includeLegend) return { zones: free, zoneOpts: bare, legend: null };
    const legend = prepared?.plan(free.map.width, free.map.height) ?? null;
    const hasSlot = _slots.some((s) => s.placement === "legend");
    const legendHeightMm = Math.max(legend?.heightMm ?? 0, hasSlot ? LEGEND_SLOT_MM : 0);
    if (legendHeightMm === 0) return { zones: free, zoneOpts: bare, legend: null };
    const zoneOpts = { ...opts, legendHeightMm };
    return { zones: computeZones(format, orientation, zoneOpts), zoneOpts, legend };
}

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

/** Options for a single composition pass. */
export interface ComposeOptions {
    /** Page title (plain text, escaped before rendering). */
    title: string;
    /** Second line of the title band, smaller — the theme shown. Not drawn without a title. */
    subtitle?: string;
    /** Optional description shown in the footer area, after the basemap credit. */
    description: string;
    /** Live layers that stopped, one sentence each, above the credits of the footer. */
    notices?: readonly string[];
    /** Locked scale denominator (e.g. 10000 for 1:10 000). */
    scaleDenominator: number;
    /** Print DPI (e.g. 300). */
    dpi: number;
    /** Resolution the captured map was drawn at — the page's, unless the device lowered it. */
    mapDpi: number;
    /** Include scale bar overlay on the map zone. */
    includeScale: boolean;
    /** Include north arrow overlay on the map zone. */
    includeNorthArrow: boolean;
    /** The legend laid out for this page (see {@link layOutPage}); `null` when it carries none. */
    legend: LegendPlan | null;
    /** Include measure annotations (DOM overlays, drawn via getPrintableAnnotations()). */
    includeAnnotations?: boolean;
    /** Geographic bbox of the map zone — required when includeAnnotations is true. */
    bbox?: EmpriseBbox;
    /** Full page dimensions in mm (after orientation swap). */
    pageSizeMm: { widthMm: number; heightMm: number };
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function _rectMmToPx(
    r: Rect,
    dpi: number
): { x: number; y: number; widthPx: number; heightPx: number } {
    return {
        x: mmToPx(r.x, dpi),
        y: mmToPx(r.y, dpi),
        widthPx: mmToPx(r.width, dpi),
        heightPx: mmToPx(r.height, dpi),
    };
}

function _rectPx(r: Rect, dpi: number): Rect {
    return {
        x: mmToPx(r.x, dpi),
        y: mmToPx(r.y, dpi),
        width: mmToPx(r.width, dpi),
        height: mmToPx(r.height, dpi),
    };
}

/** Below this difference, the capture and the page have the same resolution, to the pixel. */
const SAME_DPI = 0.001;

/**
 * Draws the captured map into the composed map zone.
 *
 * The capture is sized against the *full* map zone of the format — bands (title,
 * legend, footer) can only shrink that zone — so the source is a superset of the
 * destination. It is therefore **centre-cropped**, which is what holds the locked
 * scale exact and keeps the extent the user framed centred on the page.
 *
 * 🛑 THE CROP IS TAKEN IN PAPER, NOT IN PIXELS. A capture drawn at a lower resolution than the
 * page — a device that does not hold so large a canvas — has fewer pixels and covers the same
 * paper. Fitted whole into the zone, as it was, a map of 400 × 277 mm was squeezed into the
 * height the bands had left: the sheet was distorted, and its scale no longer the one it stated.
 * The piece taken here is the zone's own, enlarged alike on both sides.
 */
function _drawMapZone(
    ctx: CanvasRenderingContext2D,
    mapCanvas: HTMLCanvasElement,
    mapPx: { x: number; y: number; widthPx: number; heightPx: number },
    dpi: number,
    mapDpi: number
): void {
    const ratio = Math.abs(mapDpi / dpi - 1) < SAME_DPI ? 1 : mapDpi / dpi;
    const sw = mapPx.widthPx * ratio;
    const sh = mapPx.heightPx * ratio;
    // Whole pixels at the same resolution: nothing is resampled, nothing is blurred.
    const at = (surplus: number): number => (ratio === 1 ? Math.round(surplus / 2) : surplus / 2);
    const sx = Math.max(0, at(mapCanvas.width - sw));
    const sy = Math.max(0, at(mapCanvas.height - sh));
    ctx.drawImage(mapCanvas, sx, sy, sw, sh, mapPx.x, mapPx.y, mapPx.widthPx, mapPx.heightPx);
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Assembles the final composed page canvas.
 *
 * Pass the same `mapCanvas` (from OffscreenSession.getCanvas()) whenever only
 * the title, description, or overlay checkboxes change — this avoids triggering
 * a new off-screen render.
 */
export async function createComposedCanvas(
    mapCanvas: HTMLCanvasElement,
    zones: PageZones,
    // qualite Q3.3 (26/07/2026) — genuinely unused in the body (page dimensions are
    // recomputed from pageSizeMm/dpi below instead). Kept in the signature: 3 production
    // call sites and the full test suite pass a real computed value, and dropping it would
    // be a public API change unrelated to this sprint. Worth a closer look — see backlog.
    _targetPixels: Record<keyof PageZones, { widthPx: number; heightPx: number }>,
    opts: ComposeOptions
): Promise<HTMLCanvasElement> {
    const { dpi, pageSizeMm } = opts;
    const pageWidthPx = mmToPx(pageSizeMm.widthMm, dpi);
    const pageHeightPx = mmToPx(pageSizeMm.heightMm, dpi);

    const canvas = document.createElement("canvas");
    canvas.width = pageWidthPx;
    canvas.height = pageHeightPx;

    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("[GeoLeaf.Print] createComposedCanvas: no 2D context.");

    // White background
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, pageWidthPx, pageHeightPx);

    // --- Map zone ---
    const mapPx = _rectMmToPx(zones.map, dpi);
    _drawMapZone(ctx, mapCanvas, mapPx, dpi, opts.mapDpi);

    // --- Scale bar (bottom-left of the map zone), then north arrow (top-right) ---
    if (opts.includeScale || opts.includeNorthArrow) {
        const { drawScaleOverlay, drawNorthArrow } = await _loadMapOverlays();
        if (opts.includeScale) drawScaleOverlay(ctx, mapPx, opts.scaleDenominator, dpi);
        if (opts.includeNorthArrow) await drawNorthArrow(ctx, mapPx, dpi);
    }

    // --- Title zone ---
    if (zones.title.height > 0 && opts.title.trim()) {
        const { drawTitle } = await _loadMapOverlays();
        const titlePx = _rectMmToPx(zones.title, dpi);
        drawTitle(ctx, titlePx, opts.title, opts.subtitle ?? "", dpi);
    }

    // --- Legend zone ---
    if (zones.legend.height > 0) {
        opts.legend?.draw(ctx, _rectMmToPx(zones.legend, dpi), dpi);
    }

    // --- Footer zone ---
    if (zones.footer.height > 0) {
        const { drawFooter } = await _loadMapOverlays();
        drawFooter(ctx, _rectMmToPx(zones.footer, dpi), opts, dpi);
    }

    // --- Annotations overlay (measure plugin DOM overlays, repainted at print DPI) ---
    await _drawAnnotationsOverlay(ctx, mapPx, opts, dpi);

    // --- Custom slots ---
    _drawCustomSlots(ctx, zones, dpi);

    return canvas;
}

/** Resolves the mm rect of a custom slot from its placement (zones or fixed overlay corners). */
function _resolveSlotRect(placement: ComposeSlot["placement"], zones: PageZones): Rect | undefined {
    switch (placement) {
        case "title":
            return zones.title;
        case "legend":
            return zones.legend;
        case "footer":
            return zones.footer;
        case "overlay-tl":
            return { x: zones.map.x, y: zones.map.y, width: 40, height: 40 };
        case "overlay-tr":
            return { x: zones.map.x + zones.map.width - 40, y: zones.map.y, width: 40, height: 40 };
        case "overlay-bl":
            return {
                x: zones.map.x,
                y: zones.map.y + zones.map.height - 40,
                width: 40,
                height: 40,
            };
        case "overlay-br":
            return {
                x: zones.map.x + zones.map.width - 40,
                y: zones.map.y + zones.map.height - 40,
                width: 40,
                height: 40,
            };
    }
}

/** Renders all registered custom slots after the built-in zones. */
function _drawCustomSlots(ctx: CanvasRenderingContext2D, zones: PageZones, dpi: number): void {
    for (const slot of _slots) {
        const rectMm = _resolveSlotRect(slot.placement, zones);
        if (rectMm) {
            slot.render(ctx, _rectPx(rectMm, dpi), undefined);
        }
    }
}

/** Draws measure-plugin annotations over the map zone, repainted at print DPI. */
async function _drawAnnotationsOverlay(
    ctx: CanvasRenderingContext2D,
    mapPx: { x: number; y: number; widthPx: number; heightPx: number },
    opts: ComposeOptions,
    dpi: number
): Promise<void> {
    if (opts.includeAnnotations === false || !opts.bbox) return;
    const annotations =
        (
            getGeoLeaf()?.Measure as
                { getPrintableAnnotations?(): PrintableAnnotation[] } | undefined
        )?.getPrintableAnnotations?.() ?? [];
    if (annotations.length > 0) {
        const { drawAnnotations } = await _loadMapOverlays();
        drawAnnotations(ctx, mapPx, opts.bbox, annotations, dpi);
    }
}
