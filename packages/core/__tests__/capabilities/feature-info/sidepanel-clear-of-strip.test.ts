/**
 * The feature side panel leaves the right-hand tool strip and the basemap credit in view.
 *
 * 🛑 Measured at 1440 px: the panel (z 1040, 420 px from the right edge) covered the tab strip
 * (z 950) and the credit's right end ("© OpenS…"). The rule meant to shift the map left of the
 * panel loses the cascade, and the engine's corners do not move either: MapLibre's sheet is
 * unlayered, so only a layered `!important` reaches them — as the desktop panel's own rules do.
 * Read off the sheet, where it lives.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(
    resolve(
        import.meta.dirname,
        "../../../src/capabilities/feature-info/css/feature-info-sidepanel.css"
    ),
    "utf8"
);

describe("panneau des fiches — la colonne d'outils et le crédit restent visibles", () => {
    it("au bureau, le panneau s'arrête au bord de la colonne d'outils", () => {
        expect(css).toMatch(/body\.gl-right-panel-open \.gl-poi-sidepanel\s*\{[^}]*right:\s*35px/);
    });

    it("les coins de droite du moteur se décalent de la largeur du panneau", () => {
        expect(css).toMatch(
            /body\.gl-poi-sidepanel-open \.maplibregl-ctrl-bottom-right[^{]*\{[^}]*right:\s*calc\(var\(--gl-sidepanel-width\)[^}]*!important/
        );
        // At the desktop, in the kernel's layer — an earlier layer's `!important` wins.
        const kernel = readFileSync(
            resolve(import.meta.dirname, "../../../src/css/geoleaf-desktop-panel.css"),
            "utf8"
        );
        expect(kernel).toMatch(
            /body\.gl-right-panel-open\.gl-poi-sidepanel-open \.maplibregl-ctrl-bottom-right[^{]*\{[^}]*--gl-sidepanel-width[^}]*!important/
        );
    });
});
