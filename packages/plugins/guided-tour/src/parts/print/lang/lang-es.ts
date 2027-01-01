/*!
 * @geoleaf-plugins/guided-tour — Print, in Spanish
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Spanish words of « Print », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Print » say in Spanish. */
const es: PartTexts = {
    "guided-tour.print.area.title": "Encuadre la página",
    "guided-tour.print.area.text":
        "Elija en el mapa la zona que quiere imprimir. La vista previa de arriba muestra la página.",
    "guided-tour.print.format.title": "Elija el papel",
    "guided-tour.print.format.text":
        "Esta lista define el tamaño de la página. Más arriba en el panel, escriba un título y elija qué acompaña al mapa: leyenda, escala, descripción.",
    "guided-tour.print.file.title": "Guarde la página",
    "guided-tour.print.file.text":
        "Elija PDF para imprimir o enviar la página, o JPG para insertarla como imagen en un documento.",
};

export default es;
