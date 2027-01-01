/*!
 * @geoleaf-plugins/guided-tour — Legend, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Legend »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.legend.read.title": "Lisez la légende",
    "guided-tour.legend.read.text":
        "La légende explique les couleurs et les signes des couches allumées. Cliquez sur le nom d'une couche pour voir les siens.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
