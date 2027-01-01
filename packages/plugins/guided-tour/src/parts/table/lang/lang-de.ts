/*!
 * @geoleaf-plugins/guided-tour — Table, in German
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The German words of « Table », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Table » say in German. */
const de: PartTexts = {
    "guided-tour.table.layer.title": "Wählen Sie eine Ebene",
    "guided-tour.table.layer.text":
        "Die Tabelle zeigt die Daten einer Ebene, eine Zeile pro Objekt. Wählen Sie hier eine der eingeblendeten Ebenen.",
    "guided-tour.table.search.title": "Durchsuchen Sie die Tabelle",
    "guided-tour.table.search.text":
        "Geben Sie ein Wort ein: Nur die Zeilen, in denen es vorkommt, bleiben stehen.",
    "guided-tour.table.sort.title": "Sortieren Sie nach einer Spalte",
    "guided-tour.table.sort.text":
        "Ein Klick auf einen Spaltentitel sortiert die Tabelle. Ein zweiter Klick kehrt die Reihenfolge um.",
    "guided-tour.table.select.title": "Finden Sie eine Zeile auf der Karte",
    "guided-tour.table.select.text":
        "Haken Sie eine oder mehrere Zeilen an. „Auf Auswahl zoomen“ bringt Sie auf der Karte dorthin, „Hervorheben“ macht die Objekte besser sichtbar.",
    "guided-tour.table.export.title": "Exportieren Sie die Daten",
    "guided-tour.table.export.text":
        "Speichern Sie die angezeigten Zeilen, nur die angehakten oder die ganze Ebene als Datei für eine Tabellenkalkulation oder ein anderes Kartenprogramm.",
};

export default de;
