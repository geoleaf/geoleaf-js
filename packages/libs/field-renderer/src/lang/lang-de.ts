/*!
 * @geoleaf/field-renderer — built-in labels (de)
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The library's `form.*` labels, in de.
 *
 * ⚠️ **Derived from `editor`'s catalogues, not rewritten** — these
 * translations were already in production and at parity across the six
 * locales. Rewriting them would have introduced silent variants where the
 * work aims for the opposite.
 */
import type { LangDict } from "./lang-fr.js";

const lang_de: LangDict = {
    "form.aria.badgeColor": "Badge-Farbe",
    "form.aria.colorPicker": "Farbe wählen",
    "form.aria.coordsCapture": "Position von der Karte erfassen",
    "form.aria.coordsCaptureUnavailable": "Position von der Karte erfassen (nicht verfügbar)",
    "form.aria.coordsCopy": "Koordinaten kopieren",
    "form.aria.imageRemove": "Bild entfernen",
    "form.aria.latitude": "Breitengrad",
    "form.aria.listMoveDown": "Element nach unten verschieben",
    "form.aria.listMoveUp": "Element nach oben verschieben",
    "form.list.add": "+ Hinzufügen",
    "form.aria.listRemove": "Element entfernen",
    "form.aria.longitude": "Längengrad",
    "form.aria.reviewRemove": "Bewertung entfernen",
    "form.aria.tableRowRemove": "Zeile entfernen",
    "form.aria.galleryMoveDown": "Foto {0} nach hinten",
    "form.aria.galleryMoveUp": "Foto {0} nach vorne",
    "form.aria.galleryRemove": "Foto {0} entfernen",
    "form.aria.hoursClose": "{0}, Schließung",
    "form.aria.hoursOpen": "{0}, Öffnung",
    "form.aria.stars": "{0} von {1}",
    "form.aria.tagRemove": "{0} entfernen",
    "form.label.galleryAdd": "Fotos hinzufügen",
    "form.label.noChoice": "— Keine Auswahl —",
    "form.label.required": "Pflichtfeld",
    "form.error.color": "Ungültige Farbe (#rrggbb, rgb(), hsl() oder Farbname erwartet).",
    "form.error.date": "Ungültiges Datum (Format JJJJ-MM-TT erwartet).",
    "form.error.email": "Ungültige E-Mail-Adresse.",
    "form.error.fetchFailed": "Optionen konnten nicht geladen werden.",
    "form.error.imageCanvas": "Komprimierung auf diesem Gerät nicht verfügbar",
    "form.error.imageCompress": "Bildkomprimierung fehlgeschlagen",
    "form.error.imageDecode": "Unlesbares oder beschädigtes Bild",
    "form.error.imageRead": "Datei konnte nicht gelesen werden",
    "form.error.imageSize": "Bilddatei ist zu groß.",
    "form.error.imageType": "Nicht unterstützter Bilddateityp.",
    "form.error.max": "Wert zu hoch.",
    "form.error.maxLength": "Text zu lang.",
    "form.error.min": "Wert zu niedrig.",
    "form.error.minItems": "Zu wenige Elemente.",
    "form.error.minLength": "Text zu kurz.",
    "form.error.pattern": "Ungültiges Format.",
    "form.error.phoneE164": "Ungültige Telefonnummer.",
    "form.error.required": "Dieses Feld ist erforderlich.",
    "form.error.tel": "Ungültige Telefonnummer.",
    "form.error.timeFormat": "Ungültiges Zeitformat (HH:MM erwartet).",
    "form.error.uploadFailed": "Bild-Upload fehlgeschlagen.",
    "form.error.url": "Ungültige URL. Zulässige Protokolle: http, https, mailto, tel.",
    "form.label.add": "Hinzufügen",
    "form.label.cancel": "Abbrechen",
    "form.label.capture": "Erfassen",
    "form.label.imageDropzone": "Klicken oder ziehen Sie ein Bild hierher",
    "form.label.linkLabel": "Bezeichnung (optional)",
    "form.label.reviewAdd": "Bewertung hinzufügen",
    "form.label.reviewRating": "Bewertung",
    "form.label.tableAddRow": "Zeile hinzufügen",
    "form.placeholder.lat": "Breite",
    "form.placeholder.lng": "Länge",
    "form.placeholder.reviewAuthor": "Autor",
    "form.placeholder.reviewComment": "Kommentar",
    "form.title.captureUnavailable": "Kartenerfassung ist in diesem Kontext nicht verfügbar",
    "form.hours.day.mon": "Mo",
    "form.hours.day.tue": "Di",
    "form.hours.day.wed": "Mi",
    "form.hours.day.thu": "Do",
    "form.hours.day.fri": "Fr",
    "form.hours.day.sat": "Sa",
    "form.hours.day.sun": "So",
    "form.hours.closed": "Geschlossen",
    "form.hours.copyAll": "Auf alle Tage kopieren",
};

export default lang_de;
