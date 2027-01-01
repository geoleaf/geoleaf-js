/*!
 * @geoleaf-plugins/guided-tour — Sharing, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Sharing »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.permalink.copy.title": "Partagez ce que vous voyez",
    "guided-tour.permalink.copy.text":
        "Ce lien ouvre la carte telle qu'elle est maintenant : même endroit, même thème, mêmes couches. Copiez-le et envoyez-le.",
    "guided-tour.permalink.qr.title": "Ouvrez la carte sur un téléphone",
    "guided-tour.permalink.qr.text":
        "Ce bouton affiche un code : scannez-le avec un téléphone pour y ouvrir la même vue.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
