/**
 * The footer mention speaks ONE language, and the demonstration config lets it.
 *
 * 🛑 It read « Propulsé par © GeoLeaf with MapLibre »: French with an English word, in five
 * dictionaries out of six. And the shipped configuration fixed its text in French
 * (`modules.branding.text`), which overrides the translation: the mention stayed French under an
 * English interface.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import langDe from "../../../src/lang/lang-de.js";
import langEs from "../../../src/lang/lang-es.js";
import langFr from "../../../src/lang/lang-fr.js";
import langIt from "../../../src/lang/lang-it.js";
import langPt from "../../../src/lang/lang-pt.js";

const KEY = "ui.branding.default_text";

describe("mention de pied — une seule langue", () => {
    it.each([
        ["fr", langFr],
        ["de", langDe],
        ["es", langEs],
        ["it", langIt],
        ["pt", langPt],
    ])("%s does not carry the English « with »", (_lang, dict) => {
        const text = (dict as Record<string, string>)[KEY];
        expect(text).toBeTruthy();
        expect(text).not.toMatch(/\bwith\b/);
    });

    it("the shipped configuration does not fix the text over the translation", () => {
        const config = JSON.parse(
            readFileSync(
                resolve(import.meta.dirname, "../../../../../profiles/geoleaf.config.json"),
                "utf8"
            )
        ) as { modules?: { branding?: { text?: unknown } } };
        expect(config.modules?.branding).toBeDefined();
        expect(config.modules?.branding).not.toHaveProperty("text");
    });
});
