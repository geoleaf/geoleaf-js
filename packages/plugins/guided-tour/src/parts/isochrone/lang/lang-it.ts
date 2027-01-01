/*!
 * @geoleaf-plugins/guided-tour — Isochrones, in Italian
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Italian words of « Isochrones », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Isochrones » say in Italian. */
const it: PartTexts = {
    "guided-tour.isochrone.choose.title": "Dove puoi arrivare in 15 minuti?",
    "guided-tour.isochrone.choose.text":
        "Scegli come ti sposti e una o più durate. La mappa disegnerà tutta la zona che puoi raggiungere in quel tempo.",
    "guided-tour.isochrone.place.title": "Scegli il punto di partenza",
    "guided-tour.isochrone.place.text":
        "Fai clic sulla mappa o toccala: le zone si disegnano intorno a quel punto, con un colore per ogni durata. Restano visibili finché non le rimuovi dal pannello.",
};

export default it;
