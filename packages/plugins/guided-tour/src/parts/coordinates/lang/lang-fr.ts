/*!
 * @geoleaf-plugins/guided-tour — Coordinates, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Coordinates »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.coordinates.read.title": "Lisez la position d'un lieu",
    "guided-tour.coordinates.read.text":
        "Déplacez la souris sur la carte : la latitude et la longitude de l'endroit s'affichent ici. Ces deux nombres désignent un lieu précis, même sans adresse.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
