/*!
 * @geoleaf-plugins/guided-tour — Installation, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Installation »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.pwa.install.title": "Installez la carte",
    "guided-tour.pwa.install.text":
        "La carte s'ajoute à votre appareil comme une application, avec son icône. Elle s'ouvre alors sans passer par le navigateur.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
