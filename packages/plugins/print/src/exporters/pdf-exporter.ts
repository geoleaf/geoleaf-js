/*!
 * @geoleaf-plugins/print — PDF exporter (jsPDF lazy chunk)
 *
 * jsPDF is loaded via a dynamic import() so it lands in a separate lazy chunk
 * (geoleaf-print.jspdf-<hash>.js) — it never weighs on the plugin's load-time cost.
 * The browser downloads it when a print flow opens, ahead of the first PDF: the page may be
 * exported away from the network. The chunk ships alongside the plugin entry (see
 * scripts/build-deploy.cjs) so the import resolves.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import type { ComposedExportOpts, ExporterFn } from "../types.js";

/** Brings the code that writes the PDF, ahead of the export. A failure is said by the export. */
export function preloadPdfWriter(): void {
    import("jspdf").catch(() => {});
}

/** The failure of an export whose writer is not on the device, and what the window says of it. */
function _writerMissing(cause: unknown): never {
    const error = new Error("[GeoLeaf.Print] the code writing the PDF did not load.", { cause });
    throw Object.assign(error, { labelKey: "print.error.pdfWriter" });
}

/**
 * Exports the composed canvas as a PDF Blob. Rejects with a `labelKey` — what the window says —
 * when the code writing it cannot be loaded.
 *
 * jsPDF orientation shorthand: 'p' = portrait, 'l' = landscape.
 */
export const pdfExporterFn: ExporterFn = async (
    canvas: HTMLCanvasElement,
    opts: ComposedExportOpts
): Promise<Blob> => {
    const { jsPDF } = await import("jspdf").catch(_writerMissing);
    const { widthMm, heightMm, orientation } = opts;

    const doc = new jsPDF({
        unit: "mm",
        format: [widthMm, heightMm],
        orientation: orientation === "landscape" ? "l" : "p",
    });

    // Use JPEG for the image data — smaller file size, acceptable quality for maps.
    const dataUrl = canvas.toDataURL("image/jpeg", opts.quality ?? 0.92);
    // What a canvas past the device's limit gives: an empty address, and no error.
    if (!dataUrl.startsWith("data:image")) throw new Error("[GeoLeaf.Print] empty page.");
    doc.addImage(dataUrl, "JPEG", 0, 0, widthMm, heightMm);

    return doc.output("blob");
};
