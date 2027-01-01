/*!
 * @geoleaf-plugins/guided-tour — Labels, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Labels »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.labels.toggle.title": "Affichez les noms sur la carte",
    "guided-tour.labels.toggle.text":
        "Une couche réunit des objets du même genre. Ce bouton écrit leur nom sur la carte ; un second appui le retire.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
