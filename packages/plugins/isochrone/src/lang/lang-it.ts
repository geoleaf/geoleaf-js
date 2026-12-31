/*!
 * @geoleaf-plugins/isochrone — Italian dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Italian dictionary for `@geoleaf-plugins/isochrone`.
 *
 * Flat, dotted keys merged into the host's i18n table at registration. It is a data module:
 * no logic lives here, and every key it declares must exist in the sibling dictionaries —
 * a key present in one language only falls back silently, which reads as a translation bug
 * long after the fact. `{name}` placeholders are filled by the window.
 */
import type { LangDict } from "./lang-fr.js";

// Keys MUST be flat and dotted ("<plugin>.toolbar.button"). `GeoLeaf.I18n.getLabel`
// indexes the merged table directly and never splits on "." — a nested dictionary
// resolves to nothing and silently falls back to French.
// `LangDict` makes a missing, extra or nested key a compile error rather than a
// runtime surprise; keep it.
const langTemplateIt: LangDict = {
    "isochrone.toolbar.button": "Isocrone",
    "isochrone.form.minutes": "{minutes} min",
    "isochrone.form.durations": "Durate",
    "isochrone.form.pick": "Posiziona il punto",
    "isochrone.form.pickPrompt": "Origine delle zone",
    "isochrone.form.myPosition": "La mia posizione",
    "isochrone.origin.label": "Punto di partenza",
    "isochrone.status.computing": "Calcolo in corso…",
    "isochrone.status.locating": "Ricerca della posizione…",
    "isochrone.status.picking": "Clicca sulla mappa",
    "isochrone.status.pickingPointer": "Indica il punto",
    "isochrone.status.done": "Zone aggiunte: {count}",
    "isochrone.status.cancelled": "Calcolo annullato",
    "isochrone.status.cleared": "Tutte le zone sono state rimosse",
    "isochrone.list.label": "Zone visualizzate",
    "isochrone.list.empty": "Nessuna zona visualizzata",
    "isochrone.list.clear": "Rimuovi tutto",
    "isochrone.list.row": "{minutes} min · {mode}",
    "isochrone.list.zone": "Zona a {minutes} min",
    "isochrone.list.color": "Colore — {row}",
    "isochrone.list.opacity": "Trasparenza — {row}",
    "isochrone.list.hide": "Nascondi — {row}",
    "isochrone.list.up": "Sposta su — {row}",
    "isochrone.list.down": "Sposta giù — {row}",
    "isochrone.list.remove": "Rimuovi — {row}",
    "isochrone.list.moved": "{row}: posizione {rank} di {count}",
    "isochrone.error.httpCode":
        "Il motore ha rifiutato la richiesta (stato {status}, codice {code})",
    "isochrone.error.malformed": "La risposta del motore è illeggibile",
    "isochrone.error.unsupportedMode": "Questo servizio non calcola questa modalità di spostamento",
    "isochrone.error.noMap": "Nessuna mappa è visualizzata",
    "isochrone.error.busy": "Un calcolo è già in corso",
    "isochrone.error.tooLong": "Durata limitata a {limit} minuti da questo motore",
    "isochrone.error.tooLong_one": "Durata limitata a 1 minuto da questo motore",
    "isochrone.error.capReached": "Limite di {limit} livelli raggiunto",
    "isochrone.error.capReached_one": "Limite di 1 livello raggiunto",
    "isochrone.error.invalid":
        "La richiesta è illeggibile: verifica il punto, la modalità e le durate",
    "isochrone.error.noDuration": "Scegli almeno una durata",
    "isochrone.error.noPosition": "Posizione non disponibile — GPS negato, assente o troppo lento",
};

export default langTemplateIt;
