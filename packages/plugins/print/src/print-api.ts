/*!
 * @geoleaf-plugins/print — API implementation
 * © 2026 Mattieu Pottier — MIT License
 *
 * The print pipeline behind `GeoLeaf.Print.*`: the shared capture→compose stage
 * (`_capture`), the zone/include resolution, and the exported operations.
 *
 * Split out of `public-api.ts`, which held 13 functions and 19 branches —
 * the entire pipeline, not a facade. `public-api.ts` now only shapes the API object
 * (INV-FACADE). The S6 invariant still holds here: the zones `_capture` renders must
 * match the zones `buildComposeArgs` composes — it computes them for both —, or the printed scale drifts from the
 * locked one.
 * https://geoleaf.dev
 */
import type {
    PrintFlowOptions,
    CaptureOptions,
    CaptureResult,
    ComposeSlot,
    ExportOptions,
    ExporterFn,
    PageFormatDef,
    PageOrientation,
    EmpriseBbox,
} from "./types.js";
import { _warnNoCore, canvasCeiling } from "./internal.js";
import { openPrintFlow as _openPrintFlow } from "./flow.js";
import {
    captureExtent as _captureExtent,
    captureViewport as _captureViewport,
} from "./offscreen-render.js";
import {
    mercatorY,
    orientationOf,
    registerPageFormat as _registerPageFormat,
} from "./page-format.js";
import {
    createComposedCanvas,
    prepareLegend,
    registerSlot as _registerSlot,
} from "./layout-composer.js";
import {
    registerExporter as _registerExporter,
    getExporter,
    getExporterMeta,
    type ExporterMeta,
} from "./format-registry.js";
import { downloadBlob } from "@geoleaf/host-runtime";
import { exportFilename } from "./export-filename.js";
import { getPrintConfig } from "./config.js";
import { buildComposeArgs } from "./page-args.js";

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/** The middle of an extent, as the sheet shows it: latitudes are not even on a Mercator map. */
function _middle(bbox: EmpriseBbox): { lng: number; lat: number } {
    const middle = Math.atan(Math.sinh((mercatorY(bbox.minLat) + mercatorY(bbox.maxLat)) / 2));
    return { lng: (bbox.minLng + bbox.maxLng) / 2, lat: (middle * 180) / Math.PI };
}

/**
 * Shared pipeline for exportImage() and exportPDF():
 * capture → compose → return canvas + metadata.
 */
async function _capture(opts: ExportOptions): Promise<{
    composed: HTMLCanvasElement;
    widthMm: number;
    heightMm: number;
    orientation: PageOrientation;
} | null> {
    const config = getPrintConfig();
    const askedDpi = opts.dpi ?? config.dpi ?? 300;
    const format = opts.format ?? config.defaultFormat ?? "A4";

    // 1 — Off-screen render
    const capture = await _runCapture(opts, format, askedDpi);
    if (!capture) return null;

    // 2 — Orientation (from opts, or re-derived from captured bbox)
    const orientation: PageOrientation = opts.orientation ?? orientationOf(capture.bbox);

    // 3 — The page, sized like the window's: one computation for both, so that what the window
    //     prints and what the API prints cannot drift apart.
    const flags = _resolveIncludeFlags(opts, config);
    const maxCanvasPx = canvasCeiling(config);
    const args = buildComposeArgs({
        format,
        orientation,
        lockedScale: capture.scaleDenominator,
        center: _middle(capture.bbox),
        dpi: askedDpi,
        ...(maxCanvasPx !== undefined && { maxCanvasPx }),
        capture: capture.canvas,
        title: opts.title ?? "",
        description: opts.description ?? "",
        legend: flags.includeLegend ? await prepareLegend() : null,
        includeScale: flags.includeScale,
        includeNorthArrow: flags.includeNorthArrow,
        includeAnnotations: flags.includeAnnotations,
    });
    if (!args) {
        console.warn("[GeoLeaf.Print] Unknown paper format:", format);
        return null;
    }
    const { zones, targetPx, composeOpts, widthMm, heightMm } = args;
    const composed = await createComposedCanvas(capture.canvas, zones, targetPx, composeOpts);

    return { composed, widthMm, heightMm, orientation };
}

/** Runs the off-screen capture (by bbox or current viewport), returning null on failure. */
async function _runCapture(
    opts: ExportOptions,
    format: string,
    dpi: number
): Promise<CaptureResult | null> {
    try {
        if (opts.bbox) {
            const orientation: PageOrientation = opts.orientation ?? orientationOf(opts.bbox);
            return await _captureExtent(opts.bbox, { format, orientation, dpi });
        }
        return await _captureViewport({
            format,
            ...(opts.orientation !== undefined && { orientation: opts.orientation }),
            dpi,
        });
    } catch (err) {
        console.warn("[GeoLeaf.Print] capture failed:", err);
        return null;
    }
}

