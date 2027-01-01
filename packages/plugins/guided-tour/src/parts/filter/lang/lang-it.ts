/*!
 * @geoleaf-plugins/guided-tour — Filters, in Italian
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Italian words of « Filters », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Filters » say in Italian. */
const it: PartTexts = {
    "guided-tour.filter.search.title": "Filtra con una parola",
    "guided-tour.filter.search.text":
        "Digita un nome o una parola: sulla mappa restano solo gli elementi che la contengono.",
    "guided-tour.filter.criteria.title": "Scegli i criteri",
    "guided-tour.filter.criteria.text":
        "Ogni criterio restringe ciò che vedi sulla mappa; se ne usi più di uno, restano gli elementi che li soddisfano tutti. In alto nel pannello vedi quanti ne restano e puoi cancellare tutti i criteri.",
    "guided-tour.filter.proximity.title": "Mostra solo ciò che è vicino",
    "guided-tour.filter.proximity.text":
        "Scegli un punto sulla mappa e una distanza: gli elementi più lontani non vengono più mostrati.",
};

export default it;
