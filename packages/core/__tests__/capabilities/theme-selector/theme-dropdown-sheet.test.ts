/**
 * The secondary theme dropdown is legible in the dark theme, under WebKit too.
 *
 * 🛑 A native `<select>` with a transparent background kept WebKit's native light rendering in the
 * dark theme: white, its grey text unreadable (Chromium drew it dark). The layer manager's style
 * select already carries the answer — no native appearance, a drawn arrow, the theme's
 * `color-scheme` — and the dropdown takes it. Read off the sheet, where it lives: no DOM under
 * test renders a native control.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(
    resolve(import.meta.dirname, "../../../src/capabilities/theme-selector/css/theme-selector.css"),
    "utf8"
);

/** The first rule block whose selector is exactly `selector`. */
function block(selector: string): string {
    const at = css.indexOf(`${selector} {`);
    return at < 0 ? "" : css.slice(at, css.indexOf("}", at));
}

describe("menu secondaire des thèmes — lisible en sombre", () => {
    it("ne garde pas l'apparence native, et suit le schéma de couleurs du thème", () => {
        const rule = block(".gl-theme-dropdown");
        expect(rule, "règle introuvable").not.toBe("");
        expect(rule).toMatch(/(^|\s)appearance:\s*none/);
        expect(rule).toMatch(/-webkit-appearance:\s*none/);
        expect(rule).toMatch(/color-scheme:\s*var\(--gl-color-scheme/);
    });
});
