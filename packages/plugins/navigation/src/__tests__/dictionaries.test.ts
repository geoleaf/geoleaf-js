/**
 * @geoleaf-plugins/navigation — i18n dictionary shape
 *
 * The two dictionaries must declare the SAME key set. A key present on one side only does not
 * fail: `GeoLeaf.I18n.getLabel` indexes the merged table and silently falls back, so the string
 * renders in the other language and nobody notices until a user does.
 *
 * The keys must also be FLAT and dotted. `getLabel` never splits on ".", so a nested dictionary
 * resolves to nothing — that is audit C-5, and it is the reason the source files carry a
 * `satisfies Record<string, string>` that this test would not catch on its own.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import fr from "../lang/lang-fr.js";
import en from "../lang/lang-en.js";

describe("@geoleaf-plugins/navigation — dictionaries", () => {
    it("is not measuring an empty corpus", () => {
        // Both files could export `{}` and every assertion below would pass.
        expect(Object.keys(fr).length).toBeGreaterThan(0);
    });

    it("declares the same key set in both languages", () => {
        expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
    });

    it("carries only flat, dotted keys prefixed by the plugin id", () => {
        for (const k of Object.keys(fr)) {
            expect(k.startsWith("navigation.")).toBe(true);
            expect(typeof (fr as Record<string, unknown>)[k]).toBe("string");
            expect(typeof (en as Record<string, unknown>)[k]).toBe("string");
        }
    });
});

// 🛑 Only French and English existed: under Spanish, German, Italian or Portuguese the plugin's
// labels fell back to French ("Itinéraire" in a German interface). The six languages of the core,
// each registered by the entry, each with the French key set and placeholders. Read through the
// file system first, so a missing dictionary reddens a case instead of failing the suite's load.
describe("@geoleaf-plugins/navigation — the six languages", () => {
    const SRC = path.resolve(import.meta.dirname, "..");
    const LANGS = ["fr", "en", "es", "de", "it", "pt"];
    const placeholders = (t: string): string =>
        [...t.matchAll(/\{(\w+)\}/g)]
            .map((m) => m[1])
            .sort()
            .join();

    it.each(LANGS)("ships and registers %s", async (lang) => {
        const file = path.join(SRC, "lang", `lang-${lang}.ts`);
        expect(fs.existsSync(file), `lang-${lang}.ts`).toBe(true);
        const entry = fs.readFileSync(path.join(SRC, "entry.ts"), "utf8");
        expect(entry).toMatch(
            new RegExp(`\\b${lang}:\\s*lang${lang[0]!.toUpperCase()}${lang[1]}\\b`)
        );
        const dict = (
            (await import(`../lang/lang-${lang}.ts`)) as { default: Record<string, string> }
        ).default;
        const french = fr as Record<string, string>;
        expect(Object.keys(dict).sort()).toEqual(Object.keys(french).sort());
        const drift = Object.keys(french).filter(
            (k) => placeholders(dict[k] ?? "") !== placeholders(french[k] ?? "")
        );
        expect(drift).toEqual([]);
        expect(Object.entries(dict).filter(([, v]) => v.trim() === "")).toEqual([]);
    });
});
