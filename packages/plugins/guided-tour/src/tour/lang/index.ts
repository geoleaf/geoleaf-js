/*!
 * @geoleaf-plugins/guided-tour — Language files of the tour itself
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What the windows and the bubble say, one file per language, fetched with the tour. The words the
 * menu needs at every start are in `src/lang/`.
 */

/** Language code → its file. */
export const LANGS = {
    fr: () => import("./lang-fr.js"),
    en: () => import("./lang-en.js"),
    es: () => import("./lang-es.js"),
    pt: () => import("./lang-pt.js"),
    it: () => import("./lang-it.js"),
    de: () => import("./lang-de.js"),
};
