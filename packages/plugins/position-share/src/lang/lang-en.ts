/*!
 * @geoleaf-plugins/position-share — English dictionary
 *
 * The plugin's user-visible strings in English: the toolbar button, and the badge that stays on
 * screen while a position is being shared. Its key set must match the French dictionary exactly
 * — a test asserts that, because a missing key resolves to nothing and falls back silently.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

// Keys MUST be flat and dotted ("<plugin>.toolbar.button"). `GeoLeaf.I18n.getLabel`
// indexes the merged table directly and never splits on "." — a nested dictionary
// resolves to nothing and silently falls back to French (audit C-5).
// `LangDict` makes a missing, extra or nested key a compile error rather than a
// runtime surprise; keep it.
const langTemplateEn: LangDict = {
    "position-share.menu.panel": "Share my position",
    "position-share.status.emitting": "Sharing my position",
    "position-share.status.stopped": "Position sharing stopped",
    "position-share.error.noGeolocation":
        "Sharing your position needs geolocation, which this application does not have.",
    "position-share.error.modeOff": "Position sharing is switched off by the profile.",
    "position-share.error.noChannel":
        "The real-time channel is not connected: the position cannot be shared.",
    "position-share.error.notConfigured":
        "The position sharing configuration is incomplete: the position cannot be shared.",
    "position-share.error.originRefused":
        "The application does not allow this destination: no position is sent there.",
    "position-share.error.refused": "The server refused the position: sharing has stopped.",
    "position-share.panel.note": "A banner stays on screen while sharing is on.",
};

export default langTemplateEn;
