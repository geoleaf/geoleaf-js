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
import type { LangDict } from "./lang-fr.js";

// Keys MUST be flat and dotted: `GeoLeaf.I18n.getLabel` indexes the merged table directly
// and never splits on ".". `LangDict` makes a missing, extra or nested key a
// compile error rather than a silent fallback to French; keep it.
const langTemplateIt: LangDict = {
    "routing.toolbar.button": "Percorso",
    "routing.add.field": "Indirizzo o coordinate (lat, lon)",
    "routing.add.picking": "Termina",
    "routing.add.hint":
        "Fai clic sulla mappa per aggiungere tappe. La prima è la partenza, l'ultima l'arrivo.",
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
    "routing.panel.exportGpx": "Esporta in GPX",
    "routing.panel.empty": "Ancora nessuna tappa. Aggiungi una partenza e una destinazione.",
    "routing.step.origin": "Partenza",
    "routing.step.destination": "Destinazione",
    "routing.step.moveUp": "Sposta su «{name}»",
    "routing.step.moveDown": "Sposta giù «{name}»",
    "routing.step.remove": "Rimuovi «{name}»",
    "routing.steps.label": "Tappe dell'itinerario",
    "routing.step.moved": "«{name}», posizione {rank} di {count}",
    "routing.mode.hike": "Escursionismo",
    "routing.leg.straight": "in linea retta",
    "routing.straight.leg":
        "Nessun percorso trovato: i due punti sono stati collegati direttamente.",
    "routing.straight.gap":
        "La rete finisce prima di una tappa: il tratto mancante è tracciato in linea retta.",
    "routing.origin.off":
        "GPS non attivo: tocchi «La tua posizione» o scelga un punto di partenza.",
    "routing.step.missing": "Da definire",
    "routing.origin.you": "La tua posizione",
    "routing.error.malformed": "Il servizio ha risposto in modo illeggibile.",
    "routing.error.noRoute": "Nessun percorso tra questi punti.",
    "routing.error.outOfReach": "Tragitto troppo lungo o fuori dalla zona coperta dal servizio.",
    "routing.error.unsupportedMode": "Questo servizio non calcola questa modalità di spostamento.",
    "routing.error.capReached": "Numero massimo di tappe raggiunto.",
    "routing.error.noLayer": "Il profilo non dichiara alcun livello su cui disegnare il percorso.",
    "routing.error.originDenied": "Posizione negata. Inserisci un punto di partenza.",
    "routing.error.originNoFix":
        "Posizione non ancora nota. Riprova o inserisci un punto di partenza.",
    "routing.error.originUnavailable": "La geolocalizzazione non è disponibile qui.",
    "routing.action.destination": "Vai",
    "routing.action.circuit": "Segui il tracciato",
    "routing.action.gpx": "GPX",
    "routing.gpx.noAltitude": "File salvato senza tutte le altitudini.",
    "routing.gpx.notFound": "Questo percorso non si trova sulla mappa: non può essere esportato.",
    "routing.gpx.failed":
        "Impossibile caricare l'esportazione. Controlla la connessione e riprova.",
    "routing.circuit.start": "Partenza di {0}",
    "routing.circuit.notFound":
        "Questo percorso non si trova sulla mappa: la navigazione non può iniziare.",
    "routing.circuit.inPieces":
        "Questo percorso è in più parti separate: non può essere seguito da un capo all'altro.",
    "routing.circuit.noGuidance": "La navigazione non è disponibile qui.",
};

export default langTemplateIt;
