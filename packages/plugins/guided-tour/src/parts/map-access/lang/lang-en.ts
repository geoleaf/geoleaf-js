/*!
 * @geoleaf-plugins/guided-tour — Map entities, in English
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The English words of « Map entities », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Map entities » say in English. */
const en: PartTexts = {
    "guided-tour.map-access.search.title": "Find an item by name",
    "guided-tour.map-access.search.text":
        "This list holds the items visible on screen, and changes as you move the map. Type here to search through them.",
    "guided-tour.map-access.open.title": "Open an item from the list",
    "guided-tour.map-access.open.text":
        "Click or tap a row to open the item's card and see it on the map. You can do all of this with the keyboard too.",
};

export default en;
