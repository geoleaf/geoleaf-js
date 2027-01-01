/*!
 * @geoleaf-plugins/navigation — Italian dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Italian dictionary for `@geoleaf-plugins/navigation`.
 *
 * Flat, dotted keys merged into the host's i18n table at registration. A data module: every
 * key it declares exists in the sibling dictionaries, and the catalogue test holds the six
 * to the same key set and the same placeholders.
 */
import type { LangDict } from "./lang-fr.js";

// Keys MUST be flat and dotted: `GeoLeaf.I18n.getLabel` indexes the merged table directly
// and never splits on ".". `LangDict` makes a missing, extra or nested key a
// compile error rather than a silent fallback to French; keep it.
const langTemplateIt: LangDict = {
    "navigation.maneuver.depart": "Partenza",
    "navigation.maneuver.arrive": "Arrivo",
    "navigation.maneuver.continue": "Prosegui dritto",
    "navigation.maneuver.turn.left": "Svolta a sinistra",
    "navigation.maneuver.turn.right": "Svolta a destra",
    "navigation.maneuver.turn.slight-left": "Tieni la sinistra",
    "navigation.maneuver.turn.slight-right": "Tieni la destra",
    "navigation.maneuver.turn.sharp-left": "Svolta stretta a sinistra",
    "navigation.maneuver.turn.sharp-right": "Svolta stretta a destra",
    "navigation.maneuver.uturn": "Fai inversione",
    "navigation.maneuver.merge": "Immettiti",
    "navigation.maneuver.fork.left": "Al bivio tieni la sinistra",
    "navigation.maneuver.fork.right": "Al bivio tieni la destra",
    "navigation.maneuver.on-ramp.left": "Prendi la rampa a sinistra",
    "navigation.maneuver.on-ramp.right": "Prendi la rampa a destra",
    "navigation.maneuver.off-ramp.left": "Prendi l'uscita a sinistra",
    "navigation.maneuver.off-ramp.right": "Prendi l'uscita a destra",
    "navigation.maneuver.roundabout": "Entra nella rotatoria",
    "navigation.session.stop": "Interrompi la navigazione",
    "navigation.session.voice": "Annunci vocali",
    "navigation.session.finish": "Termina",
    "navigation.session.arrived": "Sei arrivato.",
    "navigation.session.stopReached": "Tappa raggiunta.",
    "navigation.notice.road":
        "Il codice della strada e le condizioni reali prevalgono sul percorso suggerito.",
    "navigation.notice.path":
        "Il terreno, la segnaletica e le tue capacità prevalgono sul tracciato suggerito.",
    "navigation.notice.background":
        "⚠️ La navigazione si interrompe se esci dall'applicazione o blocchi lo schermo: tieni questa pagina in primo piano.",
    "navigation.notice.dismiss": "Ho capito",
    "navigation.voice.unit.metres": "metri",
    "navigation.voice.unit.kilometres": "chilometri",
    "navigation.voice.ahead": "Tra {0}, {1}",
    "navigation.maneuver.unknown": "Prosegui",
    "navigation.position.far":
        "Non riusciamo a localizzarla vicino al percorso. La guida inizierà quando si avvicinerà.",
    "navigation.position.waiting": "In attesa della tua posizione…",
    "navigation.position.unsupported":
        "Questo dispositivo non fornisce alcuna posizione: la navigazione non può seguirti.",
    "navigation.position.denied": "Posizione negata: consentila per essere guidato.",
    "navigation.position.unavailable": "Posizione non trovata per ora: in attesa del GPS.",
    "navigation.position.timeout": "Nessuna posizione ricevuta: in attesa del GPS.",
    "navigation.reroute.network":
        "Fuori percorso: impossibile ricalcolare senza rete. La navigazione prosegue sul percorso preparato.",
    "navigation.reroute.timeout":
        "Fuori percorso: il servizio di calcolo percorsi non ha risposto in tempo. Nuovo tentativo automatico.",
    "navigation.reroute.no-route": "Fuori percorso: nessun percorso dalla tua posizione.",
    "navigation.reroute.out-of-reach": "Fuori percorso: troppo lontano per il servizio di calcolo.",
    "navigation.reroute.unsupported-mode":
        "Fuori percorso: il servizio non calcola questa modalità di spostamento.",
    "navigation.reroute.refused": "Fuori percorso: ricalcolo rifiutato dal servizio.",
    "navigation.reroute.http":
        "Fuori percorso: il servizio di calcolo percorsi ha restituito un errore.",
    "navigation.reroute.malformed": "Fuori percorso: risposta illeggibile dal servizio.",
    "navigation.circuit.away": "Fuori dal percorso",
    "navigation.circuit.back": "Di nuovo sul percorso",
    "navigation.circuit.remaining": "da percorrere",
    "navigation.circuit.travelled": "Percorsi: {0}",
    "navigation.climb.left": "Ancora da salire: {0}",
    "navigation.climb.altitude": "Quota: {0}",
    "navigation.climb.ahead": "Salita tra {0}: ↗ {1}",
    "navigation.climb.under": "Ancora ↗ {0} in {1}",
    "navigation.climb.sayAhead": "Salita tra {0}, {1} di dislivello",
    "navigation.climb.sayUnder": "In salita, ancora {0} di dislivello in {1}",
    "navigation.compass.n": "nord",
    "navigation.compass.ne": "nord-est",
    "navigation.compass.e": "est",
    "navigation.compass.se": "sud-est",
    "navigation.compass.s": "sud",
    "navigation.compass.sw": "sud-ovest",
    "navigation.compass.w": "ovest",
    "navigation.compass.nw": "nord-ovest",
};

export default langTemplateIt;
