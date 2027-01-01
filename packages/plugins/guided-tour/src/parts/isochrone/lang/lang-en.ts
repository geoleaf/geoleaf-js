/*!
 * @geoleaf-plugins/guided-tour — Isochrones, in English
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The English words of « Isochrones », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Isochrones » say in English. */
const en: PartTexts = {
    "guided-tour.isochrone.choose.title": "How far can you get in 15 minutes?",
    "guided-tour.isochrone.choose.text":
        "Choose how you are travelling and one or more durations. The map will then draw everywhere you can reach in that time.",
    "guided-tour.isochrone.place.title": "Choose the starting point",
    "guided-tour.isochrone.place.text":
        "Click or tap the map: zones are drawn around that point, one colour for each duration. They stay on the map until you remove them from the pane.",
};

export default en;
