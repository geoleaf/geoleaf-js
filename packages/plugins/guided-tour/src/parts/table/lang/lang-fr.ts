/*!
 * @geoleaf-plugins/guided-tour — Table, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Table »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.table.layer.title": "Choisissez une couche",
    "guided-tour.table.layer.text":
        "Le tableau montre les données d'une couche, une ligne par objet. Choisissez-la ici, parmi celles qui sont allumées.",
    "guided-tour.table.search.title": "Cherchez dans le tableau",
    "guided-tour.table.search.text": "Tapez un mot : seules les lignes qui le contiennent restent.",
    "guided-tour.table.sort.title": "Triez une colonne",
    "guided-tour.table.sort.text":
        "Un clic sur un titre trie le tableau. Un second clic inverse l'ordre.",
    "guided-tour.table.select.title": "Retrouvez une ligne sur la carte",
    "guided-tour.table.select.text":
        "Cochez une ou plusieurs lignes, puis « Zoom sur la sélection » : la carte vous y mène. « Surbrillance » les fait ressortir.",
    "guided-tour.table.export.title": "Exportez les données",
    "guided-tour.table.export.text":
        "Enregistrez les lignes affichées, seulement celles que vous cochez, ou toute la couche, dans un fichier pour un tableur ou un autre logiciel de carte.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
