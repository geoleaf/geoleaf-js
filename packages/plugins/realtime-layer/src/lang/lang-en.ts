/*!
 * @geoleaf-plugins/realtime-layer — English dictionary
 *
 * What the plugin says in English: features that stop being updated, that leave the map for it, a live
 * feed that no longer answers. Its key set must match the French dictionary exactly — a missing key resolves to
 * nothing and falls back silently.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

// Keys MUST be flat and dotted: `GeoLeaf.I18n.getLabel` indexes the merged table directly and
// never splits on ".". `LangDict` makes a nested key a compile error.
const langTemplateEn: LangDict = {
    "realtime-layer.stale.announce": "{layer}: {count} features with no recent update",
    "realtime-layer.stale.announce_one": "{layer}: {count} feature with no recent update",
    "realtime-layer.stale.removed": "{layer}: {count} features removed, with no recent update",
    "realtime-layer.stale.removed_one": "{layer}: {count} feature removed, with no recent update",
    "realtime-layer.outage":
        "{layer}: the live feed is not answering. The data shown may be out of date.",
    "realtime-layer.outage.since": "Last data received: {time}.",
};

export default langTemplateEn;
