/*!
 * @geoleaf-plugins/guided-tour — Elevation profile, in Spanish
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Spanish words of « Elevation profile », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Elevation profile » say in Spanish. */
const es: PartTexts = {
    "guided-tour.elevation-profile.read.title": "Vea el relieve de un sendero",
    "guided-tour.elevation-profile.read.text":
        "La curva muestra las subidas y las bajadas, desde la salida hasta la llegada. Pase el ratón o el dedo por ella: un punto marca el lugar correspondiente en el mapa.",
    "guided-tour.elevation-profile.figures.title": "Calcule el esfuerzo",
    "guided-tour.elevation-profile.figures.text":
        "Estas cifras indican la longitud del sendero, el total de subidas y bajadas, y las altitudes máxima y mínima. Para volver a ver este perfil, abra la ficha de un sendero.",
};

export default es;
