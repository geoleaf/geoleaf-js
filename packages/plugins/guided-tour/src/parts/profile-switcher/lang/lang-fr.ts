/*!
 * @geoleaf-plugins/guided-tour — Profiles, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Profiles »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.profile-switcher.choose.title": "Changez de carte",
    "guided-tour.profile-switcher.choose.text":
        "Un profil est une carte complète : son territoire, ses couches, ses thèmes et ses outils. En choisir un autre recharge la page.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
