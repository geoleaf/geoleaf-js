/*!
 * @geoleaf-plugins/realtime-layer — Italian dictionary
 *
 * What the plugin says in Italian: features that stop being updated, that leave the map for it, a live
 * feed that no longer answers. Its key set must match the French dictionary exactly — a missing key resolves to
 * nothing and falls back silently.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

// Keys MUST be flat and dotted: `GeoLeaf.I18n.getLabel` indexes the merged table directly and
// never splits on ".". `LangDict` makes a nested key a compile error.
const langTemplateIt: LangDict = {
    "realtime-layer.stale.announce": "{layer}: {count} entità senza aggiornamento recente",
    "realtime-layer.stale.announce_one": "{layer}: {count} entità senza aggiornamento recente",
    "realtime-layer.stale.removed": "{layer}: {count} entità rimosse, senza aggiornamento recente",
    "realtime-layer.stale.removed_one":
        "{layer}: {count} entità rimossa, senza aggiornamento recente",
    "realtime-layer.outage":
        "{layer}: il flusso in diretta non risponde. I dati mostrati possono non essere aggiornati.",
    "realtime-layer.outage.since": "Ultimi dati ricevuti: {time}.",
};

export default langTemplateIt;
