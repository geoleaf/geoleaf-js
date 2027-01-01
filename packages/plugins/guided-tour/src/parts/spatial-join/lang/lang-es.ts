/*!
 * @geoleaf-plugins/guided-tour — Counts by area, in Spanish
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Spanish words of « Counts by area », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Counts by area » say in Spanish. */
const es: PartTexts = {
    "guided-tour.spatial-join.read.title": "Cuente los puntos por territorio",
    "guided-tour.spatial-join.read.text":
        "El propio mapa cuenta los puntos que hay en cada territorio. Pulse un territorio: su ficha muestra el resultado, que se actualiza cuando los puntos cambian.",
};

export default es;
