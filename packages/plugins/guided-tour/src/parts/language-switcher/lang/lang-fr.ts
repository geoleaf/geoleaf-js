/*!
 * @geoleaf-plugins/guided-tour — Language, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Language »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.language-switcher.choose.title": "Changez de langue",
    "guided-tour.language-switcher.choose.text":
        "Choisissez la langue des boutons et des messages. La page se recharge, et la visite reprend où vous en étiez.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
