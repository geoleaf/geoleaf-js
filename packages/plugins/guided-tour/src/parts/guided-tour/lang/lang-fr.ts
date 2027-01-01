/*!
 * @geoleaf-plugins/guided-tour — This tour, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « This tour »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.guided-tour.again.title": "Retrouvez la visite",
    "guided-tour.guided-tour.again.text":
        "La visite reste disponible ici : revoyez un chapitre quand vous voulez. Elle ne change rien à votre travail.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
