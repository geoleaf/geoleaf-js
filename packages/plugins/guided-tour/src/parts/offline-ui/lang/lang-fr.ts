/*!
 * @geoleaf-plugins/guided-tour — Offline, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Offline »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.offline-ui.ready.title": "Vérifiez que la carte marche sans réseau",
    "guided-tour.offline-ui.ready.text":
        "Ce cadre indique ce qui manque pour utiliser la carte sans connexion. Consultez-le avant de partir.",
    "guided-tour.offline-ui.download.title": "Téléchargez la carte",
    "guided-tour.offline-ui.download.text":
        "Ce bouton télécharge la carte sur votre appareil. Pour avoir aussi le fond de carte, choisissez d'abord la zone voulue, plus haut dans le volet.",
    "guided-tour.offline-ui.sync.title": "Envoyez ce que vous avez saisi",
    "guided-tour.offline-ui.sync.text":
        "Hors connexion, vos ajouts attendent sur l'appareil. Ils partent au retour du réseau, ou quand vous appuyez ici.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
