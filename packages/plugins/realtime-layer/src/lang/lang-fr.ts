/*!
 * @geoleaf-plugins/realtime-layer — French dictionary
 *
 * The plugin's spoken strings in French: what a screen reader is told when features stop being
 * updated. Its key set must match the French dictionary exactly — a missing key resolves to
 * nothing and falls back silently.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

// Keys MUST be flat and dotted: `GeoLeaf.I18n.getLabel` indexes the merged table directly and
// never splits on ".". `satisfies Record<string, string>` makes a nested key a compile error.
const langTemplateFr = {
    "realtime-layer.stale.announce": "{layer} : {count} entité(s) sans mise à jour récente",
} satisfies Record<string, string>;

export default langTemplateFr;
