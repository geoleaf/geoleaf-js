/*!
 * @geoleaf-plugins/guided-tour — Timeline, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Timeline »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.timeline.play.title": "Faites défiler le temps",
    "guided-tour.timeline.play.text":
        "Cette frise apparaît quand une couche contient des dates. Ce bouton les fait défiler l'une après l'autre, de la plus ancienne à la plus récente.",
    "guided-tour.timeline.move.title": "Allez à une date",
    "guided-tour.timeline.move.text":
        "Faites glisser le curseur, ou cliquez sur une date : la carte montre ce moment-là.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
