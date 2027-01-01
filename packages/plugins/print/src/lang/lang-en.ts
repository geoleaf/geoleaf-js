/*!
 * @geoleaf-plugins/print — EN dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { PrintLangDict } from "./lang-fr.js";

const langPrintEn: PrintLangDict = {
    "print.toolbar.button": "Print",
    "print.emprise.hint": "Draw the area to print",
    "print.emprise.hint.touch": "Draw the area with your finger",
    "print.emprise.keyboard": "Enter the area",
    "print.emprise.prompt": "Area to print",
    "print.modal.field.title": "Title",
    "print.modal.field.description": "Description",
    "print.modal.check.scale": "Scale bar",
    "print.modal.check.northArrow": "North arrow",
    "print.modal.check.annotations": "Annotations",
    "print.modal.format": "Paper format",
    "print.modal.scaleLocked": "Locked scale",
    "print.modal.redefineExtent": "Choose the area on the map",
    "print.modal.options": "Page elements",
    "print.modal.previewAlt": "Preview of the {format} page, scale 1:{scale}",
    "print.btn.pdf": "PDF",
    "print.btn.jpg": "JPG",
    "print.error.tainted":
        "Cannot export: a tile source does not support CORS. Configure a server endpoint or use CORS-compatible sources.",
    // Printed on the sheet, not shown in the window.
    "print.legend.incomplete":
        "Incomplete legend, entries with no room on this page: {count}. Choose a larger format or hide some layers.",
    "print.outage": "{layer}: live feed interrupted, the printed data may be out of date.",
    "print.outageSince": "Last data received: {time}.",
    "print.error.render": "Error rendering the map.",
    "print.error.pdfWriter":
        "The PDF could not be created: the module that writes it is not on this device. Try again with a network, or export as JPG.",
    "print.error.serverFailed": "The render server returned an error.",
    "print.spinner.rendering": "Rendering…",
    "print.aria.scaleLocked": "Scale locked at",
};

export default langPrintEn;
