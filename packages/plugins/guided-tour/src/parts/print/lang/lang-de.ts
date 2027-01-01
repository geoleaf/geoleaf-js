/*!
 * @geoleaf-plugins/guided-tour — Print, in German
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The German words of « Print », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Print » say in German. */
const de: PartTexts = {
    "guided-tour.print.area.title": "Legen Sie den Ausschnitt fest",
    "guided-tour.print.area.text":
        "Wählen Sie auf der Karte den Ausschnitt, den Sie drucken möchten. Die Vorschau darüber zeigt die Seite.",
    "guided-tour.print.format.title": "Wählen Sie das Papierformat",
    "guided-tour.print.format.text":
        "In dieser Liste stellen Sie die Seitengröße ein. Weiter oben geben Sie einen Titel ein und wählen, was zusätzlich zur Karte erscheint: Legende, Maßstabsleiste, Beschreibung.",
    "guided-tour.print.file.title": "Speichern Sie die Seite",
    "guided-tour.print.file.text":
        "Wählen Sie PDF, um die Seite zu drucken oder zu verschicken, oder JPG, um sie als Bild in ein Dokument einzufügen.",
};

export default de;
