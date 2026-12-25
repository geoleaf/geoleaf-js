// @vitest-environment node
/*!
 * @geoleaf-plugins/studio — the dictionaries: one wording that is right for every count
 * © 2026 Mattieu Pottier — MIT License
 */
import { describe, expect, it } from "vitest";

import langEn from "../lang/lang-en.js";
import langFr from "../lang/lang-fr.js";

const holes = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("the studio's dictionaries", () => {
    it.each([
        ["fr", langFr],
        ["en", langEn],
    ])("never writes a plural between parentheses (%s)", (_lang, dictionary) => {
        const plurals = Object.entries(dictionary).filter(([, text]) => /\w\(\w{1,3}\)/.test(text));
        expect(plurals).toEqual([]);
    });

    it("say the same things: same keys, same values named", () => {
        expect(Object.keys(langFr).sort()).toEqual(Object.keys(langEn).sort());
        for (const [key, text] of Object.entries(langFr)) {
            expect([key, holes(text)]).toEqual([
                key,
                holes((langEn as Record<string, string>)[key]!),
            ]);
        }
    });

    it("has a sentence for every code file-import can give", async () => {
        const path = new URL("../../../file-import/src/converters/issues.ts", import.meta.url);
        const { readFile } = await import("node:fs/promises");
        const source = await readFile(path, "utf8");
        const table = source.slice(source.indexOf("SENTENCES = {"), source.indexOf("} as const"));
        const codes = [...table.matchAll(/^ {4}(\w+):/gm)].map((m) => m[1]);
        expect(codes.length).toBeGreaterThan(20);
        for (const code of codes) expect(langFr).toHaveProperty([`studio.convert.${code}`]);
    });
});
