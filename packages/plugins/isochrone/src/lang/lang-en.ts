/*!
 * @geoleaf-plugins/isochrone — English dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * English dictionary for `@geoleaf-plugins/isochrone`.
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
const langTemplateEn: LangDict = {
    "isochrone.toolbar.button": "Isochrones",
    "isochrone.form.minutes": "{minutes} min",
    "isochrone.form.durations": "Durations",
    "isochrone.form.pick": "Place the point",
    "isochrone.form.pickPrompt": "Origin of the zones",
    "isochrone.form.myPosition": "My position",
    "isochrone.origin.label": "Starting point",
    "isochrone.status.computing": "Computing…",
    "isochrone.status.locating": "Finding your position…",
    "isochrone.status.picking": "Click on the map",
    "isochrone.status.pickingPointer": "Give the point",
    "isochrone.status.done": "Zones added: {count}",
    "isochrone.status.cancelled": "Computation cancelled",
    "isochrone.status.cleared": "All zones removed",
    "isochrone.list.label": "Zones displayed",
    "isochrone.list.empty": "No zone displayed",
    "isochrone.list.clear": "Remove all",
    "isochrone.list.row": "{minutes} min · {mode}",
    "isochrone.list.zone": "{minutes} min zone",
    "isochrone.list.color": "Colour — {row}",
    "isochrone.list.opacity": "Opacity — {row}",
    "isochrone.list.hide": "Hide — {row}",
    "isochrone.list.up": "Move up — {row}",
    "isochrone.list.down": "Move down — {row}",
    "isochrone.list.remove": "Remove — {row}",
    "isochrone.list.moved": "{row}: rank {rank} of {count}",
    "isochrone.error.httpCode": "The engine refused the request (status {status}, code {code})",
    "isochrone.error.malformed": "The engine's answer cannot be read",
    "isochrone.error.unsupportedMode": "This service does not cover this travel mode",
    "isochrone.error.noMap": "No map is displayed",
    "isochrone.error.busy": "A computation is already running",
    "isochrone.error.tooLong": "Duration limited to {limit} minutes by this engine",
    "isochrone.error.tooLong_one": "Duration limited to 1 minute by this engine",
    "isochrone.error.capReached": "Limit of {limit} layers reached",
    "isochrone.error.capReached_one": "Limit of 1 layer reached",
    "isochrone.error.invalid":
        "The request cannot be read: check the point, the mode and the durations",
    "isochrone.error.noDuration": "Choose at least one duration",
    "isochrone.error.noPosition": "Position unavailable — GPS refused, missing or too slow",
};

export default langTemplateEn;
