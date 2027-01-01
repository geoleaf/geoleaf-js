/*!
 * @geoleaf-plugins/guided-tour — Print, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Print »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.print.area.title": "Cadrez la page",
    "guided-tour.print.area.text":
        "Choisissez sur la carte la zone à imprimer. L'aperçu au-dessus montre la page.",
    "guided-tour.print.format.title": "Choisissez le papier",
    "guided-tour.print.format.text":
        "Cette liste règle la taille de la page. Plus haut dans le volet, donnez un titre et choisissez ce qui accompagne la carte : légende, échelle, description.",
    "guided-tour.print.file.title": "Enregistrez la page",
    "guided-tour.print.file.text":
        "Choisissez PDF pour imprimer la page ou l'envoyer, JPG pour l'insérer comme image dans un document.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
