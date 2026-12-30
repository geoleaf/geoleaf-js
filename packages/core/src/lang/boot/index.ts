/*!
 * GeoLeaf Core — Boot sentences
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The sentences a boot may have to say BEFORE its language file is there, in the six languages.
 *
 * Every other label travels in the one file of the language displayed (`lang/index.ts`). These
 * cannot: the screen that says « the device is offline » must not depend on a download. They are
 * the only labels shipped in every language, so this list stays short on purpose.
 */
import type { LangDict } from "../lang-fr.js";
import fr from "./lang-fr.js";
import en from "./lang-en.js";
import es from "./lang-es.js";
import pt from "./lang-pt.js";
import it from "./lang-it.js";
import de from "./lang-de.js";

/** The boot sentences, by language code. */
export const BOOT_SENTENCES: Readonly<Record<string, LangDict>> = { fr, en, es, pt, it, de };
