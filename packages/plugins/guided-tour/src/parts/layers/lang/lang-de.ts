/*!
 * @geoleaf-plugins/guided-tour — Layers, in German
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The German words of « Layers », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Layers » say in German. */
const de: PartTexts = {
    "guided-tour.layers.switch.title": "Blenden Sie Ebenen ein oder aus",
    "guided-tour.layers.switch.text":
        "Jede Zeile ist eine Ebene: eine Reihe gleichartiger Objekte, die zusammen angezeigt werden. Der Schalter blendet sie sofort ein oder aus.",
    "guided-tour.layers.group.title": "Klappen Sie eine Gruppe auf",
    "guided-tour.layers.group.text":
        "Die Ebenen sind in Gruppen geordnet. Klicken oder tippen Sie auf einen Titel, um die Gruppe auf- oder zuzuklappen.",
    "guided-tour.layers.style.title": "Ändern Sie die Darstellung einer Ebene",
    "guided-tour.layers.style.text":
        "Manche Ebenen lassen sich unterschiedlich darstellen. In dieser Liste wählen Sie, wofür die Farben stehen.",
};

export default de;
