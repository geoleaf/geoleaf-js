/*!
 * @geoleaf-plugins/realtime-layer — Spanish dictionary
 *
 * The plugin's spoken strings in Spanish: what a screen reader is told when features stop being
 * updated. Its key set must match the French dictionary exactly — a missing key resolves to
 * nothing and falls back silently.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

// Keys MUST be flat and dotted: `GeoLeaf.I18n.getLabel` indexes the merged table directly and
// never splits on ".". `satisfies Record<string, string>` makes a nested key a compile error.
const langTemplateEs = {
    "realtime-layer.stale.announce": "{layer}: {count} entidad(es) sin actualización reciente",
} satisfies Record<string, string>;

export default langTemplateEs;
