/*!
 * @geoleaf-plugins/guided-tour — The view, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « The view »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.view.zoom.title": "Zoomez",
    "guided-tour.view.zoom.text":
        "Le bouton + rapproche la carte, le bouton − l'éloigne. La molette de la souris fait de même, comme deux doigts que l'on écarte ou rapproche sur l'écran.",
    "guided-tour.view.tilt.title": "Tournez et inclinez la carte",
    "guided-tour.view.tilt.text":
        "À la souris, glissez avec le bouton droit. Au doigt, pivotez deux doigts pour tourner, ou glissez-les ensemble vers le haut pour incliner. Un appui sur la boussole remet le nord en haut.",
    "guided-tour.view.position.title": "Trouvez-vous sur la carte",
    "guided-tour.view.position.text":
        "Ce bouton montre où vous êtes, si vous donnez votre accord. Il n'envoie votre position à personne.",
    "guided-tour.view.basemap.title": "Changez de fond de carte",
    "guided-tour.view.basemap.text":
        "Dépliez ce groupe pour choisir l'image affichée sous les données : plan, photo aérienne, relief… Les fonds proposés varient d'une carte à l'autre.",
    "guided-tour.view.panes.title": "Ouvrez et fermez les volets",
    "guided-tour.view.panes.text":
        "Les outils s'ouvrent dans des volets, à gauche, en bas ou à droite. Ces boutons les cachent, puis les rendent tels que vous les aviez laissés.",
    "guided-tour.view.fullscreen.title": "Passez en plein écran",
    "guided-tour.view.fullscreen.text":
        "La carte prend tout l'écran. Pour revenir à la page, appuyez de nouveau sur ce bouton ou, au clavier, sur Échap.",
    "guided-tour.view.hide.title": "Ne gardez que la carte",
    "guided-tour.view.hide.text":
        "Tous les boutons disparaissent, pour regarder ou montrer la carte seule. Un petit bouton reste pour les retrouver.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
