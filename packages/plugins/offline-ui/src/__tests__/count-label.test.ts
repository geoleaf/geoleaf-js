/**
 * A count agrees with its noun — at zero, one and two, in the six languages.
 */
import { afterEach, describe, expect, test, vi } from "vitest";

import { counted } from "../utils/count-label.js";
import L_de from "../lang/lang-de.js";
import L_en from "../lang/lang-en.js";
import L_es from "../lang/lang-es.js";
import L_fr from "../lang/lang-fr.js";
import L_it from "../lang/lang-it.js";
import L_pt from "../lang/lang-pt.js";

const LANGUAGES: Record<string, Record<string, string>> = {
    de: L_de,
    en: L_en,
    es: L_es,
    fr: L_fr,
    it: L_it,
    pt: L_pt,
};

function speak(dict: Record<string, string>): void {
    vi.stubGlobal("GeoLeaf", { I18n: { getLabel: (key: string) => dict[key] ?? key } });
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("counted", () => {
    test("🛑 one is said in the singular, zero and two in the plural", () => {
        speak(L_fr);
        const said = [0, 1, 2].map((n) => counted("storage.quarantine.requeued", n));
        expect(said).toEqual([
            "0 saisies remises en file",
            "1 saisie remise en file",
            "2 saisies remises en file",
        ]);
    });

    test("a label without a singular keeps its only form", () => {
        speak({ "x.y": "{0} blockiert" });
        expect(counted("x.y", 1)).toBe("1 blockiert");
    });

    test("a missing key still says the count", () => {
        speak({});
        expect(counted("x.y", 1)).toBe("x.y : 1");
    });
});

describe.each(Object.entries(LANGUAGES))("the catalogue in %s", (_code, dict) => {
    test("🛑 no label hedges its plural: « (s) », « /i »", () => {
        const hedged = Object.entries(dict)
            .filter(([, label]) => /\p{L}\((?!m\))\p{L}{1,3}\)|\p{L}\/[aei]\b/u.test(label))
            .map(([key, label]) => `${key}: ${label}`);
        expect(hedged).toEqual([]);
    });
});
