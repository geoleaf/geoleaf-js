/*!
 * @geoleaf-plugins/guided-tour — Timeline, in English
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The English words of « Timeline », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Timeline » say in English. */
const en: PartTexts = {
    "guided-tour.timeline.play.title": "Play through time",
    "guided-tour.timeline.play.text":
        "This timeline appears when a layer contains dates. This button plays through them one by one, from the oldest to the most recent.",
    "guided-tour.timeline.move.title": "Go to a date",
    "guided-tour.timeline.move.text":
        "Drag the slider, or click or tap a date: the map shows that moment.",
};

export default en;
