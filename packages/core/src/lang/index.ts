/*!
 * GeoLeaf Core — Language files
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Where each language file of the core comes from: one `import()` per language, so the build
 * writes one file per language and a page downloads the one it displays.
 *
 * 🛑 Never import a `lang-<code>.ts` statically from the product code: the file would join the
 * boot bundle, and every page would pay for it whatever its language.
 */
import type { LangLoaders } from "../utils/i18n/lang-store.js";

/** The core's language files, by language code. */
export const CORE_LANGS: LangLoaders = {
    fr: () => import("./lang-fr.js"),
    en: () => import("./lang-en.js"),
    es: () => import("./lang-es.js"),
    pt: () => import("./lang-pt.js"),
    it: () => import("./lang-it.js"),
    de: () => import("./lang-de.js"),
};
