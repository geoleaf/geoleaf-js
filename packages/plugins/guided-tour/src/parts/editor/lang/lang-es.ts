/*!
 * @geoleaf-plugins/guided-tour — Drawing, in Spanish
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Spanish words of « Drawing », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Drawing » say in Spanish. */
const es: PartTexts = {
    "guided-tour.editor.choose.title": "Añada un elemento al mapa",
    "guided-tour.editor.choose.text":
        "Elija una forma: punto, línea o superficie. Las formas disponibles dependen de las capas activas.",
    "guided-tour.editor.draw.title": "Dibuje el elemento",
    "guided-tour.editor.draw.text":
        "Haga clic en el mapa o tóquelo para colocar un punto. Trace líneas y superficies vértice a vértice y termine con una doble pulsación. Complete el formulario: nada se conserva hasta que lo guarde.",
    "guided-tour.editor.export.title": "Guarde sus dibujos en un archivo",
    "guided-tour.editor.export.text":
        "Este botón guarda en un archivo todo lo que ha añadido o modificado desde que abrió el mapa.",
};

export default es;
