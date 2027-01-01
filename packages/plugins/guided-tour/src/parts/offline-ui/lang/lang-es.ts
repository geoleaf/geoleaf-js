/*!
 * @geoleaf-plugins/guided-tour — Offline, in Spanish
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Spanish words of « Offline », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Offline » say in Spanish. */
const es: PartTexts = {
    "guided-tour.offline-ui.ready.title": "Compruebe que el mapa funciona sin conexión",
    "guided-tour.offline-ui.ready.text":
        "Este recuadro indica qué falta para usar el mapa sin conexión. Consúltelo antes de salir.",
    "guided-tour.offline-ui.download.title": "Descargue el mapa",
    "guided-tour.offline-ui.download.text":
        "Este botón descarga el mapa en su dispositivo. Para incluir también el mapa base, elija primero la zona que necesita, más arriba en el panel.",
    "guided-tour.offline-ui.sync.title": "Envíe lo que ha introducido",
    "guided-tour.offline-ui.sync.text":
        "Sin conexión, lo que añade queda a la espera en el dispositivo. Se envía cuando vuelve la red o cuando pulsa aquí.",
};

export default es;
