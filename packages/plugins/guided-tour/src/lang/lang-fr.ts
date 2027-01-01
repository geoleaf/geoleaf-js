/*!
 * @geoleaf-plugins/guided-tour — French dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** What every start needs: the name in the settings, and the failure to fetch the tour. The model of the other languages: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.menu.open": "Prise en main",
    "guided-tour.error.load":
        "La visite n'a pas pu être chargée. Vérifiez votre connexion, puis réessayez.",
};

/** The table of a language: the keys of the French one, and no other. */
export type LangDict = Record<keyof typeof fr, string>;

export default fr;
