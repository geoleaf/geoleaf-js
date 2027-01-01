/*!
 * @geoleaf-plugins/guided-tour — Timeline, in German
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The German words of « Timeline », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Timeline » say in German. */
const de: PartTexts = {
    "guided-tour.timeline.play.title": "Lassen Sie die Zeit ablaufen",
    "guided-tour.timeline.play.text":
        "Diese Zeitleiste erscheint, wenn eine Ebene Datumsangaben enthält. Die Schaltfläche spielt sie nacheinander ab, von der ältesten bis zur neuesten.",
    "guided-tour.timeline.move.title": "Springen Sie zu einem Datum",
    "guided-tour.timeline.move.text":
        "Ziehen Sie den Regler oder klicken oder tippen Sie auf ein Datum: Die Karte zeigt diesen Zeitpunkt.",
};

export default de;
