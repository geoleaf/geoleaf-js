/*!
 * @geoleaf-plugins/elevation-profile — Language files
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The language files of the plugin, one `import()` each: the build writes one file per language, and
 * the page downloads the one it displays. Never import a `lang-<code>.ts` statically from the
 * product code.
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
