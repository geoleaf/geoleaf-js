/*!
 * @geoleaf-plugins/guided-tour — Elevation profile, in German
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The German words of « Elevation profile », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Elevation profile » say in German. */
const de: PartTexts = {
    "guided-tour.elevation-profile.read.title": "Lesen Sie das Höhenprofil eines Weges",
    "guided-tour.elevation-profile.read.text":
        "Die Kurve zeigt, wo es vom Start bis zum Ziel bergauf und bergab geht. Fahren Sie mit der Maus oder dem Finger darüber: Ein Punkt auf der Karte wandert mit.",
    "guided-tour.elevation-profile.figures.title": "Schätzen Sie die Anstrengung ein",
    "guided-tour.elevation-profile.figures.text":
        "Hier stehen die Länge des Wegs, der gesamte Auf- und Abstieg sowie der höchste und der tiefste Punkt. Sie finden dieses Profil in den Details eines Wanderwegs wieder.",
};

export default de;
