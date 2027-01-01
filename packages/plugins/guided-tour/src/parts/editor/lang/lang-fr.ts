/*!
 * @geoleaf-plugins/guided-tour — Drawing, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Drawing »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.editor.choose.title": "Ajoutez un objet à la carte",
    "guided-tour.editor.choose.text":
        "Choisissez une forme : point, ligne ou surface. Les formes disponibles dépendent des couches allumées.",
    "guided-tour.editor.draw.title": "Dessinez l'objet",
    "guided-tour.editor.draw.text":
        "Cliquez ou touchez la carte pour poser un point. Une ligne ou une surface se pose angle par angle ; un double appui la termine. Un formulaire décrit l'objet ; rien n'est gardé avant d'enregistrer.",
    "guided-tour.editor.export.title": "Enregistrez vos dessins dans un fichier",
    "guided-tour.editor.export.text":
        "Ce bouton enregistre dans un fichier tout ce que vous avez ajouté ou changé depuis l'ouverture de la carte.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
