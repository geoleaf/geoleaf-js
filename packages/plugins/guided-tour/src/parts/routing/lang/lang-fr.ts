/*!
 * @geoleaf-plugins/guided-tour — Itinerary, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Itinerary »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.routing.mode.title": "Dites comment vous vous déplacez",
    "guided-tour.routing.mode.text":
        "Voiture, vélo ou marche : le trajet et sa durée en dépendent.",
    "guided-tour.routing.address.title": "Donnez le départ et l'arrivée",
    "guided-tour.routing.address.text":
        "Tapez une adresse et choisissez une proposition, puis recommencez pour le lieu suivant. Il faut au moins un départ et une arrivée.",
    "guided-tour.routing.pick.title": "Ou placez les étapes sur la carte",
    "guided-tour.routing.pick.text":
        "Appuyez sur ce bouton, puis cliquez sur la carte ou touchez-la : chaque appui ajoute une étape. Un nouvel appui sur le bouton termine la saisie.",
    "guided-tour.routing.steps.title": "Lisez et changez le trajet",
    "guided-tour.routing.steps.text":
        "Ce trajet est un exemple, effacé quand vous passez à la suite. Chaque étape indique sa distance et sa durée. Vous pouvez la déplacer ou la retirer, puis calculer de nouveau.",
    "guided-tour.routing.export.title": "Emportez le trajet",
    "guided-tour.routing.export.text":
        "Ce bouton enregistre le trajet en fichier GPX. Une montre, un GPS ou une application de randonnée sait l'ouvrir.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
