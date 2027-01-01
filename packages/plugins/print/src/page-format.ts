/*!
 * @geoleaf-plugins/print — Paper format registry
 *
 * Provides:
 *  - Built-in A4 / A3 definitions; registerPageFormat() for A2/A1/A0
 *  - computeZones()        → PageZones in mm (title / map / legend / footer)
 *  - computeBbox()         → EmpriseBbox from centre + locked scale + format
 *  - computeTargetPixels() → pixel dimensions per zone at a given DPI
 *  - mapViewport()         → size, density and camera of the off-screen map
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import type {
    EmpriseBbox,
    PageFormatDef,
    PageMargins,
    PageOrientation,
    PageZones,
    Rect,
    ZoneOptions,
} from "./types.js";
import { getPrintConfig } from "./config.js";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Earth radius used for Web Mercator projection (EPSG:3857). */
export const R_EARTH = 6_378_137;

/**
 * Ground resolution (m/px) at zoom 0 on the equator, for MapLibre's zoom: `2·π·R_EARTH / 512`.
 * MapLibre's zoom levels follow 512-px tiles. The 256-px figure of raster tile servers
 * (156543.04) aimed the camera one zoom level too close: the sheet was drawn at twice the scale
 * its own bar and denominator stated. Same value as the core's scale maths.
 */
export const METERS_PER_PIXEL_AT_ZOOM_0 = (2 * Math.PI * R_EARTH) / 512;

/**
 * Dots per inch of a CSS pixel — what the screen's scale is computed with (`calculateMapScale`).
 * At this resolution the printed map has the zoom of the screen at the same scale.
 */
export const SCREEN_DPI = 96;

/** Title band height (mm) when a title is present. */
const TITLE_HEIGHT_MM = 14;

/** Legend band height (mm) when the caller does not say what the legend needs. */
const LEGEND_HEIGHT_MM = 24;

/** Footer band height (mm) when a footer (basemap credit, description) is present. */
const FOOTER_HEIGHT_MM = 10;

/** What one notice adds to the footer band (mm): a line of its text. */
const NOTICE_HEIGHT_MM = 4;

/**
 * Zone options for a pure map-zone layout — no title / legend / footer band.
 * This is the *maximum* map zone for a given format: every band can only shrink it.
 * Used to size off-screen captures, which are deliberately rendered as a superset
 * of the composed map zone so that toggling a band never forces a re-render.
 */
export const ZONE_OPTS_MAP_ONLY: ZoneOptions = {
    includeTitle: false,
    includeLegend: false,
    includeScale: false,
    includeNorthArrow: false,
    includeFooter: false,
};

// ---------------------------------------------------------------------------
// Internal registry
// ---------------------------------------------------------------------------

const _formatRegistry = new Map<string, PageFormatDef>();

// ---------------------------------------------------------------------------
// Zone computation
// ---------------------------------------------------------------------------

/**
 * Computes zone layout (title / map / legend / footer) in mm for the given
 * format dimensions, orientation, and included zone options.
 * Margins are read from printConfig at call time.
 */
function _computeZonesForFormat(
    portraitWidthMm: number,
    portraitHeightMm: number,
    orientation: PageOrientation,
    opts: ZoneOptions
): PageZones {
    const margins: PageMargins = getPrintConfig().margins;

    const pageW = orientation === "landscape" ? portraitHeightMm : portraitWidthMm;
    const pageH = orientation === "landscape" ? portraitWidthMm : portraitHeightMm;

    const usableX = margins.left;
    const usableY = margins.top;
    const usableW = pageW - margins.left - margins.right;
    const usableH = pageH - margins.top - margins.bottom;

    const titleH = opts.includeTitle ? TITLE_HEIGHT_MM : 0;
    const legendH = opts.includeLegend ? (opts.legendHeightMm ?? LEGEND_HEIGHT_MM) : 0;
    // Footer band (attribution + optional description), drawn below the legend.
    const footerH = opts.includeFooter
        ? FOOTER_HEIGHT_MM + (opts.footerNotices ?? 0) * NOTICE_HEIGHT_MM
        : 0;

    const mapH = usableH - titleH - legendH - footerH;

    const title: Rect = { x: usableX, y: usableY, width: usableW, height: titleH };
    const map: Rect = { x: usableX, y: usableY + titleH, width: usableW, height: mapH };
    const legend: Rect = {
        x: usableX,
        y: usableY + titleH + mapH,
        width: usableW,
        height: legendH,
    };
    const footer: Rect = {
        x: usableX,
        y: usableY + titleH + mapH + legendH,
        width: usableW,
        height: footerH,
    };

    return { title, map, legend, footer };
}

/** Builds a PageFormatDef for a portrait-dimensioned ISO format. */
function _makeFormatDef(widthMm: number, heightMm: number): PageFormatDef {
    return {
        widthMm,
        heightMm,
        computeZones(orientation: PageOrientation, opts: ZoneOptions): PageZones {
            return _computeZonesForFormat(widthMm, heightMm, orientation, opts);
        },
    };
}

