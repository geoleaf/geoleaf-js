/*!
 * @geoleaf-plugins/guided-tour — Drawing, in German
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The German words of « Drawing », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Drawing » say in German. */
const de: PartTexts = {
    "guided-tour.editor.choose.title": "Fügen Sie der Karte ein Objekt hinzu",
    "guided-tour.editor.choose.text":
        "Wählen Sie eine Form: Punkt, Linie oder Fläche. Welche Formen es gibt, hängt von den eingeblendeten Ebenen ab.",
    "guided-tour.editor.draw.title": "Zeichnen Sie das Objekt",
    "guided-tour.editor.draw.text":
        "Klicken oder tippen Sie, um einen Punkt zu setzen. Linien und Flächen setzen Sie Ecke für Ecke, die letzte doppelt. Füllen Sie das Formular aus: Erst mit dem Speichern bleibt das Objekt erhalten.",
    "guided-tour.editor.export.title": "Speichern Sie Ihre Zeichnungen als Datei",
    "guided-tour.editor.export.text":
        "Diese Schaltfläche speichert in einer Datei alles, was Sie seit dem Öffnen der Karte hinzugefügt oder geändert haben.",
};

export default de;
