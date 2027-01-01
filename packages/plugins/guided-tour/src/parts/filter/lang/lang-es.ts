/*!
 * @geoleaf-plugins/guided-tour — Filters, in Spanish
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Spanish words of « Filters », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Filters » say in Spanish. */
const es: PartTexts = {
    "guided-tour.filter.search.title": "Filtre por una palabra",
    "guided-tour.filter.search.text":
        "Escriba un nombre o una palabra: en el mapa solo quedan los elementos que la contienen.",
    "guided-tour.filter.criteria.title": "Elija criterios",
    "guided-tour.filter.criteria.text":
        "Cada criterio reduce lo que muestra el mapa; si elige varios, solo quedan los elementos que los cumplen todos. Arriba en el panel puede ver cuántos quedan y borrar todos los criterios.",
    "guided-tour.filter.proximity.title": "Quédese con lo que está cerca",
    "guided-tour.filter.proximity.text":
        "Elija un punto en el mapa y una distancia: los elementos que estén más lejos dejan de mostrarse.",
};

export default es;
