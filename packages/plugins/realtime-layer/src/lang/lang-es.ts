/*!
 * @geoleaf-plugins/realtime-layer — Spanish dictionary
 *
 * What the plugin says in Spanish: features that stop being updated, that leave the map for it, a live
 * feed that no longer answers. Its key set must match the French dictionary exactly — a missing key resolves to
 * nothing and falls back silently.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

// Keys MUST be flat and dotted: `GeoLeaf.I18n.getLabel` indexes the merged table directly and
// never splits on ".". `LangDict` makes a nested key a compile error.
const langTemplateEs: LangDict = {
    "realtime-layer.stale.announce": "{layer}: {count} entidades sin actualización reciente",
    "realtime-layer.stale.announce_one": "{layer}: {count} entidad sin actualización reciente",
    "realtime-layer.stale.removed":
        "{layer}: {count} entidades retiradas, sin actualización reciente",
    "realtime-layer.stale.removed_one":
        "{layer}: {count} entidad retirada, sin actualización reciente",
    "realtime-layer.outage":
        "{layer}: el flujo en directo no responde. Los datos mostrados pueden no estar al día.",
    "realtime-layer.outage.since": "Últimos datos recibidos: {time}.",
};

export default langTemplateEs;
