/*!
 * @geoleaf-plugins/guided-tour — Counts by area, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Counts by area »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.spatial-join.read.title": "Comptez les points par territoire",
    "guided-tour.spatial-join.read.text":
        "La carte compte elle-même les points situés dans chaque territoire. Cliquez sur un territoire : sa fiche donne le résultat, mis à jour quand les points changent.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
