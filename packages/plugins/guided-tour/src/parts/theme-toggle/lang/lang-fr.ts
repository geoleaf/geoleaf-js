/*!
 * @geoleaf-plugins/guided-tour — Light and dark, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Light and dark »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.theme-toggle.switch.title": "Passez du clair au sombre",
    "guided-tour.theme-toggle.switch.text":
        "Ce bouton change l'apparence de l'interface. Le sombre est plus confortable le soir, le clair se lit mieux en plein soleil.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
