/**
 * The code that writes a PDF is a file of its own, which may not be on the device: brought ahead
 * when a flow opens, and named when it is missing. On its own, the mock taking jsPDF away.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const load = vi.hoisted(() => ({ asked: 0 }));

vi.mock("jspdf", () => {
    load.asked++;
    throw new TypeError("Failed to fetch dynamically imported module");
});

import { pdfExporterFn, preloadPdfWriter } from "../exporters/pdf-exporter.js";

describe("the code writing the PDF, when it does not come", () => {
    const rejected = vi.fn();
    afterEach(() => {
        process.off("unhandledRejection", rejected);
    });

    it("🛑 fails in silence when brought ahead: nobody asked for a PDF yet", async () => {
        process.on("unhandledRejection", rejected);
        preloadPdfWriter();
        await vi.waitFor(() => expect(load.asked).toBeGreaterThan(0));
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(rejected).not.toHaveBeenCalled();
    });

    it("🛑 is named when the PDF is asked for", async () => {
        const page = document.createElement("canvas");
        const opts = { format: "pdf", orientation: "portrait", widthMm: 210, heightMm: 297 };
        await expect(pdfExporterFn(page, opts as never)).rejects.toMatchObject({
            labelKey: "print.error.pdfWriter",
        });
    });
});