// ---------------------------------------------------------------------------
// Built-in formats
// ---------------------------------------------------------------------------

_formatRegistry.set("A4", _makeFormatDef(210, 297));
_formatRegistry.set("A3", _makeFormatDef(297, 420));

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Returns the PageFormatDef for the given format name, or `undefined` if unknown.
 */
export function getPageFormat(name: string): PageFormatDef | undefined {
    return _formatRegistry.get(name);
}

/**
 * Registers a custom paper format (A2, A1, A0, …).
 * Overwrites any existing entry with the same name.
 */
export function registerPageFormat(name: string, def: PageFormatDef): void {
    _formatRegistry.set(name, def);
}

/**
 * Returns the page dimensions in mm after the orientation swap, or `null` when
 * the format is not registered. Formats are stored portrait-dimensioned, so
 * landscape swaps width and height.
 */
export function resolvePageDimensions(
    formatName: string,
    orientation: PageOrientation
): { widthMm: number; heightMm: number } | null {
    const def = _formatRegistry.get(formatName);
    if (!def) return null;
    return orientation === "landscape"
        ? { widthMm: def.heightMm, heightMm: def.widthMm }
        : { widthMm: def.widthMm, heightMm: def.heightMm };
}

/**
 * Computes zone layout (in mm) for the given format, orientation, and zone options.
 * Falls back to A4 if the format name is not registered.
 */
export function computeZones(
    formatName: string,
    orientation: PageOrientation,
    opts: ZoneOptions
): PageZones {
    const def = _formatRegistry.get(formatName) ?? _formatRegistry.get("A4")!;
    return def.computeZones(orientation, opts);
}

/**
 * How many Web Mercator metres one metre of ground takes at a latitude: 1 at the equator, 1.52 at
 * 48.85°. A scale denominator speaks of the ground; the projection, and the map, do not.
 */
export function mercatorStretch(lat: number): number {
    return 1 / Math.cos((lat * Math.PI) / 180);
}

/** How far north a latitude lies on the map: radians of longitude, the unit of its width. */
export function mercatorY(lat: number): number {
    return Math.asinh(Math.tan((lat * Math.PI) / 180));
}

/**
 * The orientation of the page an extent calls for: its sides compared as the map draws them, a
 * degree of latitude being longer than one of longitude away from the equator.
 */
export function orientationOf(bbox: EmpriseBbox): PageOrientation {
    const width = ((bbox.maxLng - bbox.minLng) * Math.PI) / 180;
    return width >= mercatorY(bbox.maxLat) - mercatorY(bbox.minLat) ? "landscape" : "portrait";
}

/**
 * Computes the geographic bounding box for the map zone, given a locked scale denominator,
 * a format, an orientation, and a centre point.
 *
 * The scale denominator is held constant: changing the format changes the bbox, not the scale.
 * Uses Web Mercator projection (EPSG:3857) for accuracy.
 *
 * `zoneOpts` describes which bands (title, legend, footer) the page carries — they
 * shrink the map zone, hence the ground it covers at the locked scale. Omitting it
 * yields the full-page map zone ({@link ZONE_OPTS_MAP_ONLY}), which is what the
 * off-screen capture is sized against.
 */
export function computeBbox(
    formatName: string,
    scaleDenominator: number,
    orientation: PageOrientation,
    center: { lng: number; lat: number },
    zoneOpts: ZoneOptions = ZONE_OPTS_MAP_ONLY
): EmpriseBbox {
    // Derived from computeZones so the bands are honoured — recomputing the margins
    // here is what let the bbox claim the whole page while a band had shrunk it.
    const mapZone = computeZones(formatName, orientation, zoneOpts).map;
    const mapW = mapZone.width;
    const mapH = mapZone.height;

    // Ground dimensions — (mm / 1000) × scaleDenominator — as the projection stretches them.
    const stretch = mercatorStretch(center.lat);
    const groundWidthM = (mapW / 1000) * scaleDenominator * stretch;
    const groundHeightM = (mapH / 1000) * scaleDenominator * stretch;

    // Project centre to Web Mercator (metres)
    const lngRad = (center.lng * Math.PI) / 180;
    const latRad = (center.lat * Math.PI) / 180;
    const xC = R_EARTH * lngRad;
    const yC = R_EARTH * Math.log(Math.tan(Math.PI / 4 + latRad / 2));

    // Extend ±half ground dimension
    const xMin = xC - groundWidthM / 2;
    const xMax = xC + groundWidthM / 2;
    const yMin = yC - groundHeightM / 2;
    const yMax = yC + groundHeightM / 2;

    // Inverse projection back to WGS-84
    const minLng = (xMin / R_EARTH) * (180 / Math.PI);
    const maxLng = (xMax / R_EARTH) * (180 / Math.PI);
    const minLat = (2 * Math.atan(Math.exp(yMin / R_EARTH)) - Math.PI / 2) * (180 / Math.PI);
    const maxLat = (2 * Math.atan(Math.exp(yMax / R_EARTH)) - Math.PI / 2) * (180 / Math.PI);

    return { minLng, minLat, maxLng, maxLat };
}

