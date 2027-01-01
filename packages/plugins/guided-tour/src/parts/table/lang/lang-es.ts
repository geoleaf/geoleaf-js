/*!
 * @geoleaf-plugins/guided-tour — Table, in Spanish
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Spanish words of « Table », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Table » say in Spanish. */
const es: PartTexts = {
    "guided-tour.table.layer.title": "Elija una capa",
    "guided-tour.table.layer.text":
        "La tabla muestra los datos de una capa, con una fila por elemento. Elíjala aquí entre las que están activas.",
    "guided-tour.table.search.title": "Busque en la tabla",
    "guided-tour.table.search.text": "Escriba una palabra: solo quedan las filas que la contienen.",
    "guided-tour.table.sort.title": "Ordene una columna",
    "guided-tour.table.sort.text":
        "Pulse un título para ordenar la tabla. Púlselo otra vez para invertir el orden.",
    "guided-tour.table.select.title": "Localice una fila en el mapa",
    "guided-tour.table.select.text":
        "Marque una o varias filas y pulse «Zoom a la selección»: el mapa le lleva hasta ellas. «Resaltar» las hace destacar.",
    "guided-tour.table.export.title": "Exporte los datos",
    "guided-tour.table.export.text":
        "Guarde las filas mostradas, solo las que marque, o toda la capa, en un archivo para una hoja de cálculo u otro programa de mapas.",
};

export default es;
