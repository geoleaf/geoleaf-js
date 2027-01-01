/*!
 * @geoleaf-plugins/guided-tour — Isochrones, in German
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The German words of « Isochrones », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Isochrones » say in German. */
const de: PartTexts = {
    "guided-tour.isochrone.choose.title": "Wie weit kommen Sie in 15 Minuten?",
    "guided-tour.isochrone.choose.text":
        "Wählen Sie eine Fortbewegungsart und eine oder mehrere Zeitspannen. Die Karte zeigt dann alles, was Sie in dieser Zeit erreichen können.",
    "guided-tour.isochrone.place.title": "Wählen Sie den Startpunkt",
    "guided-tour.isochrone.place.text":
        "Klicken oder tippen Sie auf die Karte: Rund um diesen Punkt erscheinen Zonen, jede Zeitspanne in einer eigenen Farbe. Sie bleiben sichtbar, bis Sie sie im Werkzeugbereich entfernen.",
};

export default de;
