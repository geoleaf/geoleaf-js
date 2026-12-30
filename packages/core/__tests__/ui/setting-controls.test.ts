/**
 * The settings of the core: what each one offers, what it says is in force, and what using it does.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MenuFieldControl } from "../../src/contracts/core-module.contract.ts";

const { switchToLanguage, switchToProfile, manager } = vi.hoisted(() => ({
    switchToLanguage: vi.fn(),
    switchToProfile: vi.fn(),
    manager: { isInstallable: vi.fn(() => false), promptInstall: vi.fn() },
}));
vi.mock("../../src/capabilities/language-switcher/language-switch.js", () => ({
    switchToLanguage,
}));
vi.mock("../../src/capabilities/profile-switcher/profile-switch.js", async (original) => ({
    ...(await original<object>()),
    switchToProfile,
}));
vi.mock("../../src/capabilities/pwa/pwa-manager.js", () => ({ PWAManager: manager }));

const { LanguageSwitcherModule } =
    await import("../../src/capabilities/language-switcher/module.ts");
const { ThemePaletteModule } = await import("../../src/capabilities/theme-palette/module.ts");
const { ThemeToggleModule } = await import("../../src/capabilities/theme-toggle/module.ts");
const { PWA_INSTALLER } = await import("../../src/capabilities/pwa/install.ts");
const { getPalette } = await import("../../src/capabilities/theme-palette/palette-engine.ts");
const { _UITheme } = await import("../../src/kernel/ui/theme.ts");

type Of<T extends MenuFieldControl["type"]> = Extract<MenuFieldControl, { type: T }>;

/** The control a module declares, of the type the test expects. */
function control<T extends MenuFieldControl["type"]>(module: unknown, type: T): Of<T> {
    const { ui } = module as { ui: { functions: { control?: MenuFieldControl }[] } };
    const found = ui.functions[0]?.control;
    if (found?.type !== type) throw new Error(`not a ${type}`);
    return found as Of<T>;
}

afterEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    delete document.documentElement.dataset["glPalette"];
});

describe("the settings of the core", () => {
    it("the language: each named in its own, and the choice handed over", () => {
        const language = control(new LanguageSwitcherModule(), "choice");
        const options = language.getOptions();
        expect(options.map((o) => o.value)).toEqual(["fr", "en", "es", "pt", "it", "de"]);
        expect(options.find((o) => o.value === "de")).toEqual({
            value: "de",
            label: "Deutsch",
            lang: "de",
        });
        expect(language.getValue()).toBe("fr");
        language.onChange("en");
        expect(switchToLanguage).toHaveBeenCalledWith("en");
    });

    it("the palette: applied at once, and read back", () => {
        const palette = control(new ThemePaletteModule(), "choice");
        expect(palette.getOptions().length).toBeGreaterThan(1);
        palette.onChange("green");
        expect(getPalette()).toBe("green");
        expect(palette.getValue()).toBe("green");
    });

    it("light or dark: a switch that says which", () => {
        const dark = control(new ThemeToggleModule(), "switch");
        _UITheme.applyTheme("light");
        expect(dark.isOn()).toBe(false);
        dark.onToggle();
        expect(dark.isOn()).toBe(true);
    });

    it("installing: offered only while the browser can, then asked for", () => {
        const install = control(PWA_INSTALLER.createModule?.(), "button");
        expect(install.isAvailable()).toBe(false);
        manager.isInstallable.mockReturnValue(true);
        expect(install.isAvailable()).toBe(true);
        install.run();
        expect(manager.promptInstall).toHaveBeenCalledOnce();
    });
});
