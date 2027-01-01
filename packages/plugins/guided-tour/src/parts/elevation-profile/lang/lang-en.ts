/*!
 * @geoleaf-plugins/guided-tour — Elevation profile, in English
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The English words of « Elevation profile », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Elevation profile » say in English. */
const en: PartTexts = {
    "guided-tour.elevation-profile.read.title": "See a trail's ups and downs",
    "guided-tour.elevation-profile.read.text":
        "The curve shows the climbs and descents from start to finish. Move the mouse or your finger along it, and a point follows on the map.",
    "guided-tour.elevation-profile.figures.title": "See how hard the trail is",
    "guided-tour.elevation-profile.figures.text":
        "These figures give the trail's length, its total climb and descent, and its highest and lowest points. To see this profile again, open a trail's card.",
};

export default en;
