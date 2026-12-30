/*!
 * @geoleaf/field-renderer — the six languages, embedded
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Side effect: fills the built-in catalogue with the six languages.
 *
 * Imported by the published entry (`index.ts`) and by nothing else. The library works without a
 * GeoLeaf host, so its words cannot depend on one to be downloaded.
 *
 * @sideEffectGraft packages/libs/field-renderer/src/index.ts
 */
import { provideLang } from "./index.js";
import fr from "./lang-fr.js";
import en from "./lang-en.js";
import es from "./lang-es.js";
import de from "./lang-de.js";
import it from "./lang-it.js";
import pt from "./lang-pt.js";

for (const [lang, dict] of Object.entries({ fr, en, es, de, it, pt })) provideLang(lang, dict);
