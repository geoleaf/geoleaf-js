/*!
 * @geoleaf-plugins/guided-tour — Itinerary, in Italian
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Italian words of « Itinerary », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Itinerary » say in Italian. */
const it: PartTexts = {
    "guided-tour.routing.mode.title": "Indica come ti sposti",
    "guided-tour.routing.mode.text":
        "In auto, in bicicletta o a piedi: il percorso e la sua durata dipendono da questa scelta.",
    "guided-tour.routing.address.title": "Inserisci partenza e arrivo",
    "guided-tour.routing.address.text":
        "Digita un indirizzo e scegli un suggerimento, poi fai lo stesso per il luogo successivo. Servono almeno una partenza e un arrivo.",
    "guided-tour.routing.pick.title": "Oppure segna le tappe sulla mappa",
    "guided-tour.routing.pick.text":
        "Premi questo pulsante, poi fai clic sulla mappa o toccala: ogni volta si aggiunge una tappa. Per finire, premi di nuovo il pulsante.",
    "guided-tour.routing.steps.title": "Leggi e modifica il percorso",
    "guided-tour.routing.steps.text":
        "Questo percorso è un esempio e sparisce quando prosegui la visita. Ogni tappa indica la distanza e la durata. Puoi spostarla o rimuoverla, poi ricalcolare.",
    "guided-tour.routing.export.title": "Porta il percorso con te",
    "guided-tour.routing.export.text":
        "Questo pulsante salva il percorso in un file GPX, che puoi aprire con un orologio, un GPS o un'app per escursioni.",
};

export default it;
