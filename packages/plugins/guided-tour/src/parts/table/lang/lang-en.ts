/*!
 * @geoleaf-plugins/guided-tour — Table, in English
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The English words of « Table », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Table » say in English. */
const en: PartTexts = {
    "guided-tour.table.layer.title": "Choose a layer",
    "guided-tour.table.layer.text":
        "The table shows the data of one layer, with one row per item. Choose it here from the layers that are on.",
    "guided-tour.table.search.title": "Search the table",
    "guided-tour.table.search.text": "Type a word: only the rows that contain it remain.",
    "guided-tour.table.sort.title": "Sort a column",
    "guided-tour.table.sort.text":
        "Click or tap a heading to sort the table. Do it again to reverse the order.",
    "guided-tour.table.select.title": "Find a row on the map",
    "guided-tour.table.select.text":
        "Tick one or more rows, then press “Zoom to selection”: the map takes you there. “Highlight” makes them stand out.",
    "guided-tour.table.export.title": "Export the data",
    "guided-tour.table.export.text":
        "Save the rows shown, only those you tick, or the whole layer, to a file for a spreadsheet or other mapping software.",
};

export default en;
