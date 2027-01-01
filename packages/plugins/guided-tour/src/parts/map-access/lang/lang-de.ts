/*!
 * @geoleaf-plugins/guided-tour — Map entities, in German
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The German words of « Map entities », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Map entities » say in German. */
const de: PartTexts = {
    "guided-tour.map-access.search.title": "Finden Sie ein Objekt über seinen Namen",
    "guided-tour.map-access.search.text":
        "Diese Liste enthält die Objekte, die gerade zu sehen sind, und ändert sich, wenn Sie die Karte verschieben. Geben Sie hier einen Namen ein, um darin zu suchen.",
    "guided-tour.map-access.open.title": "Öffnen Sie ein Objekt aus der Liste",
    "guided-tour.map-access.open.text":
        "Ein Klick auf eine Zeile öffnet die Details und zeigt das Objekt auf der Karte. Alles geht auch mit der Tastatur.",
};

export default de;
