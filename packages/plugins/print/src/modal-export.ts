/*!
 * @geoleaf-plugins/print — Preview modal: export
 *
 * Composes the page at full quality, hands it to the exporter registered for the chosen
 * format, falls back to the server when the canvas is tainted, and names the downloaded
 * file. Split from `modal-open.ts`, which keeps the modal's state and wiring.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import type * as MaplibreGL from "maplibre-gl";
import { downloadBlob, getGeoLeaf } from "@geoleaf/host-runtime";
import { createComposedCanvas } from "./layout-composer.js";
import { tryServerFallback, buildServerPayload } from "./server-fallback.js";
import type { PrintConfig } from "./config.js";
import type { ModalDom } from "./modal-dom.js";
import type { ComposeArgs } from "./modal-compose.js";
import type { ComposedExportOpts, PageOrientation } from "./types.js";

/** What the export reads off the open modal, and the one field it writes (`failure`). */
export interface ExportState {
    dom: ModalDom;
    config: PrintConfig;
    orientation: PageOrientation;
    /** Selected paper format. */
    format: string;
    /** Last off-screen capture; null until the session is ready. */
    mapCanvas: HTMLCanvasElement | null;
    /** Why the last export produced nothing — an i18n key, read when the click finds no blob. */
    failure: string | null;
}

/** Signature of a format exporter registered on `GeoLeaf.Print._getExporter`. */
type CanvasExporter = (canvas: HTMLCanvasElement, opts: ComposedExportOpts) => Promise<Blob | null>;
// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

/**
 * Calls the exporter registered for the given format.
 * Returns null when no exporter is found or when the exporter fails with a
 * non-security error. Re-throws DOMException (SecurityError) so the caller can
 * detect a tainted canvas and activate the server fallback.
 */
async function _tryExport(
    format: string,
    canvas: HTMLCanvasElement,
    opts: ComposedExportOpts
): Promise<Blob | null> {
    const exporter = (
        getGeoLeaf()?.Print as
            { _getExporter?(format: string): CanvasExporter | undefined } | undefined
    )?._getExporter?.(format);
    if (typeof exporter !== "function") {
        console.warn(`[GeoLeaf.Print] No exporter registered for format "${format}".`);
        return null;
    }
    try {
        return await exporter(canvas, opts);
    } catch (err) {
        // Re-throw SecurityError so the caller can try the server fallback.
        if (err instanceof DOMException) throw err;
        console.warn(`[GeoLeaf.Print] Exporter "${format}" failed:`, err);
        return null;
    }
}

/** Server-side re-render, used when the local canvas is tainted by a non-CORS tile source. */
async function _serverFallback(
    state: ExportState,
    args: ComposeArgs,
    format: string,
    nativeMap: MaplibreGL.Map | null
): Promise<Blob | null> {
    const { config, dom } = state;
    if (!config.serverEndpoint || !nativeMap) {
        state.failure = "print.error.tainted";
        const msg =
            getGeoLeaf()?.I18n?.getLabel?.("print.error.tainted") ??
            "Export impossible : certains fonds de carte ne supportent pas le CORS.";
        console.warn("[GeoLeaf.Print]", msg);
        return null;
    }
    const payload = buildServerPayload(
        nativeMap,
        args.bbox,
        {
            format: state.format,
            orientation: state.orientation,
            dpi: config.dpi,
            margins: config.margins,
        },
        {
            title: dom.titleInput.value,
            description: dom.descArea.value,
            includeLegend: dom.legend.input.checked,
            includeScale: dom.scale.input.checked,
            includeNorthArrow: dom.north.input.checked,
        },
        format
    );
    const blob = await tryServerFallback(payload, config);
    if (!blob) state.failure = "print.error.serverFailed";
    return blob;
}

/**
 * Composes at full quality then hands the canvas to the format exporter. Resolves `null` when
 * no map was captured yet, or when the export failed (`state.failure` then says why).
 */
export async function runExport(
    state: ExportState,
    args: ComposeArgs,
    format: string,
    nativeMap: MaplibreGL.Map | null
): Promise<Blob | null> {
    // Nothing captured: the caller says why, rather than composing over a missing canvas.
    if (!state.mapCanvas) return null;
    const composed = await createComposedCanvas(
        state.mapCanvas,
        args.zones,
        args.targetPx,
        args.composeOpts
    );
    const exportOpts: ComposedExportOpts = {
        format,
        orientation: state.orientation,
        widthMm: args.widthMm,
        heightMm: args.heightMm,
        quality: state.config.jpgQuality,
    };
    try {
        return await _tryExport(format, composed, exportOpts);
    } catch {
        // DOMException (SecurityError) = tainted canvas.
        return _serverFallback(state, args, format, nativeMap);
    }
}

/** Shows, or clears, the failure line of the modal. */
export function showFailure(state: ExportState, key: string | null): void {
    const { status } = state.dom;
    status.hidden = key === null;
    status.textContent = key === null ? "" : (getGeoLeaf()?.I18n?.getLabel?.(key) ?? key);
}

/** Downloads the exported blob under a filename derived from the title. */
export async function downloadExport(
    state: ExportState,
    blob: Blob,
    format: string
): Promise<void> {
    const slug = (state.dom.titleInput.value.trim() || "carte")
        .replace(/[^a-zA-Z0-9À-ɏ_-]/g, "_")
        .slice(0, 80);
    // The extension the exporter DECLARED: everything that was not PDF was named `.jpg`.
    const declared = (
        getGeoLeaf()?.Print as { _getExporterMeta?(f: string): { extension?: string } } | undefined
    )?._getExporterMeta?.(format)?.extension;
    await downloadBlob(blob, `${slug}.${declared ?? (format === "pdf" ? "pdf" : "jpg")}`);
}
