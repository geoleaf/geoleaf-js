/*!
 * @geoleaf-plugins/routing — Italian dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Italian dictionary for `@geoleaf-plugins/routing`.
 *
 * Flat, dotted keys merged into the host's i18n table at registration. A data module: every
 * key it declares exists in the sibling dictionaries, and the catalogue test holds the six
 * to the same key set and the same placeholders.
 */

// Keys MUST be flat and dotted: `GeoLeaf.I18n.getLabel` indexes the merged table directly
// and never splits on ".". `satisfies Record<string, string>` makes a nested entry a
// compile error rather than a silent fallback to French; keep it.
const langTemplateIt = {
    "routing.toolbar.button": "Percorso",
    "routing.panel.title": "Percorso",
    "routing.panel.close": "Chiudi",
    "routing.add.field": "Indirizzo o coordinate (lat, lon)",
    "routing.add.submit": "Aggiungi",
    "routing.add.pick": "Scegli sulla mappa",
    "routing.add.picking": "Fai clic sulla mappa…",
    "routing.add.notCoordinates":
        "Inserisci un indirizzo, o coordinate nella forma «latitudine, longitudine».",
    "routing.add.outOfRange":
        "Queste coordinate non indicano un luogo: la latitudine va da −90 a 90, la longitudine da −180 a 180.",
    "routing.add.noMatch": "Nessun luogo corrisponde a questa ricerca.",
    "routing.add.searchFailed":
        "La ricerca dell'indirizzo non ha risposto. Riprova o inserisci delle coordinate.",
    "routing.panel.clear": "Cancella il percorso",
    "routing.panel.compute": "Calcola",
    "routing.panel.startGuidance": "Avvia la navigazione",
    "routing.panel.empty": "Ancora nessuna tappa. Aggiungi una partenza e una destinazione.",
    "routing.step.origin": "Partenza",
    "routing.step.via": "Tappa",
    "routing.step.destination": "Destinazione",
    "routing.step.moveUp": "Sposta su «{name}»",
    "routing.step.moveDown": "Sposta giù «{name}»",
    "routing.step.remove": "Rimuovi «{name}»",
    "routing.steps.label": "Tappe dell'itinerario",
    "routing.step.moved": "«{name}», posizione {rank} di {count}",
    "routing.mode.label": "Modalità di spostamento",
    "routing.mode.car": "Auto",
    "routing.mode.foot": "A piedi",
    "routing.mode.bike": "Bicicletta",
    "routing.mode.hike": "Escursionismo",
    "routing.leg.straight": "in linea retta",
    "routing.straight.leg":
        "Nessun percorso trovato: i due punti sono stati collegati direttamente.",
    "routing.straight.gap":
        "La rete finisce prima di una tappa: il tratto mancante è tracciato in linea retta.",
    "routing.origin.you": "La tua posizione",
    "routing.error.timeout": "Il servizio di calcolo percorsi non ha risposto in tempo. Riprova.",
    "routing.error.network": "Impossibile inviare la richiesta. Controlla la connessione.",
    "routing.error.http": "Il servizio di calcolo percorsi ha rifiutato la richiesta.",
    "routing.error.malformed": "Il servizio ha risposto in modo illeggibile.",
    "routing.error.noRoute": "Nessun percorso tra questi punti.",
    "routing.error.outOfReach": "Tragitto troppo lungo o fuori dalla zona coperta dal servizio.",
    "routing.error.refused":
        "La configurazione del servizio di calcolo percorsi è stata rifiutata.",
    "routing.error.capReached": "Numero massimo di tappe raggiunto.",
    "routing.error.noLayer": "Il profilo non dichiara alcun livello su cui disegnare il percorso.",
    "routing.error.originDenied": "Posizione negata. Inserisci un punto di partenza.",
    "routing.error.originNoFix":
        "Posizione non ancora nota. Riprova o inserisci un punto di partenza.",
    "routing.error.originUnavailable": "La geolocalizzazione non è disponibile qui.",
    "routing.action.destination": "Vai",
    "routing.action.circuit": "Inizia",
    "routing.circuit.start": "Partenza di {0}",
    "routing.circuit.notFound":
        "Questo percorso non si trova sulla mappa: la navigazione non può iniziare.",
    "routing.circuit.inPieces":
        "Questo percorso è in più parti separate: non può essere seguito da un capo all'altro.",
    "routing.circuit.noGuidance": "La navigazione non è disponibile qui.",
} satisfies Record<string, string>;

export default langTemplateIt;
