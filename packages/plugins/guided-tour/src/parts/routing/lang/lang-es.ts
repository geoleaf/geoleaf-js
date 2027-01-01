/*!
 * @geoleaf-plugins/guided-tour — Itinerary, in Spanish
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Spanish words of « Itinerary », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Itinerary » say in Spanish. */
const es: PartTexts = {
    "guided-tour.routing.mode.title": "Indique cómo se desplaza",
    "guided-tour.routing.mode.text":
        "En coche, en bicicleta o a pie: de ello dependen la ruta y su duración.",
    "guided-tour.routing.address.title": "Indique la salida y la llegada",
    "guided-tour.routing.address.text":
        "Escriba una dirección y elija una sugerencia; después, haga lo mismo con el lugar siguiente. Hacen falta al menos una salida y una llegada.",
    "guided-tour.routing.pick.title": "O coloque las paradas en el mapa",
    "guided-tour.routing.pick.text":
        "Pulse este botón y después haga clic en el mapa o tóquelo: cada vez se añade una parada. Pulse de nuevo el botón para terminar.",
    "guided-tour.routing.steps.title": "Consulte y modifique la ruta",
    "guided-tour.routing.steps.text":
        "Esta ruta es un ejemplo y se borra al continuar la visita. Cada parada indica su distancia y su duración. Puede moverla o quitarla y volver a calcular la ruta.",
    "guided-tour.routing.export.title": "Llévese la ruta",
    "guided-tour.routing.export.text":
        "Este botón guarda la ruta en un archivo GPX, que puede abrirse en un reloj, un GPS o una aplicación de senderismo.",
};

export default es;
