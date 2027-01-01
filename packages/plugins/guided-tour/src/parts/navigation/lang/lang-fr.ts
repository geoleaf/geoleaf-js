/*!
 * @geoleaf-plugins/guided-tour — Guidance, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Guidance »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.navigation.start.title": "Laissez-vous guider",
    "guided-tour.navigation.start.text":
        "Une fois le trajet calculé, ce bouton vous guide depuis votre position. Vous voyez les prochains changements de direction et le temps restant, et une voix peut les annoncer.",
    "guided-tour.navigation.circuit.title": "Suivez un circuit",
    "guided-tour.navigation.circuit.text":
        "Sur la fiche d'un sentier, « Suivre le tracé » vous guide pas à pas. Vous voyez ce qui reste à parcourir et à monter, et une alerte vous prévient si vous en sortez.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
