/*!
 * @geoleaf-plugins/guided-tour — Timeline, in Spanish
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Spanish words of « Timeline », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Timeline » say in Spanish. */
const es: PartTexts = {
    "guided-tour.timeline.play.title": "Haga avanzar el tiempo",
    "guided-tour.timeline.play.text":
        "Esta línea de tiempo aparece cuando una capa contiene fechas. Este botón las recorre una tras otra, de la más antigua a la más reciente.",
    "guided-tour.timeline.move.title": "Vaya a una fecha",
    "guided-tour.timeline.move.text":
        "Deslice el cursor o pulse una fecha: el mapa muestra ese momento.",
};

export default es;
