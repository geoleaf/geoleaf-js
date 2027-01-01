/*!
 * @geoleaf-plugins/guided-tour — Layers, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Layers »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.layers.switch.title": "Allumez ou éteignez une couche",
    "guided-tour.layers.switch.text":
        "Chaque ligne est une couche : un ensemble d'objets du même genre, affichés ensemble. Son interrupteur la montre ou la cache tout de suite.",
    "guided-tour.layers.group.title": "Dépliez un groupe",
    "guided-tour.layers.group.text":
        "Les couches sont rangées par groupes. Cliquez sur un titre pour le déplier ou le replier.",
    "guided-tour.layers.style.title": "Changez l'aspect d'une couche",
    "guided-tour.layers.style.text":
        "Certaines couches peuvent s'afficher de plusieurs façons. Cette liste permet de choisir ce que leurs couleurs représentent.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
