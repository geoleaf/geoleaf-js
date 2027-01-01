/*!
 * @geoleaf-plugins/guided-tour — Print, in English
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The English words of « Print », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Print » say in English. */
const en: PartTexts = {
    "guided-tour.print.area.title": "Choose the area to print",
    "guided-tour.print.area.text":
        "Select the area you want on the map. The preview above shows the page.",
    "guided-tour.print.format.title": "Choose the paper",
    "guided-tour.print.format.text":
        "This list sets the page size. Further up the pane, add a title and choose what goes with the map: legend, scale, description.",
    "guided-tour.print.file.title": "Save the page",
    "guided-tour.print.file.text":
        "Choose PDF to print the page or send it, or JPG to place it in a document as a picture.",
};

export default en;
