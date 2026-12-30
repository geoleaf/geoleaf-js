/**
 * Unit tests — `theme-palette` capability.
 *
 * Insists on the properties the CDC names as load-bearing:
 *   • the palette and the light/dark mode are ORTHOGONAL (independent axes);
 *   • the `default` palette is the ABSENCE of the attribute, not an attribute
 *     worth "default";
 *   • the config `default` applies EVEN when the selector is disabled — the
 *     majority case in production;
 *   • a throwing `localStorage` access breaks nothing.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { CapabilityRegistry } = await import("../../../src/kernel/api/capability-registry.ts");
const { THEME_PALETTE_CAPABILITY } =
    await import("../../../src/capabilities/theme-palette/theme-palette-capability.ts");
const { Config } = await import("../../../src/kernel/config/config-primitives.ts");
const { getThemePaletteConfig, getPalettes } =
    await import("../../../src/capabilities/theme-palette/config.ts");
const { applyPalette, getPalette, resolveInitialPalette, PALETTE_STORAGE_KEY } =
    await import("../../../src/capabilities/theme-palette/palette-engine.ts");

/** Narrow a value the test relies on; throws, like the untyped access it replaces. */
function must<T>(value: T | null | undefined, what: string): T {
    if (value == null) throw new Error(`missing: ${what}`);
    return value;
}

const _originalGet = Config.get;
function stubConfig(cfg: Record<string, unknown>) {
    Config.get = <T>(path: string, def?: T): T => {
        const v = path
            .split(".")
            .reduce<unknown>((o, k) => (o as Record<string, unknown> | null | undefined)?.[k], cfg);
        return (v === undefined ? def : v) as T;
    };
}

beforeEach(() => {
    document.body.innerHTML = "";
    delete document.documentElement.dataset.glPalette;
    localStorage.clear();
    CapabilityRegistry._reset();
});

afterEach(() => {
    vi.restoreAllMocks();
    delete document.documentElement.dataset.glPalette;
    if (_originalGet === undefined) delete (Config as { get?: unknown }).get;
    else Config.get = _originalGet;
});

describe("THEME_PALETTE_CAPABILITY declaration", () => {
    it("has id 'theme-palette' and declares NO gate — `enabled` governs the button only", () => {
        expect(THEME_PALETTE_CAPABILITY.id).toBe("theme-palette");
        // A gate on `modules.theme-palette.enabled` left the module unregistered on `false`,
        // and the configured `default` palette was never applied.
        expect(THEME_PALETTE_CAPABILITY.gate).toBeUndefined();
    });

    it("declares a user-facing default of OFF for the button", () => {
        expect(
            must(must(THEME_PALETTE_CAPABILITY.configSchema, "configSchema").enabled, "enabled")
                .default
        ).toBe(false);
    });
});

describe("config", () => {
    it("ships five palettes by default", () => {
        stubConfig({});
        expect(getPalettes().map((p) => p.id)).toEqual([
            "default",
            "orange",
            "green",
            "blue",
            "violet",
        ]);
        expect(getThemePaletteConfig().enabled).toBe(false);
    });

    it("names them in the language displayed, and leaves the configured names alone", () => {
        const url = window.location.href;
        for (const [lang, green] of [
            ["en", "Green"],
            ["de", "Grün"],
            ["fr", "Vert"],
        ]) {
            window.history.replaceState(null, "", `?lang=${lang}`);
            stubConfig({});
            expect(getPalettes()[2]!.label).toBe(green);
        }
        window.history.replaceState(null, "", url);
        const own = { id: "corp", label: "Maison", swatch: "#123456" };
        stubConfig({ modules: { "theme-palette": { palettes: [own] } } });
        expect(getPalettes()).toEqual([own]);
    });

    it("honours a configured list", () => {
        stubConfig({
            modules: {
                "theme-palette": { palettes: [{ id: "green", label: "V", swatch: "#0f0" }] },
            },
        });
        expect(getPalettes().map((p) => p.id)).toEqual(["green"]);
    });

    it("names a shipped palette listed by its id alone", () => {
        stubConfig({
            modules: { "theme-palette": { palettes: [{ id: "orange" }, { id: "corp" }] } },
        });
        const [orange, corp] = getPalettes();
        expect(orange).toMatchObject({ id: "orange", swatch: "#c2410c" });
        expect(orange?.label).not.toBe("orange");
        expect(corp).toEqual({ id: "corp", label: "corp", swatch: "" });
    });

    it("falls back to the built-ins when every configured entry is malformed", () => {
        stubConfig({ modules: { "theme-palette": { palettes: [null, { label: "no id" }] } } });
        expect(getPalettes().map((p) => p.id)).toEqual([
            "default",
            "orange",
            "green",
            "blue",
            "violet",
        ]);
    });
});

describe("palette-engine", () => {
    it("applies a palette as an attribute on <html>", () => {
        stubConfig({});
        applyPalette("green");
        expect(document.documentElement.dataset.glPalette).toBe("green");
        expect(getPalette()).toBe("green");
    });

    it("'default' REMOVES the attribute — it is the absence, not a value", () => {
        // A `[data-gl-palette="default"]` block does not exist: the default
        // is the kernel's tokens as-is.
        stubConfig({});
        applyPalette("green");
        applyPalette("default");
        expect(document.documentElement.dataset.glPalette).toBeUndefined();
        expect(getPalette()).toBe("default");
    });

    it("persists the choice, and restores it", () => {
        stubConfig({});
        applyPalette("blue");
        expect(localStorage.getItem(PALETTE_STORAGE_KEY)).toBe("blue");
        expect(resolveInitialPalette()).toBe("blue");
    });

    it("ignores an unknown palette rather than leaving the UI unstyled", () => {
        stubConfig({});
        applyPalette("green");
        applyPalette("chartreuse");
        expect(getPalette()).toBe("green");
    });

    it("emits geoleaf:palette-changed", () => {
        stubConfig({});
        const seen: unknown[] = [];
        const h = (e: Event) => seen.push((e as CustomEvent<{ palette: unknown }>).detail.palette);
        document.addEventListener("geoleaf:palette-changed", h);
        applyPalette("green");
        document.removeEventListener("geoleaf:palette-changed", h);
        expect(seen).toEqual(["green"]);
    });

    it("resolves stored → configured default → 'default'", () => {
        stubConfig({ modules: { "theme-palette": { default: "blue" } } });
        expect(resolveInitialPalette()).toBe("blue");

        localStorage.setItem(PALETTE_STORAGE_KEY, "green");
        expect(resolveInitialPalette()).toBe("green");

        localStorage.setItem(PALETTE_STORAGE_KEY, "chartreuse"); // inconnue
        expect(resolveInitialPalette()).toBe("blue"); // fallback to the config
    });

    it("ne jette pas quand localStorage est inaccessible", () => {
        stubConfig({});
        const get = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("SecurityError");
        });
        const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("SecurityError");
        });
        expect(() => resolveInitialPalette()).not.toThrow();
        expect(() => applyPalette("green")).not.toThrow();
        expect(getPalette()).toBe("green"); // applied all the same
        get.mockRestore();
        set.mockRestore();
    });

    it("est ORTHOGONAL au mode clair/sombre", () => {
        // The palette lives on <html>, the mode on <body>: changing one must
        // never reset the other.
        stubConfig({});
        document.body.className = "gl-theme-dark";
        applyPalette("green");
        expect(document.body.className).toBe("gl-theme-dark");

        document.body.className = "gl-theme-light";
        expect(document.documentElement.dataset.glPalette).toBe("green");
    });
});
