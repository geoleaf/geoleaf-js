/*!
 * @geoleaf-plugins/navigation — French dictionary
 *
 * The plugin's visible strings in French: the toolbar button, and the guidance
 * banner's maneuver vocabulary. Registered at the entry so the labels resolve
 * during boot, before anything reads them.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

// Keys MUST be flat and dotted ("<plugin>.toolbar.button"). `GeoLeaf.I18n.getLabel`
// indexes the merged table directly and never splits on "." — a nested dictionary
// resolves to nothing and silently falls back to French (audit C-5).
// `LangDict` makes a missing, extra or nested key a compile error rather than a
// runtime surprise; keep it.
//
// ⚠️ The maneuver keys carry `@geoleaf-plugins/routing`'s NORMALISED
// vocabulary, not an engine's. An OSRM modifier contains spaces
// (`slight left`): it is reduced to a token (`slight-left`) before indexing
// this table. Without that, the key would not resolve and the user would read
// the `unknown` fallback, which is worse than a generic sentence — it is a
// generic sentence believed correct.
const langTemplateFr = {
    "navigation.maneuver.depart": "Départ",
    "navigation.maneuver.arrive": "Arrivée",
    "navigation.maneuver.continue": "Continuez tout droit",
    "navigation.maneuver.turn.left": "Tournez à gauche",
    "navigation.maneuver.turn.right": "Tournez à droite",
    "navigation.maneuver.turn.slight-left": "Serrez à gauche",
    "navigation.maneuver.turn.slight-right": "Serrez à droite",
    "navigation.maneuver.turn.sharp-left": "Tournez franchement à gauche",
    "navigation.maneuver.turn.sharp-right": "Tournez franchement à droite",
    "navigation.maneuver.uturn": "Faites demi-tour",
    "navigation.maneuver.merge": "Insérez-vous",
    "navigation.maneuver.fork.left": "Prenez à gauche à l'embranchement",
    "navigation.maneuver.fork.right": "Prenez à droite à l'embranchement",
    "navigation.maneuver.on-ramp.left": "Prenez la bretelle à gauche",
    "navigation.maneuver.on-ramp.right": "Prenez la bretelle à droite",
    "navigation.maneuver.off-ramp.left": "Prenez la sortie à gauche",
    "navigation.maneuver.off-ramp.right": "Prenez la sortie à droite",
    "navigation.maneuver.roundabout": "Prenez le rond-point",
    "navigation.session.stop": "Arrêter le guidage",
    "navigation.session.voice": "Annonces vocales",
    "navigation.session.finish": "Terminer",
    "navigation.session.arrived": "Vous êtes arrivé.",
    "navigation.session.stopReached": "Étape atteinte.",
    "navigation.notice.road":
        "Le code de la route et les conditions réelles priment sur l'itinéraire proposé.",
    "navigation.notice.path":
        "Le terrain, le balisage et vos capacités priment sur le tracé proposé.",
    "navigation.notice.background":
        "⚠️ Le guidage s'arrête si vous quittez l'application ou verrouillez l'écran : gardez cette page au premier plan.",
    "navigation.notice.dismiss": "J'ai compris",
    // 🛑 SPOKEN units, deliberately distinct from the banner's. A synthesiser reads "m" as the
    // LETTER m, so "in two hundred m" is not a sentence. Two sets exist because there are two
    // outputs, not because one was duplicated.
    "navigation.voice.unit.metres": "mètres",
    "navigation.voice.unit.kilometres": "kilomètres",
    // {0} = the already-formatted distance, {1} = the manoeuvre. A pattern rather than a
    // concatenation: the two swap order between languages.
    "navigation.voice.ahead": "Dans {0}, {1}",
    "navigation.maneuver.unknown": "Poursuivez",
    "navigation.position.far":
        "Nous n'arrivons pas à vous localiser à proximité de l'itinéraire. Le guidage commencera quand vous en approcherez.",
    "navigation.position.waiting": "En attente de votre position…",
    "navigation.position.unsupported":
        "Cet appareil ne donne pas sa position : le guidage ne peut pas vous suivre.",
    "navigation.position.denied": "Localisation refusée — autorisez-la pour être guidé.",
    "navigation.position.unavailable": "Position introuvable pour l'instant — en attente du GPS.",
    "navigation.position.timeout": "Aucune position reçue — en attente du GPS.",
    "navigation.reroute.network":
        "Hors trajet — recalcul indisponible sans réseau. Le guidage continue sur l'itinéraire préparé.",
    "navigation.reroute.timeout":
        "Hors trajet — le calcul n'a pas répondu à temps. Nouvel essai automatique.",
    "navigation.reroute.no-route": "Hors trajet — aucun itinéraire depuis votre position.",
    "navigation.reroute.out-of-reach": "Hors trajet — trop loin pour le service de calcul.",
    "navigation.reroute.unsupported-mode":
        "Hors trajet — le service ne calcule pas ce mode de déplacement.",
    "navigation.reroute.refused": "Hors trajet — recalcul refusé par le service.",
    "navigation.reroute.http": "Hors trajet — le service de calcul a renvoyé une erreur.",
    "navigation.reroute.malformed": "Hors trajet — réponse du service illisible.",
    "navigation.circuit.away": "Hors du circuit",
    "navigation.circuit.back": "De retour sur le circuit",
    "navigation.circuit.remaining": "à parcourir",
    "navigation.circuit.travelled": "Parcouru : {0}",
    "navigation.climb.left": "Reste à monter : {0}",
    "navigation.climb.altitude": "Altitude : {0}",
    "navigation.climb.ahead": "Montée dans {0} : ↗ {1}",
    "navigation.climb.under": "Encore ↗ {0} sur {1}",
    "navigation.climb.sayAhead": "Montée dans {0}, {1} de dénivelé",
    "navigation.climb.sayUnder": "Montée en cours, encore {0} de dénivelé sur {1}",
    "navigation.compass.n": "nord",
    "navigation.compass.ne": "nord-est",
    "navigation.compass.e": "est",
    "navigation.compass.se": "sud-est",
    "navigation.compass.s": "sud",
    "navigation.compass.sw": "sud-ouest",
    "navigation.compass.w": "ouest",
    "navigation.compass.nw": "nord-ouest",
};

/** The table of a language: the keys of the French one, and no other. */
export type LangDict = Record<keyof typeof langTemplateFr, string>;

export default langTemplateFr;