/** Resolves what the page includes from opts, then the config, then the built-in defaults. */
function _resolveIncludeFlags(
    opts: ExportOptions,
    config: ReturnType<typeof getPrintConfig>
): Record<"includeLegend" | "includeScale" | "includeNorthArrow" | "includeAnnotations", boolean> {
    return {
        includeLegend: opts.includeLegend ?? config.includeLegend ?? false,
        includeScale: opts.includeScale ?? config.includeScale ?? true,
        includeNorthArrow: opts.includeNorthArrow ?? config.includeNorthArrow ?? true,
        includeAnnotations: opts.includeAnnotations ?? config.includeAnnotations ?? true,
    };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Opens the interactive print flow: area, preview, settings and export in one panel.
 * Resolves with the exported Blob, or null if the user cancels.
 */
export function openPrintFlow(opts?: PrintFlowOptions): Promise<Blob | null> {
    return _openPrintFlow(opts ?? {});
}

/**
 * Re-renders the map off-screen over the given geographic extent at the
 * requested format and DPI. Returns the map zone canvas (before composition).
 */
export async function captureExtent(
    bbox: EmpriseBbox,
    opts: CaptureOptions = {}
): Promise<CaptureResult | null> {
    if (_warnNoCore("captureExtent")) return null;
    try {
        return await _captureExtent(bbox, opts);
    } catch (err) {
        console.warn("[GeoLeaf.Print] captureExtent failed:", err);
        return null;
    }
}

/**
 * Captures the extent matching the current viewport (format from config, A4 by default).
 */
export async function captureViewport(opts?: CaptureOptions): Promise<CaptureResult | null> {
    if (_warnNoCore("captureViewport")) return null;
    try {
        return await _captureViewport(opts ?? {});
    } catch (err) {
        console.warn("[GeoLeaf.Print] captureViewport failed:", err);
        return null;
    }
}

/** Composes the page, exports it in a built-in format and downloads it; `null` on failure. */
async function _export(
    operation: string,
    format: "jpg" | "pdf",
    opts: ExportOptions
): Promise<Blob | null> {
    if (_warnNoCore(operation)) return null;
    try {
        const result = await _capture(opts);
        if (!result) return null;

        const exporter = getExporter(format);
        if (!exporter) {
            const name = format.toUpperCase();
            console.warn(`[GeoLeaf.Print] ${operation}: ${name} exporter not registered.`);
            return null;
        }
        const { composed, orientation, widthMm, heightMm } = result;
        const quality = opts.quality ?? getPrintConfig().jpgQuality;
        const blob = await exporter(composed, { format, orientation, widthMm, heightMm, quality });
        await downloadBlob(blob, exportFilename(opts.filename || (opts.title ?? ""), format));
        return blob;
    } catch (err) {
        console.warn(`[GeoLeaf.Print] ${operation} failed:`, err);
        return null;
    }
}

/**
 * Composes and exports the map as a JPEG image, then downloads it.
 * Returns the Blob, or null on failure.
 */
export async function exportImage(opts: ExportOptions): Promise<Blob | null> {
    return _export("exportImage", "jpg", opts);
}

/**
 * Composes and exports the map as a PDF (loads jsPDF dynamically), then downloads it.
 * Returns the Blob, or null on failure.
 */
export async function exportPDF(opts: ExportOptions): Promise<Blob | null> {
    return _export("exportPDF", "pdf", opts);
}

/**
 * Registers a custom export format.
 * @param format - Case-insensitive format identifier (e.g. `"png"`).
 * @param fn - Exporter function that receives the composed canvas and returns a Blob.
 * @param meta - `extension` of the downloaded file (without the dot) and `label` of its button,
 *   used when the dictionary carries no `print.btn.<format>`. Without them, a third-party format
 *   was saved as `.jpg` and its button read `print.btn.<format>`.
 * @example
 * GeoLeaf.Print.registerExporter("png", pngExporter, { extension: "png", label: "PNG" });
 */
export function registerExporter(format: string, fn: ExporterFn, meta?: ExporterMeta): void {
    _registerExporter(format, fn, meta);
}

/**
 * Registers a custom paper format (A2, A1, A0, …).
 * @param name - Format identifier (e.g. `"A2"`).
 * @param def - Format definition with dimensions and zone computation.
 */
export function registerPageFormat(name: string, def: PageFormatDef): void {
    _registerPageFormat(name, def);
}

/**
 * Registers a custom composition slot (cartouche, extra fields, …).
 * Slots are drawn after all built-in zones, at the requested `placement`.
 * Registering twice with the same `id` replaces the previous slot.
 * @param slot - Slot definition: id, placement, and a canvas render callback.
 */
export function registerSlot(slot: ComposeSlot): void {
    _registerSlot(slot);
}

/** @internal What a registered exporter declared (extension, label) — read by the panel. */
export function _getExporterMeta(format: string): ExporterMeta | undefined {
    return getExporterMeta(format);
}

/**
 * Returns the registered ExporterFn for the given format.
 * @internal Used by `_tryExport`, in `panel-export.ts`.
 */
export function _getExporter(format: string): ExporterFn | undefined {
    return getExporter(format);
}
