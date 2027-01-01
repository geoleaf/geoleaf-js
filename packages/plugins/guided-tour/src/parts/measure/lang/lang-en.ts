/*!
 * @geoleaf-plugins/guided-tour — Measure, in English
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The English words of « Measure », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Measure » say in English. */
const en: PartTexts = {
    "guided-tour.measure.choose.title": "Choose what to measure",
    "guided-tour.measure.choose.text":
        "Choose a distance, an area, a circle… You can change the units further down the pane.",
    "guided-tour.measure.draw.title": "Measure on the map",
    "guided-tour.measure.draw.text":
        "Click or tap the map to place each point, and twice on the last one to finish. For a circle or a rectangle, drag instead. The measurement appears as you draw.",
};

export default en;
