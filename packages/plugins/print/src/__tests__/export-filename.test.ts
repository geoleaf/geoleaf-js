/*!
 * @geoleaf-plugins/print — The name of the downloaded file
 *
 * A title is a sentence: the file keeps it readable, and gives up only what one of the three
 * desktop systems refuses in a name.
 */
import { describe, it, expect } from "vitest";
import { exportFilename } from "../export-filename.js";

describe("exportFilename", () => {
    it.each([
        // Both came out with every space, colon and apostrophe turned into an underscore.
        ["Guyane : l'Amazonie française", "Guyane - l'Amazonie française"],
        ["La Réunion : une île verticale", "La Réunion - une île verticale"],
        ["Plan 1:25 000 (nord/sud)", "Plan 1-25 000 (nord-sud)"],
        ['Le "vieux" port ?', "Le vieux port"],
        ["Карта города", "Карта города"],
        ["地図", "地図"],
        ["Crête – été 2026", "Crête – été 2026"],
    ])("%s → %s", (title, name) => {
        expect(exportFilename(title, "pdf")).toBe(`${name}.pdf`);
    });

    it("holds none of the characters Windows, macOS or Linux refuse", () => {
        const name = exportFilename('a<b>c:d"e/f\\g|h?i*j\u0000k\u202el\nm', "jpg");
        // eslint-disable-next-line no-control-regex
        expect(name).not.toMatch(/[<>:"/\\|?*\u0000-\u001f\u202e]/);
        expect(name).toMatch(/^a.*m\.jpg$/);
    });

    it.each(["", "   ", "...", "///", "???", " . "])("names a title that says nothing: %j", (t) => {
        expect(exportFilename(t, "pdf")).toBe("carte.pdf");
    });

    it.each(["CON", "nul", "Com1", "LPT9", "aux.plan"])(
        "moves away from the device names Windows keeps for itself: %s",
        (title) => {
            expect(exportFilename(title, "pdf")).toMatch(/^(con|nul|com1|lpt9|aux)_/i);
        }
    );

    it("is hidden on no system, and never climbs a folder", () => {
        expect(exportFilename("../../etc/plan", "pdf")).toBe("etc-plan.pdf");
        expect(exportFilename(".plan", "pdf")).toBe("plan.pdf");
    });

    // 255 bytes is the longest name ext4 holds.
    it.each(["a", "é", "地", "🗺️"])("keeps a long title under what a disk holds: %s", (c) => {
        const name = exportFilename(c.repeat(300), "pdf");
        expect(new TextEncoder().encode(name).length).toBeLessThanOrEqual(255);
        expect(name).not.toMatch(/\p{Cs}/u);
    });
});
