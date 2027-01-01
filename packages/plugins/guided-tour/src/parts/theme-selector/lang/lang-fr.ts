/*!
 * @geoleaf-plugins/guided-tour — Themes, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Themes »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.theme-selector.choose.title": "Choisissez un thème",
    "guided-tour.theme-selector.choose.text":
        "Un thème prépare la carte pour un sujet : il affiche les données utiles, choisit leurs couleurs et cadre la carte au bon endroit. Ouvrez cette liste pour en changer.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
