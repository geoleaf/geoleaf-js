/*!
 * @geoleaf-plugins/realtime-layer — Portuguese dictionary
 *
 * What the plugin says in Portuguese: features that stop being updated, that leave the map for it, a live
 * feed that no longer answers. Its key set must match the French dictionary exactly — a missing key resolves to
 * nothing and falls back silently.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

// Keys MUST be flat and dotted: `GeoLeaf.I18n.getLabel` indexes the merged table directly and
// never splits on ".". `LangDict` makes a nested key a compile error.
const langTemplatePt: LangDict = {
    "realtime-layer.stale.announce": "{layer}: {count} entidades sem atualização recente",
    "realtime-layer.stale.announce_one": "{layer}: {count} entidade sem atualização recente",
    "realtime-layer.stale.removed": "{layer}: {count} entidades removidas, sem atualização recente",
    "realtime-layer.stale.removed_one":
        "{layer}: {count} entidade removida, sem atualização recente",
    "realtime-layer.outage":
        "{layer}: o fluxo em direto não responde. Os dados mostrados podem estar desatualizados.",
    "realtime-layer.outage.since": "Últimos dados recebidos: {time}.",
};

export default langTemplatePt;
