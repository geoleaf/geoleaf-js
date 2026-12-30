/*!
 * @geoleaf-plugins/elevation-profile — Italian dictionary
 *
 * The panel's strings in Italian, registered when the panel is fetched.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

// Keys are flat and dotted: `getLabel` never splits on ".".
const panelIt: LangDict = {
    // The menu, the button, and what is said when the panel cannot be fetched
    "elevation-profile.menu.panel": "Profilo altimetrico",
    "elevation-profile.action.unavailable":
        "Impossibile caricare il profilo. Controlli la connessione e riprovi.",

    // The panel
    "elevation-profile.panel.hint":
        "Apri la scheda di un percorso, poi chiedi il suo profilo altimetrico.",
    "elevation-profile.figure.distance": "Distanza",
    "elevation-profile.figure.ascent": "Salita",
    "elevation-profile.figure.descent": "Discesa",
    "elevation-profile.figure.lowest": "Punto più basso",
    "elevation-profile.figure.highest": "Punto più alto",
    "elevation-profile.figure.walking": "Tempo a piedi",
    "elevation-profile.chart.end": "Arrivo",
    "elevation-profile.cursor.label": "Posizione sul tracciato",
    "elevation-profile.cursor.value": "{0} dalla partenza, altitudine {1}, pendenza {2}",
    "elevation-profile.key.title": "Pendenza",
    "elevation-profile.key.between": "{0}–{1} %",
    "elevation-profile.key.over": "> {0} %",
    "elevation-profile.credits": "Altitudini:",
    "elevation-profile.retry": "Riprova",
    "elevation-profile.state.loading": "Calcolo del profilo…",
    "elevation-profile.state.ready": "Profilo visualizzato: {0}, {1} di salita, {2} di discesa.",
    "elevation-profile.refusal.notFound":
        "Questo tracciato non si trova sulla mappa: il suo profilo non può essere calcolato.",
    "elevation-profile.refusal.notALine": "Questo elemento non è un tracciato: non ha un profilo.",
    "elevation-profile.refusal.inPieces":
        "Questo tracciato è in più parti separate: il suo profilo non può essere disegnato da un capo all'altro.",
    "elevation-profile.refusal.tooLong":
        "Questo tracciato è troppo lungo per calcolarne qui il profilo.",
    "elevation-profile.refusal.unreachable":
        "Impossibile leggere le altitudini. Controlli la connessione e riprovi.",
    "elevation-profile.refusal.offline":
        "Profilo non disponibile offline: non è stato salvato durante una preparazione offline.",
    "elevation-profile.refusal.noElevation":
        "Nessun dato di altitudine disponibile per questo tracciato.",
    "elevation-profile.refusal.disabled": "Il profilo altimetrico è disattivato su questa mappa.",
    "elevation-profile.kept.all": "Profili altimetrici salvati: {0}.",
    "elevation-profile.kept.some": "Profili altimetrici salvati: {0} di {1}.",
};

export default panelIt;
