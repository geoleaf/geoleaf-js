/*!
 * @geoleaf-plugins/measure — French dictionary (fallback)
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

const lang_fr: Record<string, string> = {
    // Toolbar
    "measure.toolbar.button": "Mesure & annotation",

    // Menu
    "measure.menu.title": "Outils de mesure",
    "measure.aria.dragMenu": "Déplacer le menu de mesure",
    "measure.aria.scrollUp": "Faire défiler vers le haut",
    "measure.aria.scrollDown": "Faire défiler vers le bas",
    "measure.menu.handle": "Déplacer le menu",
    "measure.menu.close": "Fermer",

    // Tools
    "measure.tool.distance": "Mesure distance",
    "measure.tool.rect": "Surface — rectangle",
    "measure.tool.circle": "Surface — cercle",
    "measure.tool.polygon": "Surface — polygone",
    "measure.tool.gps": "Mesure GPS",
    "measure.tool.annotationTooltip": "Étiquette tooltip",

    // Units — distance
    "measure.unit.m": "m",
    "measure.unit.km": "km",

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
    "measure.recap.area": "Superficie",
    "measure.recap.perimeter": "Périmètre",
    "measure.recap.radius": "Rayon",

    // GPS
    "measure.gps.unavailable": "Position GPS indisponible.",
    "measure.gps.closePrompt":
        "Vous êtes proche du point de départ. Refermer en polygone pour obtenir la superficie ?",
    "measure.gps.closeYes": "Refermer",
    "measure.gps.closeNo": "Continuer",
    "measure.gps.tracking": "Suivi GPS actif…",
    "measure.gps.stop": "Arrêter le suivi",

    // Buttons
    "measure.btn.clear": "Effacer",
    "measure.btn.export": "Exporter GeoJSON",
    "measure.btn.linear": "Linéaire",
    "measure.btn.surface": "Surface",
    "measure.btn.annotation": "Annotation",

    // Annotations
    "measure.annotation.tooltipPlaceholder": "Saisissez une note…",

    // Errors
    "measure.error.maxFeatures":
        "Nombre maximum de mesures atteint ({max}). Effacez des mesures pour continuer.",

    // Aria / accessibility
    "measure.aria.distanceTool": "Outil mesure distance",
    "measure.aria.rectTool": "Outil surface rectangle",
    "measure.aria.circleTool": "Outil surface cercle",
    "measure.aria.polygonTool": "Outil surface polygone",
    "measure.aria.gpsTool": "Outil mesure GPS",
    "measure.aria.annotationTooltipTool": "Outil étiquette tooltip",
    "measure.aria.clearBtn": "Effacer toutes les mesures",
    "measure.confirm.clearMessage": "Effacer toutes les mesures ? Cette action est définitive.",
    "measure.confirm.clearOk": "Effacer",
    "measure.confirm.cancel": "Annuler",
    "measure.aria.exportBtn": "Exporter les mesures en GeoJSON",
    "measure.aria.deleteAnnotation": "Supprimer l'annotation",

    // Keyboard runs, result announced, names of the recap and of a label
    "measure.keyboard.prompt.rect": "Surface rectangle — deux coins opposés",
    "measure.keyboard.prompt.circle": "Surface cercle — le centre, puis un point du bord",
    "measure.recap.caption": "Sommets de la mesure en cours",
    "measure.annotation.textLabel": "Texte de l'étiquette",
    "measure.announce.distance": "Distance mesurée : {length}",
    "measure.announce.area": "Surface mesurée : {area}, périmètre {perimeter}",
};

export default lang_fr;
