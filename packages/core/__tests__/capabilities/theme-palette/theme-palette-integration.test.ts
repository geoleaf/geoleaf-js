/**
 * Integration tests — theme-palette wiring (S3).
 *
 * The most important point is the LAST: the palette blocks must really exist
 * in the shipped source sheet. The CDC's risk no. 1 — an attribute set in JS
 * the CSS does not follow gives a button that "works" and a screen that does
 * not change, all unit tests green.
 */

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const { FULL } = await import("../../../src/presets/manifest.full.ts");
const { THEME_PALETTE_INSTALLER } =
    await import("../../../src/capabilities/theme-palette/install.ts");
const { getPalettes } = await import("../../../src/capabilities/theme-palette/config.ts");
const { ThemePaletteModule } = await import("../../../src/capabilities/theme-palette/module.ts");

/** Narrow a value the test relies on; throws, like the untyped access it replaces. */
function must<T>(value: T | null | undefined, what: string): T {
    if (value == null) throw new Error(`missing: ${what}`);
    return value;
}

// `import.meta.dirname`, not `fileURLToPath(import.meta.url)`: under
// happy-dom `import.meta.url` is not a `file:` URL and the conversion throws
// (same idiom as `__tests__/capabilities/scaffold-taxonomy.test.ts`).
const CAPABILITY_DIR = resolve(import.meta.dirname, "../../../src/capabilities/theme-palette");

describe("preset manifest wiring", () => {
    it("ships the theme-palette installer", () => {
        expect(FULL.capabilities).toContain(THEME_PALETTE_INSTALLER);
    });

    it("est APPENDU après les capacités préexistantes", () => {
        const ids = FULL.capabilities.map((c) => c.declaration.id);
        expect(ids.indexOf("theme-palette")).toBeGreaterThan(ids.indexOf("vector-tiles"));
    });

    it("mounts GeoLeaf.ThemePalette through registerGlobals", () => {
        const gl: { ThemePalette?: Record<string, unknown> } = {};
        THEME_PALETTE_INSTALLER.registerGlobals(gl);
        expect(typeof must(gl.ThemePalette, "ThemePalette").list).toBe("function");
        expect(typeof must(gl.ThemePalette, "ThemePalette").get).toBe("function");
        expect(typeof must(gl.ThemePalette, "ThemePalette").set).toBe("function");
        expect(typeof must(gl.ThemePalette, "ThemePalette").isEnabled).toBe("function");
        expect(typeof must(gl.ThemePalette, "ThemePalette").getConfig).toBe("function");
    });

    it("builds a module declaring the geojson dependency", () => {
        const mod = must(THEME_PALETTE_INSTALLER.createModule, "createModule")();
        expect(mod).toBeInstanceOf(ThemePaletteModule);
        expect(mod.id).toBe("theme-palette");
        expect(mod.dependencies).toContain("geojson");
    });
});

describe("the palettes' stylesheet", () => {
    const css = readFileSync(join(CAPABILITY_DIR, "css", "theme-palette.css"), "utf-8");
    const palettes = getPalettes().filter(({ id }) => id !== "default");

    // Without it, `applyPalette("green")` would set an attribute nothing styles: the choice would
    // work, the screen would not change, and no DOM test would see it.
    it.each(palettes)("gives $id its two colours, one for each theme", ({ id, swatch }) => {
        const block = css.split(`:root[data-gl-palette="${id}"] {`)[1]?.split("}")[0] ?? "";
        expect(block).toContain(`--gl-palette-light: ${swatch};`);
        expect(block).toMatch(/--gl-palette-dark: #[0-9a-f]{6};/);
        expect(block.match(/--/g)).toHaveLength(2);
    });

    it("styles no page outside a palette, and wins over the theme by its layer", () => {
        const rules = css.replace(/\/\*[^]*?\*\//g, "");
        const selectors = rules.match(/^\s*[^\s/@}][^{;]*\{/gm) ?? [];
        expect(selectors).toHaveLength(palettes.length);
        for (const selector of selectors) expect(selector).toContain(":root[data-gl-palette=");
        expect(css).toContain("@layer gl.capabilities {");
    });

    it("l'installer tire la feuille dans le graphe JS (tree-shaking)", () => {
        const src = readFileSync(join(CAPABILITY_DIR, "install.ts"), "utf-8");
        expect(src).toContain('import "./css/theme-palette.css"');
    });
});
