/*!
 * @geoleaf-plugins/guided-tour — Elevation profile, in Italian
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Italian words of « Elevation profile », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Elevation profile » say in Italian. */
const it: PartTexts = {
    "guided-tour.elevation-profile.read.title": "Leggi il profilo di un sentiero",
    "guided-tour.elevation-profile.read.text":
        "La curva mostra salite e discese, dalla partenza all'arrivo. Scorrila con il mouse o con il dito: un punto indica il luogo corrispondente sulla mappa.",
    "guided-tour.elevation-profile.figures.title": "Valuta la fatica",
    "guided-tour.elevation-profile.figures.text":
        "Qui trovi la lunghezza del sentiero, il totale di salite e discese, e le quote massima e minima. Per ritrovare questo profilo, apri la scheda di un sentiero.",
};

export default it;
