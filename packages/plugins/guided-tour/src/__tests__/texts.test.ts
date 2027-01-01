/**
 * The texts of the sub-tutorials: each step has its own in every language delivered, they stay short
 * enough to be read on a phone, and no table carries a text no step shows.
 */
import { describe, expect, it } from "vitest";
import { PARTS } from "../parts/index.js";
import { CHAPTERS } from "../tour/model.js";
import words from "../tour/lang/lang-fr.js";

/** A step is read standing up: past this, it is two steps. */
const TITLE_MAX = 45;
const TEXT_MAX = 200;

describe.each(PARTS.map((part) => [part.id, part] as const))("%s", (_id, part) => {
    it.each(Object.entries(part.langs ?? {}))("in %s", async (code, load) => {
        const table = (await load()).default as Record<string, string>;
        const expected = part.steps.flatMap(({ id }) =>
            ["title", "text"].map((kind) => `guided-tour.${part.id}.${id}.${kind}`)
        );
        expect(Object.keys(table).sort()).toEqual(expected.sort());
        for (const [key, text] of Object.entries(table)) {
            expect(text.length, `${code} ${key}`).toBeLessThanOrEqual(
                key.endsWith(".title") ? TITLE_MAX : TEXT_MAX
            );
        }
    });
});

it("names every chapter", () => {
    const names = Object.keys(words).filter((key) => key.startsWith("guided-tour.chapter."));
    expect(names.map((key) => key.slice("guided-tour.chapter.".length))).toEqual([...CHAPTERS]);
});
