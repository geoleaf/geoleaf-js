/*!
 * @geoleaf-plugins/print — DE dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

const langPrintDe = {
    "print.toolbar.button": "Drucken / Exportieren",
    "print.emprise.hint": "Klicken und ziehen, um den Druckbereich festzulegen",
    "print.emprise.hint.touch": "Ziehen Sie mit dem Finger, um den Druckbereich festzulegen",
    "print.emprise.hint.adjust": "Ziehpunkte anpassen, dann OK klicken",
    "print.emprise.cancel": "Bereichsauswahl abbrechen",
    "print.emprise.ok": "OK",
    "print.emprise.keyboard": "Bereich mit der Tastatur wählen",
    "print.emprise.prompt": "Zu druckender Bereich",
    "print.modal.title": "Drucken / Export",
    "print.modal.field.title": "Titel",
    "print.modal.field.description": "Beschreibung",
    "print.modal.check.legend": "Legende",
    "print.modal.check.scale": "Maßstabsleiste",
    "print.modal.check.northArrow": "Nordpfeil",
    "print.modal.check.annotations": "Anmerkungen",
    "print.modal.format": "Papierformat",
    "print.modal.scaleLocked": "Maßstab gesperrt",
    "print.modal.redefineExtent": "Ausdehnung neu definieren",
    "print.modal.close": "Schließen",
    "print.modal.options": "Seitenelemente",
    "print.modal.previewAlt": "Vorschau der Seite {format}, Maßstab 1:{scale}",
    "print.btn.pdf": "PDF",
    "print.btn.jpg": "JPG",
    "print.btn.export": "Exportieren",
    "print.btn.cancel": "Abbrechen",
    "print.btn.ok": "OK",
    "print.error.tainted":
        "Export nicht möglich: Eine Kachelquelle unterstützt kein CORS. Konfigurieren Sie einen Server-Endpunkt oder verwenden Sie CORS-kompatible Quellen.",
    // Printed on the sheet, not shown in the window.
    "print.legend.incomplete":
        "Unvollständige Legende, Einträge ohne Platz auf dieser Seite: {count}. Wählen Sie ein größeres Format oder blenden Sie Ebenen aus.",
    "print.error.render": "Fehler beim Rendern der Karte.",
    "print.error.pdfWriter":
        "Das PDF konnte nicht erstellt werden: Das Modul, das es schreibt, ist nicht auf diesem Gerät. Versuchen Sie es mit Netzverbindung erneut oder exportieren Sie als JPG.",
    "print.error.noMap": "Keine Karte verfügbar.",
    "print.error.serverEndpoint": "Die URL des Render-Servers ist ungültig.",
    "print.error.serverFailed": "Der Render-Server hat einen Fehler zurückgegeben.",
    "print.spinner.rendering": "Wird gerendert…",
    "print.aria.scaleLocked": "Maßstab gesperrt bei",
    "print.aria.toolbar.print": "Karte drucken / exportieren",
} satisfies Record<string, string>;

export default langPrintDe;
