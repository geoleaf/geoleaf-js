/*!
 * __PLUGIN_PKG__ — English dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * English dictionary for `__PLUGIN_PKG__`.
 *
 * Flat, dotted keys merged into the host's i18n table at registration. It is a data module:
 * no logic lives here. The French table is the model: `LangDict` refuses, at compile time, a
 * language that misses one of its keys or adds one.
 */
import type { LangDict } from "./lang-fr.js";

// Keys MUST be flat and dotted ("<plugin>.toolbar.button"). `GeoLeaf.I18n.getLabel`
// indexes the merged table directly and never splits on "." — a nested dictionary
// resolves to nothing and silently falls back to French (audit C-5).
// `LangDict` makes a missing, extra or nested key a compile error; keep it.
const langTemplateEn: LangDict = {
    "__PLUGIN_NAME__.toolbar.button": "__PLUGIN_NAME__",
};

export default langTemplateEn;
