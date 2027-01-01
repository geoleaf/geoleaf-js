/*!
 * @geoleaf-plugins/guided-tour — Clusters, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Clusters »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.cluster.open.title": "Ouvrez un groupe de points",
    "guided-tour.cluster.open.text":
        "Un rond avec un nombre réunit des points trop proches pour être dessinés un par un. Cliquez dessus ou touchez-le : la carte se rapproche et le groupe s'ouvre.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
