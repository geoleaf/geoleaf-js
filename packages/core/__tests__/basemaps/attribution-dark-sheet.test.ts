/**
 * The basemap credit follows the dark theme.
 *
 * 🛑 The engine paints its credit box half-white and its links near-black, in a sheet OUTSIDE any
 * cascade layer; GeoLeaf's sheets are layered, so an ordinary declaration of ours loses to the
 * engine's whatever its specificity. In the dark theme the credit stayed a light box on a dark map.
 * Only an `!important` declaration of a layer outranks an unlayered normal one: the dark rules
 * carry it. Read off the sheet, where it lives.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(
    resolve(import.meta.dirname, "../../src/css/geoleaf-baselayers.css"),
    "utf8"
);

describe("crédit du fond en thème sombre", () => {
    it("la boîte prend le fond du thème sombre, et le texte sa couleur", () => {
        const box =
            /body\.gl-theme-dark \.maplibregl-ctrl\.maplibregl-ctrl-attrib\s*\{([^}]*)\}/.exec(css);
        expect(box, "aucune règle sombre pour la boîte").not.toBeNull();
        expect(box![1]).toMatch(/background-color:[^;]*--gl-color-bg-surface[^;]*!important/);
        const text = /body\.gl-theme-dark \.maplibregl-ctrl-attrib a[^{]*\{([^}]*)\}/.exec(css);
        expect(text, "aucune règle sombre pour les liens").not.toBeNull();
        expect(text![1]).toMatch(/color:[^;]*--gl-color-text-main[^;]*!important/);
    });
});
