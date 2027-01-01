/*!
 * @geoleaf-plugins/guided-tour — Elevation profile, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Elevation profile »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.elevation-profile.read.title": "Lisez le relief d'un sentier",
    "guided-tour.elevation-profile.read.text":
        "La courbe montre les montées et les descentes, du départ à l'arrivée. Passez la souris dessus, ou le doigt : un point suit sur la carte.",
    "guided-tour.elevation-profile.figures.title": "Mesurez l'effort",
    "guided-tour.elevation-profile.figures.text":
        "Ces chiffres donnent la longueur du sentier, le total des montées et des descentes, et les altitudes la plus haute et la plus basse. Pour retrouver ce profil, ouvrez la fiche d'un sentier.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
