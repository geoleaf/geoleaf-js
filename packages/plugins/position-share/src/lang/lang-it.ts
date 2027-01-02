/*!
 * @geoleaf-plugins/position-share — Italian dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Italian dictionary for `@geoleaf-plugins/position-share`.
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
    "position-share.menu.panel": "Condividi la mia posizione",
    "position-share.status.emitting": "Condivisione della mia posizione",
    "position-share.status.stopped": "Condivisione della posizione interrotta",
    "position-share.error.noGeolocation":
        "Condividere la posizione richiede la geolocalizzazione, che questa applicazione non ha.",
    "position-share.error.modeOff": "La condivisione della posizione è disattivata dal profilo.",
    "position-share.error.noChannel":
        "Il canale in tempo reale non è connesso: la posizione non può essere condivisa.",
    "position-share.error.notConfigured":
        "La configurazione della condivisione della posizione è incompleta: la posizione non può essere condivisa.",
    "position-share.error.originRefused":
        "L'applicazione non autorizza questa destinazione: non viene inviata alcuna posizione.",
    "position-share.error.refused":
        "Il server ha rifiutato la posizione: la condivisione è interrotta.",
    "position-share.panel.note": "Un avviso resta visibile finché la condivisione è attiva.",
};

export default langTemplateIt;
