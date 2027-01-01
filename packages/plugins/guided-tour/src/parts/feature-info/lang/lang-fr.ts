/*!
 * @geoleaf-plugins/guided-tour — Cards, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Cards »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.feature-info.read.title": "Lisez une fiche",
    "guided-tour.feature-info.read.text":
        "Cliquez sur un objet ou touchez-le : sa fiche donne ses informations. Un appui ailleurs sur la carte la ferme.",
    "guided-tour.feature-info.more.title": "Voyez tous les détails",
    "guided-tour.feature-info.more.text":
        "Ce lien ouvre la fiche complète dans un volet, à côté de la carte.",
    "guided-tour.feature-info.actions.title": "Agissez depuis une fiche",
    "guided-tour.feature-info.actions.text":
        "Selon l'objet, des boutons permettent d'y aller, d'ouvrir son site ou de suivre son tracé.",
    "guided-tour.feature-info.gallery.title": "Parcourez les photos",
    "guided-tour.feature-info.gallery.text":
        "Faites défiler les photos avec les flèches ou au doigt. Un clic en agrandit une.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
