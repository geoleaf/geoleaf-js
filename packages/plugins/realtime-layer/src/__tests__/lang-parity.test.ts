/*!
 * @geoleaf-plugins/realtime-layer — dictionary parity
 * © 2026 Mattieu Pottier — MIT License
 *
 * The six dictionaries declare the same keys, none of them empty. A key added to one locale
 * and forgotten in another is not an error anywhere: the label falls back to French, or to
 * the raw key, and only a reader of the missed language sees it. Same suite as measure's.
 */
import { describe, it, expect } from "vitest";
import lang_fr from "../lang/lang-fr.js";
import lang_en from "../lang/lang-en.js";
import lang_de from "../lang/lang-de.js";
import lang_es from "../lang/lang-es.js";
import lang_it from "../lang/lang-it.js";
import lang_pt from "../lang/lang-pt.js";

/** FR is the reference: it is the fallback dictionary. */
const REFERENCE: Record<string, string> = lang_fr;

const OTHERS: Record<string, Record<string, string>> = {
    en: lang_en,
    de: lang_de,
    es: lang_es,
    it: lang_it,
    pt: lang_pt,
};

describe("realtime-layer dictionaries", () => {
    it.each(Object.keys(OTHERS))("%s declares exactly the same keys as fr", (locale) => {
        expect(Object.keys(OTHERS[locale]!).sort()).toEqual(Object.keys(REFERENCE).sort());
    });

    it.each(["fr", ...Object.keys(OTHERS)])("%s leaves no value empty", (locale) => {
        const dict = locale === "fr" ? REFERENCE : OTHERS[locale]!;
        const empty = Object.entries(dict)
            .filter(([, value]) => value.trim() === "")
            .map(([key]) => key);
        expect(empty).toEqual([]);
    });
});
