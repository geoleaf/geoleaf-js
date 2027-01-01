/*!
 * @geoleaf-plugins/routing — French dictionary
 *
 * The plugin's user-visible strings in French: the toolbar button that opens route computation.
 * Registered at entry time so labels resolve during boot, before anything reads them.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

// Keys MUST be flat and dotted ("<plugin>.toolbar.button"). `GeoLeaf.I18n.getLabel`
// indexes the merged table directly and never splits on "." — a nested dictionary
// resolves to nothing and silently falls back to French (audit C-5).
// `LangDict` makes a missing, extra or nested key a compile error rather than a
// runtime surprise; keep it.
const langTemplateFr = {
    "routing.toolbar.button": "Itinéraire",
    "routing.add.field": "Adresse ou coordonnées (lat, lon)",
    "routing.add.picking": "Terminer la saisie",
    "routing.add.hint":
        "Cliquez sur la carte pour ajouter des étapes. La première est le départ, la dernière l'arrivée.",
    "routing.add.notCoordinates":
        "Saisissez une adresse, ou des coordonnées « latitude, longitude ».",
    "routing.add.outOfRange":
        "Ces coordonnées ne désignent aucun lieu : la latitude va de −90 à 90, la longitude de −180 à 180.",
    "routing.add.noMatch": "Aucun lieu ne correspond à cette recherche.",
    "routing.add.searchFailed":
        "La recherche d'adresse n'a pas répondu. Réessayez, ou saisissez des coordonnées.",
    "routing.panel.clear": "Vider l'itinéraire",
    "routing.panel.compute": "Calculer",
    "routing.panel.startGuidance": "Démarrer le guidage",
    "routing.panel.exportGpx": "Exporter en GPX",
    "routing.panel.empty": "Aucune étape. Ajoutez un point de départ et une destination.",
    "routing.step.origin": "Départ",
    "routing.step.destination": "Arrivée",
    "routing.step.moveUp": "Monter « {name} »",
    "routing.step.moveDown": "Descendre « {name} »",
    "routing.step.remove": "Retirer « {name} »",
    "routing.steps.label": "Étapes de l'itinéraire",
    "routing.step.moved": "« {name} », position {rank} sur {count}",
    "routing.mode.hike": "Randonnée",
    "routing.leg.straight": "en ligne droite",
    "routing.straight.leg": "Aucun chemin trouvé : les deux points ont été reliés directement.",
    "routing.straight.gap":
        "Le réseau s'arrête avant une étape : l'écart est tracé en ligne droite.",
    "routing.origin.off":
        "GPS non activé : touchez « Votre position », ou choisissez un point de départ.",
    "routing.step.missing": "À définir",
    "routing.origin.you": "Votre position",
    "routing.error.malformed": "Le service a répondu quelque chose d'illisible.",
    "routing.error.noRoute": "Aucun itinéraire entre ces points.",
    "routing.error.outOfReach": "Trajet trop long ou hors de la zone couverte par le service.",
    "routing.error.unsupportedMode": "Ce service ne calcule pas ce mode de déplacement.",
    "routing.error.capReached": "Nombre maximal d'étapes atteint.",
    "routing.error.noLayer": "Le profil ne déclare pas la couche où tracer l'itinéraire.",
    "routing.error.originDenied": "Position refusée. Saisissez un point de départ.",
    "routing.error.originNoFix":
        "Position pas encore connue. Réessayez ou saisissez un point de départ.",
    "routing.error.originUnavailable": "La géolocalisation n'est pas disponible ici.",
    "routing.action.destination": "Y aller",
    "routing.action.circuit": "Suivre le tracé",
    "routing.action.gpx": "GPX",
    "routing.gpx.noAltitude": "Fichier enregistré sans toutes ses altitudes.",
    "routing.gpx.notFound":
        "Ce circuit est introuvable sur la carte : il ne peut pas être exporté.",
    "routing.gpx.failed": "L'export n'a pas pu être chargé. Vérifiez la connexion, puis réessayez.",
    "routing.circuit.start": "Départ : {0}",
    "routing.circuit.notFound":
        "Ce circuit est introuvable sur la carte : le guidage ne peut pas démarrer.",
    "routing.circuit.inPieces":
        "Ce circuit est en plusieurs morceaux séparés : il ne peut pas être suivi d'un bout à l'autre.",
    "routing.circuit.noGuidance": "Le guidage n'est pas disponible ici.",
};

/** The table of a language: the keys of the French one, and no other. */
export type LangDict = Record<keyof typeof langTemplateFr, string>;

export default langTemplateFr;