/**
 * Computes the MapLibre zoom level that renders the map at the target print scale, for a map
 * measured in CSS pixels. The inverse of calculateMapScale (scale-utils.ts): the zoom the screen
 * has at that scale.
 *
 * metersPerPixelTarget = scaleDenominator × 0.0254 / SCREEN_DPI
 * zoom = log₂(METERS_PER_PIXEL_AT_ZOOM_0 × cos(lat) / metersPerPixelTarget)
 */
function _zoomAtScale(scaleDenominator: number, lat: number): number {
    const metersPerPixelTarget = (scaleDenominator * 0.0254) / SCREEN_DPI;
    return Math.log2(
        (METERS_PER_PIXEL_AT_ZOOM_0 * Math.cos((lat * Math.PI) / 180)) / metersPerPixelTarget
    );
}

/** Size, resolution and camera of the off-screen map a sheet is drawn with. */
export interface MapViewport {
    /** Printed size of the map, in mm. */
    widthMm: number;
    heightMm: number;
    /** Resolution asked for, in dots per inch of paper. */
    dpi: number;
    center: [number, number];
    /** MapLibre zoom for a map measured in CSS pixels: the screen's zoom at this scale. */
    zoom: number;
}

/**
 * Sizes and aims the off-screen map for the given format and scale.
 *
 * The viewport is deliberately computed against {@link ZONE_OPTS_MAP_ONLY} — the
 * *largest* map zone the format can yield. Bands (title, legend, footer) only ever
 * shrink that zone, so the captured canvas is always a superset of what gets
 * composed, and toggling a band needs a re-composition but never a re-render.
 * `createComposedCanvas` crops the surplus rather than squeezing it.
 *
 * @param format - Paper format.
 * @param orientation - Page orientation.
 * @param scaleDenominator - Scale the sheet is printed at.
 * @param center - What the sheet is centred on.
 * @param dpi - Resolution asked for.
 * @param maxCanvasPx - Ceiling on the whole page's pixels: lowers the resolution to fit.
 * @returns `null` for an unregistered format.
 */
export function mapViewport(
    format: string,
    orientation: PageOrientation,
    scaleDenominator: number,
    center: { lng: number; lat: number },
    dpi: number,
    maxCanvasPx?: number
): MapViewport | null {
    const page = resolvePageDimensions(format, orientation);
    if (!page) return null;
    const { width, height } = computeZones(format, orientation, ZONE_OPTS_MAP_ONLY).map;
    return {
        widthMm: width,
        heightMm: height,
        dpi: pageBoundedDpi(page.widthMm, page.heightMm, dpi, maxCanvasPx),
        center: [center.lng, center.lat],
        zoom: _zoomAtScale(scaleDenominator, center.lat),
    };
}

/**
 * The resolution a captured map was drawn at, read from its width: the capture covers the
 * format's whole map zone ({@link ZONE_OPTS_MAP_ONLY}), whatever resolution was asked for.
 */
export function captureDpi(
    capture: { width: number },
    format: string,
    orientation: PageOrientation
): number {
    const zone = computeZones(format, orientation, ZONE_OPTS_MAP_ONLY).map;
    return (capture.width / zone.width) * 25.4;
}

/**
 * The DPI at which the WHOLE page stays under `maxPx` — the composition, not only its map zone.
 *
 * @returns `dpi` unchanged when no ceiling is set or the page already fits.
 */
export function pageBoundedDpi(
    widthMm: number,
    heightMm: number,
    dpi: number,
    maxPx?: number
): number {
    if (!maxPx) return dpi;
    const px = (widthMm / 25.4) * dpi * (heightMm / 25.4) * dpi;
    return px <= maxPx ? dpi : Math.floor(dpi * Math.sqrt(maxPx / px));
}

/** Millimetres of paper as whole pixels at `dpi`. */
export function mmToPx(mm: number, dpi: number): number {
    return Math.round((mm / 25.4) * dpi);
}

/**
 * Computes pixel dimensions for each zone at the target DPI.
 * Returns `{ map, title, legend, footer }` each with `widthPx` and `heightPx`.
 */
export function computeTargetPixels(
    zones: PageZones,
    dpi: number
): Record<keyof PageZones, { widthPx: number; heightPx: number }> {
    const size = ({ width, height }: Rect): { widthPx: number; heightPx: number } => ({
        widthPx: mmToPx(width, dpi),
        heightPx: mmToPx(height, dpi),
    });
    return {
        map: size(zones.map),
        title: size(zones.title),
        legend: size(zones.legend),
        footer: size(zones.footer),
    };
}
