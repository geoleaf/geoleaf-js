/*!
 * @geoleaf-plugins/guided-tour — Counts by area, in English
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The English words of « Counts by area », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Counts by area » say in English. */
const en: PartTexts = {
    "guided-tour.spatial-join.read.title": "Count the points in each area",
    "guided-tour.spatial-join.read.text":
        "The map itself counts the points inside each area. Click or tap an area: its card shows the total, which is updated when the points change.",
};

export default en;
