/*!
 * @geoleaf-plugins/guided-tour — Scale, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Scale »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.scale.read.title": "Lisez l'échelle",
    "guided-tour.scale.read.text":
        "La barre représente une distance réelle sur le terrain. Le nombre à côté dit combien de fois la carte est réduite. Les deux changent quand vous zoomez.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
