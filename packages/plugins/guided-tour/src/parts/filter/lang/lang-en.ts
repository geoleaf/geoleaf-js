/*!
 * @geoleaf-plugins/guided-tour — Filters, in English
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The English words of « Filters », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Filters » say in English. */
const en: PartTexts = {
    "guided-tour.filter.search.title": "Filter by word",
    "guided-tour.filter.search.text":
        "Type a name or a word: only the items that contain it stay on the map.",
    "guided-tour.filter.criteria.title": "Choose your filters",
    "guided-tour.filter.criteria.text":
        "Each filter narrows down what the map shows; with several, only items that match them all remain. The top of the pane shows how many are left and lets you clear every filter.",
    "guided-tour.filter.proximity.title": "Keep only what is nearby",
    "guided-tour.filter.proximity.text":
        "Choose a point on the map and a distance: anything further away is hidden.",
};

export default en;
