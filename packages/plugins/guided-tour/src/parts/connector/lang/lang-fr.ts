/*!
 * @geoleaf-plugins/guided-tour — Account, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Account »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.connector.sign-in.title": "Connectez-vous",
    "guided-tour.connector.sign-in.text":
        "Certaines données demandent un compte. Ce bouton permet de vous connecter, puis de vous déconnecter.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
