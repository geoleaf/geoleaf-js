/*!
 * @geoleaf-plugins/guided-tour — Map entities, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Map entities »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.map-access.search.title": "Retrouvez un objet par son nom",
    "guided-tour.map-access.search.text":
        "Cette liste contient les objets visibles à l'écran, et suit la carte quand vous la déplacez. Tapez ici pour chercher parmi eux.",
    "guided-tour.map-access.open.title": "Ouvrez un objet depuis la liste",
    "guided-tour.map-access.open.text":
        "Un appui sur une ligne ouvre la fiche de l'objet et le montre sur la carte. Tout se fait aussi au clavier.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
