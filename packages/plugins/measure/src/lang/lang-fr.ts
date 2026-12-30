/*!
 * @geoleaf-plugins/measure — French dictionary (fallback)
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

const lang_fr = {
    // Toolbar
    "measure.toolbar.button": "Mesurer",

    // Tools
    "measure.tool.distance": "Distance",
    "measure.tool.rect": "Rectangle",
    "measure.tool.circle": "Cercle",
    "measure.tool.gps": "GPS",
    "measure.tool.annotationTooltip": "Étiquette",

    // Units — area
    "measure.unit.m2": "m²",
    "measure.unit.ha": "ha",
    "measure.unit.km2": "km²",

    // Unit selector labels
    "measure.unit.auto": "automatique",
    "measure.unit.distance.current": "Unité des distances : {unit}",
    "measure.unit.area.current": "Unité des surfaces : {unit}",

    // Recap box
    "measure.recap.header.index": "N°",
    "measure.recap.header.coord": "Coord X;Y",
    "measure.recap.header.length": "Longueur",
    "measure.recap.total": "Total",
    "measure.recap.title": "Détail",
    "measure.units.title": "Unités",

    // GPS
    "measure.gps.closePrompt":
        "Vous êtes proche du point de départ. Refermer en polygone pour obtenir la superficie ?",
    "measure.gps.closeYes": "Refermer",

    // Buttons
    "measure.btn.export": "Exporter en GeoJSON",

    // Annotations
    "measure.annotation.tooltipPlaceholder": "Saisissez une note…",

    // Errors
    "measure.error.maxFeatures":
        "Nombre maximum de mesures atteint ({max}). Effacez des mesures pour continuer.",

    // Aria / accessibility
    "measure.confirm.clearMessage": "Effacer toutes les mesures ? Cette action est définitive.",
    "measure.confirm.clearOk": "Effacer",
    "measure.aria.deleteAnnotation": "Supprimer l'annotation",

    // Keyboard runs, result announced, names of the recap and of a label
    "measure.keyboard.prompt.rect": "Surface rectangle — deux coins opposés",
    "measure.keyboard.prompt.circle": "Surface cercle — le centre, puis un point du bord",
    "measure.recap.caption": "Sommets de la mesure en cours",
    "measure.annotation.textLabel": "Texte de l'étiquette",
    "measure.announce.distance": "Distance mesurée : {length}",
    "measure.announce.area": "Surface mesurée : {area}, périmètre {perimeter}",
    "measure.hint.pick": "Choisissez une mesure",
    "measure.hint.draw": "Dessinez sur la carte",
    "measure.error.notReady": "La carte n'est pas encore prête.",
};

/** The table of a language: the keys of the French one, and no other. */
export type LangDict = Record<keyof typeof lang_fr, string>;

export default lang_fr;
