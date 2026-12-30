/**
 * The functions the core itself offers to the menu, read from its real modules.
 *
 * The identifiers are written in profiles: this list is a promise, not a photograph. A button the
 * kernel draws by hand today — layers, filters, proximity — is held to the same declaration as
 * the others, and must be offered in the same cases.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { langTable } from "../_helpers/lang-table.js";
import { FULL } from "../../src/presets/manifest.full.ts";
import { ModuleRegistry } from "../../src/app/module-registry.ts";
import { UIModule } from "../../src/app/boot-modules/ui.module.ts";
import { registerPresetModules } from "../../src/presets/apply-preset.ts";
import { readFunctionCatalog } from "../../src/kernel/ui/menu/function-catalog.ts";
import { resolveMenu } from "../../src/kernel/ui/menu/resolve-menu.ts";
import { isMenuIcon } from "../../src/kernel/ui/menu/menu-icons.ts";
import { Config } from "../../src/kernel/config/config-primitives.ts";

/** Identifier → offered on a profile that says nothing. */
const EXPECTED = {
    "core.layers": true,
    "theme-toggle.switch": false,
    "legend.panel": true,
    "filter.panel": true,
    "permalink.share": true,
    "pwa.install": false,
    "profile-switcher.choice": false,
    "language-switcher.choice": false,
    "theme-palette.choice": false,
    "map-access.list": true,
};

/** The catalogue of the shipped bundle, on a configuration given as dotted keys. */
function read(config: Record<string, unknown> = {}) {
    const get = (key: string, fallback?: unknown) => config[key] ?? fallback;
    const registry = new ModuleRegistry();
    registry.register(new UIModule());
    registerPresetModules(FULL, { isEnabled: () => true }, registry);
    vi.stubGlobal("GeoLeaf", { registry, Config: { get } });
    // The boot grafts `get` onto the configuration; the capabilities read it there.
    Object.assign(Config, { get });
    return readFunctionCatalog();
}

/** The identifiers offered on that configuration. */
function active(config: Record<string, unknown>): string[] {
    return [...read(config).functions.values()].filter((f) => f.isActive).map((f) => f.id);
}

afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(Config, "get");
});

describe("the functions of the core", () => {
    it("are these ones, each declared once and without a fault", () => {
        const { functions, faults } = read();
        expect(faults).toEqual([]);
        expect(Object.fromEntries([...functions].map(([id, f]) => [id, f.isActive]))).toEqual(
            EXPECTED
        );
    });

    it("have an icon of the list, and a rank of their own in their zone", () => {
        const all = [...read().functions.values()];
        expect(all.filter((f) => !isMenuIcon(f.icon))).toEqual([]);
        const ranks = all.map((f) => `${f.zone} ${f.order}`);
        expect(new Set(ranks).size).toBe(ranks.length);
    });

    it.each(["fr", "en", "es", "de", "it", "pt"])("have a name in %s", async (lang) => {
        const dict = await langTable(lang);
        const unnamed = [...read().functions.values()].filter((f) => !dict[f.labelKey]);
        expect(unnamed.map((f) => f.labelKey)).toEqual([]);
    });

    it("are drawn among the settings, start a tool, or say what they emit or open", () => {
        for (const f of read().functions.values()) {
            if (f.kind === "field") expect(f.control, f.id).toBeDefined();
            else if (f.kind !== "tool") expect(f.action ?? f.opens, f.id).toBeTruthy();
        }
    });
});

describe("what the profile switches", () => {
    it.each([
        ["ui.showLayerManager", ["core.layers"]],
        ["modules.filter.enabled", ["filter.panel"]],
        ["modules.legend.enabled", ["legend.panel"]],
        ["modules.map-access.enabled", ["map-access.list"]],
        ["modules.permalink.share.enabled", ["permalink.share"]],
    ])("%s: false withholds %j and nothing else", (key, withheld) => {
        const usual = active({});
        expect(active({ [key]: false })).toEqual(usual.filter((id) => !withheld.includes(id)));
    });

    it.each([
        ["modules.language-switcher.enabled", "language-switcher.choice"],
        ["modules.theme-palette.enabled", "theme-palette.choice"],
        ["modules.theme-toggle.enabled", "theme-toggle.switch"],
    ])("%s: true offers %s", (key, id) => {
        expect(active({ [key]: true })).toContain(id);
    });

    it("gives the choice of a profile the profiles of the application", () => {
        const profiles = [{ id: "a", displayLabel: "A" }, { id: "b" }];
        const { functions } = read({
            "modules.profile-switcher.enabled": true,
            "data.availableProfiles": profiles,
        });
        const { control } = functions.get("profile-switcher.choice") ?? {};
        expect(control?.type === "choice" && control.getOptions()).toEqual([
            { value: "a", label: "A" },
            { value: "b", label: "b" },
        ]);
    });

    it("offers to install only when the application and its prompt are both on", () => {
        const prompt = { "modules.pwa.installPrompt.enabled": true };
        expect(active(prompt)).not.toContain("pwa.install");
        expect(active({ "modules.pwa.enabled": true })).not.toContain("pwa.install");
        expect(active({ ...prompt, "modules.pwa.enabled": true })).toContain("pwa.install");
    });
});

describe("the default menu", () => {
    const ids = (items: readonly object[]) => items.map((i) => ("id" in i ? i.id : "|"));

    it("places every active function of the core on a profile that says nothing", () => {
        const { functions } = read();
        const { menu, faults } = resolveMenu(undefined, functions);
        expect(faults).toEqual([]);
        // No tool to edit with in the core alone: that tab is not there.
        expect(menu.tabs.map((t) => [t.id, ids(t.items)])).toEqual([
            ["explore", ["core.layers", "legend.panel", "filter.panel", "map-access.list"]],
            ["share", ["permalink.share"]],
        ]);
        const placed = [...menu.tabs.flatMap((t) => t.items), ...menu.bottom, ...menu.settings];
        expect(placed).toHaveLength([...functions.values()].filter((f) => f.isActive).length);
    });

    it.each(["fr", "en", "es", "pt", "it", "de"])("names its four tabs in %s", async (lang) => {
        const dictionary = await langTable(lang);
        const names = ["explore", "analyze", "edit", "share"].map(
            (tab) => dictionary[`ui.menu.tab.${tab}`]
        );
        expect(names.every(Boolean)).toBe(true);
        expect(new Set(names).size).toBe(4);
    });
});
