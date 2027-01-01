/*!
 * @geoleaf-plugins/guided-tour — Joined figures, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Joined figures »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.join.read.title": "Comparez des territoires",
    "guided-tour.join.read.text":
        "Sur cette couche, la couleur d'un territoire ou la taille de son symbole dépend d'un chiffre. La légende donne les valeurs. Cliquez sur un territoire ou touchez-le pour lire son chiffre exact.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
