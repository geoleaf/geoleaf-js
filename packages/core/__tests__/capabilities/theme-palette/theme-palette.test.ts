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
const { ThemePaletteLifecycle } =
    await import("../../../src/capabilities/theme-palette/lifecycle.ts");
const { PALETTE_BUTTON_CLASS } =
    await import("../../../src/capabilities/theme-palette/palette-button.ts");
const { emitDesktopTabsReady } =
    await import("../../../src/kernel/ui/desktop/desktop-tabs-seam.ts");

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

const ENABLED = { modules: { "theme-palette": { enabled: true } } };

beforeEach(() => {
    document.body.innerHTML = "";
    delete document.documentElement.dataset.glPalette;
    localStorage.clear();
    CapabilityRegistry._reset();
    ThemePaletteLifecycle._reset();
});

afterEach(() => {
    vi.restoreAllMocks();
    ThemePaletteLifecycle._reset();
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
    it("ships the three built-in palettes by default", () => {
        stubConfig({});
        expect(getPalettes().map((p) => p.id)).toEqual(["default", "green", "blue"]);
        expect(getThemePaletteConfig().enabled).toBe(false);
    });

    it("honours a configured list", () => {
        stubConfig({
            modules: {
                "theme-palette": { palettes: [{ id: "green", label: "V", swatch: "#0f0" }] },
            },
        });
        expect(getPalettes().map((p) => p.id)).toEqual(["green"]);
    });

    it("falls back to the built-ins when every configured entry is malformed", () => {
        stubConfig({ modules: { "theme-palette": { palettes: [null, { label: "no id" }] } } });
        expect(getPalettes().map((p) => p.id)).toEqual(["default", "green", "blue"]);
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

describe("ThemePaletteLifecycle", () => {
    function buildTabs() {
        const tabs = document.createElement("div");
        tabs.className = "gl-rp-tabs";
        const toggle = document.createElement("button");
        toggle.className = "gl-rp-tab-btn gl-rp-theme-toggle";
        tabs.appendChild(toggle);
        document.body.appendChild(tabs);
        return { tabs, toggle };
    }

    it("applique le `default` de config MÊME sélecteur désactivé (cas majoritaire)", () => {
        // The integrator pinning their brand colour sets enabled:false and keeps default.
        stubConfig({ modules: { "theme-palette": { enabled: false, default: "green" } } });
        ThemePaletteLifecycle.init();
        expect(document.documentElement.dataset.glPalette).toBe("green");
        expect(document.querySelector(`.${PALETTE_BUTTON_CLASS}`)).toBeNull();
    });

    it("n'écrase pas la préférence stockée en l'appliquant au boot", () => {
        stubConfig({ modules: { "theme-palette": { enabled: true, default: "blue" } } });
        localStorage.setItem(PALETTE_STORAGE_KEY, "green");
        ThemePaletteLifecycle.init();
        expect(document.documentElement.dataset.glPalette).toBe("green");
        expect(localStorage.getItem(PALETTE_STORAGE_KEY)).toBe("green");
    });

    it("insère le bouton AVANT le toggle de thème", () => {
        stubConfig(ENABLED);
        const { tabs, toggle } = buildTabs();
        ThemePaletteLifecycle.init();
        emitDesktopTabsReady(tabs);

        const btn = tabs.querySelector(`.${PALETTE_BUTTON_CLASS}`);
        expect(btn).not.toBeNull();
        expect(must(btn, "btn").nextElementSibling).toBe(toggle);
    });

    it("ne duplique pas le bouton sur une seconde émission du seam", () => {
        stubConfig(ENABLED);
        const { tabs } = buildTabs();
        ThemePaletteLifecycle.init();
        emitDesktopTabsReady(tabs);
        emitDesktopTabsReady(tabs);
        expect(document.querySelectorAll(`.${PALETTE_BUTTON_CLASS}`)).toHaveLength(1);
    });

    it("ne monte pas le bouton avec une seule palette (choix unique = leurre)", () => {
        stubConfig({
            modules: {
                "theme-palette": {
                    enabled: true,
                    palettes: [{ id: "green", label: "V", swatch: "#0f0" }],
                },
            },
        });
        const { tabs } = buildTabs();
        ThemePaletteLifecycle.init();
        emitDesktopTabsReady(tabs);
        expect(document.querySelector(`.${PALETTE_BUTTON_CLASS}`)).toBeNull();
    });

    it("a swatch is a colour and nothing else: no other declaration rides on it", () => {
        // The swatch comes from the profile. Concatenated into a declaration list, it laid a
        // full-screen layer over the page and fetched an image from a host of its choice.
        stubConfig({
            modules: {
                "theme-palette": {
                    enabled: true,
                    palettes: [
                        { id: "green", label: "V", swatch: "#00ff00" },
                        {
                            id: "trap",
                            label: "T",
                            swatch: "red;position:fixed;inset:0;background-image:url(https://elsewhere.example.test/x)",
                        },
                    ],
                },
            },
        });
        const { tabs } = buildTabs();
        ThemePaletteLifecycle.init();
        emitDesktopTabsReady(tabs);
        must(tabs.querySelector<HTMLElement>(`.${PALETTE_BUTTON_CLASS}`), "button").click();

        const dot = (id: string): HTMLElement =>
            must(
                document.querySelector<HTMLElement>(`[data-gl-palette="${id}"] span`),
                `${id} swatch`
            );
        expect(dot("green").style.backgroundColor).not.toBe("");
        expect(dot("trap").style.position).toBe("");
        expect(dot("trap").style.backgroundImage).toBe("");
        expect(dot("trap").style.cssText).not.toMatch(/elsewhere|fixed|inset/);
    });

    it("bascule À CHAUD depuis le popover, sans rechargement", () => {
        stubConfig(ENABLED);
        const { tabs } = buildTabs();
        ThemePaletteLifecycle.init();
        emitDesktopTabsReady(tabs);

        must(tabs.querySelector<HTMLElement>(`.${PALETTE_BUTTON_CLASS}`), "button").click();
        const popover = document.querySelector(".gl-palette-popover");
        expect(popover).not.toBeNull();

        must(
            must(popover, "popover").querySelector<HTMLElement>('[data-gl-palette="green"]'),
            "green item"
        ).click();
        expect(document.documentElement.dataset.glPalette).toBe("green");
        // Active marking updated without rebuilding the popover.
        expect(
            must(
                must(popover, "popover").querySelector('[data-gl-palette="green"]'),
                "green item"
            ).getAttribute("aria-current")
        ).toBe("true");
    });

    it("ferme le popover sur Échap", () => {
        stubConfig(ENABLED);
        const { tabs } = buildTabs();
        ThemePaletteLifecycle.init();
        emitDesktopTabsReady(tabs);
        must(tabs.querySelector<HTMLElement>(`.${PALETTE_BUTTON_CLASS}`), "button").click();
        expect(document.querySelector(".gl-palette-popover")).not.toBeNull();

        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
        expect(document.querySelector(".gl-palette-popover")).toBeNull();
    });

    it("_reset() retire le bouton et cesse d'écouter", () => {
        stubConfig(ENABLED);
        const { tabs } = buildTabs();
        ThemePaletteLifecycle.init();
        emitDesktopTabsReady(tabs);
        expect(document.querySelector(`.${PALETTE_BUTTON_CLASS}`)).not.toBeNull();

        ThemePaletteLifecycle._reset();
        expect(document.querySelector(`.${PALETTE_BUTTON_CLASS}`)).toBeNull();

        emitDesktopTabsReady(tabs);
        expect(document.querySelector(`.${PALETTE_BUTTON_CLASS}`)).toBeNull();
    });
});
