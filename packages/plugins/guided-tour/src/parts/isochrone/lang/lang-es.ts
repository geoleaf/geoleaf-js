/*!
 * @geoleaf-plugins/guided-tour — Isochrones, in Spanish
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Spanish words of « Isochrones », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Isochrones » say in Spanish. */
const es: PartTexts = {
    "guided-tour.isochrone.choose.title": "¿Hasta dónde se llega en 15 minutos?",
    "guided-tour.isochrone.choose.text":
        "Elija un modo de desplazamiento y una o varias duraciones. El mapa dibujará todo lo que puede alcanzar en ese tiempo.",
    "guided-tour.isochrone.place.title": "Elija el punto de partida",
    "guided-tour.isochrone.place.text":
        "Haga clic en el mapa o tóquelo: las zonas se dibujan alrededor de ese punto, con un color por duración. Permanecen visibles hasta que las elimine desde el panel.",
};

export default es;
