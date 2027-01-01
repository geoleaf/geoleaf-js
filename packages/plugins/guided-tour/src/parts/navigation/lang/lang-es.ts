/*!
 * @geoleaf-plugins/guided-tour — Guidance, in Spanish
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Spanish words of « Guidance », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Guidance » say in Spanish. */
const es: PartTexts = {
    "guided-tour.navigation.start.title": "Déjese guiar",
    "guided-tour.navigation.start.text":
        "Una vez calculada la ruta, este botón le guía desde su posición. Verá los próximos cambios de dirección y el tiempo restante, y una voz puede anunciárselos.",
    "guided-tour.navigation.circuit.title": "Siga un circuito",
    "guided-tour.navigation.circuit.text":
        "En la ficha de un sendero, «Seguir el trazado» le guía paso a paso. Verá lo que le queda por recorrer y por subir, y un aviso le alertará si se sale de él.",
};

export default es;
