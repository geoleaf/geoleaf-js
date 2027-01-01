/*!
 * @geoleaf-plugins/realtime-layer — French dictionary
 *
 * What the plugin says in French: features that stop being updated, that leave the map for it, a live
 * feed that no longer answers. Its key set must match the French dictionary exactly — a missing key resolves to
 * nothing and falls back silently.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

// Keys MUST be flat and dotted: `GeoLeaf.I18n.getLabel` indexes the merged table directly and
// never splits on ".". `LangDict` makes a nested key a compile error.
const langTemplateFr = {
    "realtime-layer.stale.announce": "{layer} : {count} entités sans mise à jour récente",
    "realtime-layer.stale.announce_one": "{layer} : {count} entité sans mise à jour récente",
    "realtime-layer.stale.removed": "{layer} : {count} entités retirées, sans mise à jour récente",
    "realtime-layer.stale.removed_one":
        "{layer} : {count} entité retirée, sans mise à jour récente",
    "realtime-layer.outage":
        "{layer} : le flux en direct ne répond pas. Les données affichées peuvent dater.",
    "realtime-layer.outage.since": "Dernières données reçues : {time}.",
};

/** The table of a language: the keys of the French one, and no other. */
export type LangDict = Record<keyof typeof langTemplateFr, string>;

export default langTemplateFr;
