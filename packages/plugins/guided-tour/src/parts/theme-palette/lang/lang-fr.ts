/*!
 * @geoleaf-plugins/guided-tour — Accent colour, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Accent colour »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.theme-palette.choose.title": "Choisissez la couleur des boutons",
    "guided-tour.theme-palette.choose.text":
        "Cette couleur habille les boutons et ce qui est sélectionné. Votre choix est gardé sur cet appareil.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
