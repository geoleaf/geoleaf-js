/*!
 * @geoleaf-plugins/guided-tour — Drawing, in English
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The English words of « Drawing », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Drawing » say in English. */
const en: PartTexts = {
    "guided-tour.editor.choose.title": "Add an item to the map",
    "guided-tour.editor.choose.text":
        "Choose a shape: point, line or area. The shapes on offer depend on which layers are on.",
    "guided-tour.editor.draw.title": "Draw the item",
    "guided-tour.editor.draw.text":
        "Click or tap the map to place a point. For a line or an area, place each corner, then double-click or double-tap to finish. Fill in the form; nothing is kept until you save.",
    "guided-tour.editor.export.title": "Save your drawings to a file",
    "guided-tour.editor.export.text":
        "This button gives you a file with everything you have added or changed since you opened the map.",
};

export default en;
