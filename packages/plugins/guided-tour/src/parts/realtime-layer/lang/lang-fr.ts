/*!
 * @geoleaf-plugins/guided-tour — Live layers, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Live layers »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.realtime-layer.watch.title": "Suivez une couche en direct",
    "guided-tour.realtime-layer.watch.text":
        "Cette couche se met à jour toute seule : les nouvelles données arrivent sans recharger la page. Cliquez sur un point ou touchez-le pour lire la dernière valeur reçue.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
