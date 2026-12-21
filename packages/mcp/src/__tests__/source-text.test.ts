import { describe, expect, it } from "vitest";

import { readSourceText } from "../data/source-text.js";

/** "Pont Roux à Keranvot (n°29)", as a Windows-1252 file holds it. */
const LATIN = Uint8Array.from(Buffer.from("Pont Roux \u00e0 Keranvot (n\u00b029)", "latin1"));

describe("readSourceText", () => {
    it("keeps UTF-8 bytes as they are", () => {
        const bytes = new TextEncoder().encode("Pédestre");
        const read = readSourceText(bytes);
        expect(read).toMatchObject({ text: "Pédestre", encoding: "utf-8" });
        expect(read.bytes).toBe(bytes);
    });

    it("reads bytes that are not UTF-8 as Windows-1252, and gives them back in UTF-8", () => {
        const read = readSourceText(LATIN);
        expect(read.text).toBe("Pont Roux à Keranvot (n°29)");
        expect(read.encoding).toBe("windows-1252");
        expect(new TextDecoder("utf-8", { fatal: true }).decode(read.bytes)).toBe(read.text);
    });

    it("reads the Windows-1252 additions to Latin-1 (œ, the euro sign, typographic quotes)", () => {
        const read = readSourceText(Uint8Array.of(0x9c, 0x80, 0x92));
        expect(read.text).toBe("œ€’");
    });

    it("does not count a character cut at the end of a partial read against UTF-8", () => {
        const whole = new TextEncoder().encode("nom;Pédestre");
        const cut = whole.subarray(0, whole.indexOf(0xc3) + 1);
        expect(readSourceText(cut, true).encoding).toBe("utf-8");
        // Read whole, the same cut bytes are not UTF-8.
        expect(readSourceText(cut).encoding).toBe("windows-1252");
    });
});
