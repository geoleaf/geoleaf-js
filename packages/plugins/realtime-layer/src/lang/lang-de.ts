/*!
 * @geoleaf-plugins/realtime-layer — German dictionary
 *
 * What the plugin says in German: features that stop being updated, that leave the map for it, a live
 * feed that no longer answers. Its key set must match the French dictionary exactly — a missing key resolves to
 * nothing and falls back silently.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

// Keys MUST be flat and dotted: `GeoLeaf.I18n.getLabel` indexes the merged table directly and
// never splits on ".". `LangDict` makes a nested key a compile error.
const langTemplateDe: LangDict = {
    "realtime-layer.stale.announce": "{layer}: {count} Objekte ohne aktuelle Aktualisierung",
    "realtime-layer.stale.announce_one": "{layer}: {count} Objekt ohne aktuelle Aktualisierung",
    "realtime-layer.stale.removed":
        "{layer}: {count} Objekte entfernt, ohne aktuelle Aktualisierung",
    "realtime-layer.stale.removed_one":
        "{layer}: {count} Objekt entfernt, ohne aktuelle Aktualisierung",
    "realtime-layer.outage":
        "{layer}: Der Live-Datenstrom antwortet nicht. Die angezeigten Daten können veraltet sein.",
    "realtime-layer.outage.since": "Letzte Daten empfangen: {time}.",
};

export default langTemplateDe;
