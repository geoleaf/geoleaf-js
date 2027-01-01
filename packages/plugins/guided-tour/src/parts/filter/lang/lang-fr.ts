/*!
 * @geoleaf-plugins/guided-tour — Filters, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Filters »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.filter.search.title": "Filtrez par un mot",
    "guided-tour.filter.search.text":
        "Tapez un nom ou un mot : seuls les objets qui le portent restent sur la carte.",
    "guided-tour.filter.criteria.title": "Choisissez des critères",
    "guided-tour.filter.criteria.text":
        "Chaque critère réduit ce que la carte montre ; avec plusieurs, seuls restent les objets qui répondent à tous. Le haut du volet indique combien d'objets restent et permet d'effacer tous les critères.",
    "guided-tour.filter.proximity.title": "Gardez ce qui est proche d'un lieu",
    "guided-tour.filter.proximity.text":
        "Choisissez un point sur la carte et une distance : les objets situés plus loin ne s'affichent plus.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
