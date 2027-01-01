/*!
 * @geoleaf-plugins/guided-tour — Cards, in English
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The English words of « Cards », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Cards » say in English. */
const en: PartTexts = {
    "guided-tour.feature-info.read.title": "Read a card",
    "guided-tour.feature-info.read.text":
        "Click or tap an item to open a card with its details. Click or tap elsewhere on the map to close it.",
    "guided-tour.feature-info.more.title": "See all the details",
    "guided-tour.feature-info.more.text": "This link opens the full card in a pane beside the map.",
    "guided-tour.feature-info.actions.title": "Do more from a card",
    "guided-tour.feature-info.actions.text":
        "Depending on the item, buttons let you get directions to it, open its website or follow its route.",
    "guided-tour.feature-info.gallery.title": "Browse the photos",
    "guided-tour.feature-info.gallery.text":
        "Move through the photos with the arrows or by swiping. Click or tap one to enlarge it.",
};

export default en;
