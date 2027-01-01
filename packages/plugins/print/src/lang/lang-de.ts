/*!
 * @geoleaf-plugins/print — DE dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { PrintLangDict } from "./lang-fr.js";

const langPrintDe: PrintLangDict = {
    "print.toolbar.button": "Drucken",
    "print.emprise.hint": "Zeichnen Sie den Druckbereich",
    "print.emprise.hint.touch": "Zeichnen Sie den Bereich mit dem Finger",
    "print.emprise.keyboard": "Bereich eingeben",
    "print.emprise.prompt": "Zu druckender Bereich",
    "print.modal.field.title": "Titel",
    "print.modal.field.description": "Beschreibung",
    "print.modal.check.scale": "Maßstabsleiste",
    "print.modal.check.northArrow": "Nordpfeil",
    "print.modal.check.annotations": "Anmerkungen",
    "print.modal.format": "Papierformat",
    "print.modal.scaleLocked": "Maßstab gesperrt",
    "print.modal.redefineExtent": "Bereich auf der Karte wählen",
    "print.modal.options": "Seitenelemente",
    "print.modal.previewAlt": "Vorschau der Seite {format}, Maßstab 1:{scale}",
    "print.btn.pdf": "PDF",
    "print.btn.jpg": "JPG",
    "print.error.tainted":
        "Export nicht möglich: Eine Kachelquelle unterstützt kein CORS. Konfigurieren Sie einen Server-Endpunkt oder verwenden Sie CORS-kompatible Quellen.",
    // Printed on the sheet, not shown in the window.
    "print.legend.incomplete":
        "Unvollständige Legende, Einträge ohne Platz auf dieser Seite: {count}. Wählen Sie ein größeres Format oder blenden Sie Ebenen aus.",
    "print.outage":
        "{layer}: Live-Datenstrom unterbrochen, die gedruckten Daten können veraltet sein.",
    "print.outageSince": "Letzte Daten empfangen: {time}.",
    "print.error.render": "Fehler beim Rendern der Karte.",
    "print.error.pdfWriter":
        "Das PDF konnte nicht erstellt werden: Das Modul, das es schreibt, ist nicht auf diesem Gerät. Versuchen Sie es mit Netzverbindung erneut oder exportieren Sie als JPG.",
    "print.error.serverFailed": "Der Render-Server hat einen Fehler zurückgegeben.",
    "print.spinner.rendering": "Wird gerendert…",
    "print.aria.scaleLocked": "Maßstab gesperrt bei",
};

export default langPrintDe;
