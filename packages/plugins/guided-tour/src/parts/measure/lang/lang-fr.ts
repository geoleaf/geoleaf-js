/*!
 * @geoleaf-plugins/guided-tour — Measure, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Measure »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.measure.choose.title": "Choisissez ce que vous mesurez",
    "guided-tour.measure.choose.text":
        "Choisissez une distance, une surface, un cercle… Les unités se changent plus bas dans le volet.",
    "guided-tour.measure.draw.title": "Mesurez sur la carte",
    "guided-tour.measure.draw.text":
        "Cliquez sur la carte ou touchez-la pour poser chaque point, et deux fois sur le dernier pour finir. Un cercle ou un rectangle se trace en glissant. La mesure s'affiche au fur et à mesure.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
