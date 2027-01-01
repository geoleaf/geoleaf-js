/*!
 * @geoleaf-plugins/guided-tour — Map entities, in Spanish
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Spanish words of « Map entities », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Map entities » say in Spanish. */
const es: PartTexts = {
    "guided-tour.map-access.search.title": "Encuentre un elemento por su nombre",
    "guided-tour.map-access.search.text":
        "Esta lista contiene los elementos visibles en pantalla y cambia cuando mueve el mapa. Escriba aquí para buscar entre ellos.",
    "guided-tour.map-access.open.title": "Abra un elemento desde la lista",
    "guided-tour.map-access.open.text":
        "Pulse una línea para abrir la ficha del elemento y verlo en el mapa. También puede hacerlo todo con el teclado.",
};

export default es;
