/*!
 * @geoleaf-plugins/guided-tour — Place search, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Place search »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.geocoding.search.title": "Cherchez une adresse ou un lieu",
    "guided-tour.geocoding.search.text":
        "Tapez quelques lettres, puis choisissez une proposition : la carte s'y rend. La croix efface la recherche.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
