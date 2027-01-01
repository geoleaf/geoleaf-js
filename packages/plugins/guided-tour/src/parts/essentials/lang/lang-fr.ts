/*!
 * @geoleaf-plugins/guided-tour — French texts of the short chapter
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.essentials.move.title": "Déplacez-vous sur la carte",
    "guided-tour.essentials.move.text":
        "Faites glisser la carte pour la déplacer. Zoomez avec la molette, ou en écartant deux doigts.",
    "guided-tour.essentials.layers.title": "Choisissez ce que la carte montre",
    "guided-tour.essentials.layers.text":
        "Chaque ligne est une couche, avec son interrupteur. Essayez-en un : la carte change tout de suite.",
    "guided-tour.essentials.theme.title": "Changez de thème",
    "guided-tour.essentials.theme.text":
        "Un thème prépare la carte pour un sujet : ses couches, son fond, son point de vue.",
    "guided-tour.essentials.search.title": "Cherchez un lieu",
    "guided-tour.essentials.search.text":
        "Tapez une adresse, une ville ou un nom, puis choisissez une proposition. La carte s'y rend.",
    "guided-tour.essentials.card.title": "Lisez une fiche",
    "guided-tour.essentials.card.text":
        "Cliquez ou touchez un objet de la carte : sa fiche s'ouvre avec ses informations et ses actions.",
    "guided-tour.essentials.settings.title": "Retrouvez la visite ici",
    "guided-tour.essentials.settings.text":
        "Ce bouton ouvre les réglages. Vous y relancerez la visite, dont les autres chapitres expliquent chaque outil en détail.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
