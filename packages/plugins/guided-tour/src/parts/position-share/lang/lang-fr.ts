/*!
 * @geoleaf-plugins/guided-tour — Live position, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Live position »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.position-share.switch.title": "Partagez votre position en direct",
    "guided-tour.position-share.switch.text":
        "Tant que cet interrupteur est allumé, les personnes connectées à cette carte vous voient avancer. Un bandeau vous le rappelle, et vous arrêtez quand vous voulez.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
