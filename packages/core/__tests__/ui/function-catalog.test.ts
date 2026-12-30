/**
 * The catalogue of menu functions, through the REAL module registry and the REAL plugin registry:
 * what a module declares, what an older declaration becomes, and what is refused.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const SVG = '<svg viewBox="0 0 24 24"><path d="M0 0h1"/></svg>';

const FN = {
    id: "acme.panel",
    labelKey: "acme.name",
    icon: "map",
    kind: "panel",
    zone: "analyze",
    opens: "acme",
};

/** The catalogue read over fresh registries. `config` holds dotted keys. */
async function setup(config: Record<string, unknown> = {}) {
    const { PluginRegistry } = await import("../../src/kernel/api/plugin-registry.ts");
    const { ModuleRegistry } = await import("../../src/app/module-registry.ts");
    const { readFunctionCatalog } = await import("../../src/kernel/ui/menu/function-catalog.ts");
    const registry = new ModuleRegistry();
    vi.stubGlobal("GeoLeaf", {
        registry,
        plugins: PluginRegistry,
        Config: { get: (key: string, fallback?: unknown) => config[key] ?? fallback },
    });
    return {
        PluginRegistry,
        read: readFunctionCatalog,
        /** Registers a UI-only module as plain JavaScript would: no type stands in the way. */
        add: (id: string, ui: object) => registry.register({ id, ui } as never),
    };
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
});

describe("a module that declares its functions", () => {
    it("gives them as declared, active by default", async () => {
        const { add, read } = await setup();
        add("acme", { functions: [FN, { ...FN, id: "acme.tool", kind: "tool", order: 5 }] });
        const { functions, faults } = read();
        expect([...functions.keys()]).toEqual(["acme.panel", "acme.tool"]);
        expect(functions.get("acme.panel")).toEqual({ ...FN, isActive: true });
        expect(functions.get("acme.tool")).toMatchObject({ kind: "tool", order: 5 });
        expect(faults).toEqual([]);
    });

    it.each([
        ["its key is false", { profileKey: "a.b" }, { "a.b": false }, false],
        ["its key is true", { profileKey: "a.b", defaultVisible: false }, { "a.b": true }, true],
        ["it is off by default", { profileKey: "a.b", defaultVisible: false }, {}, false],
        ["its plugin is not delivered", { requiresPlugin: "ghost" }, {}, false],
        [
            "only its older key speaks",
            { profileKey: "a.b", legacyProfileKey: "ui.old" },
            { "ui.old": false },
            false,
        ],
    ])("when %s", async (_when, conditions, config, isActive) => {
        const { add, read } = await setup(config);
        add("acme", { functions: [{ ...FN, ...conditions }] });
        expect(read().functions.get("acme.panel")?.isActive).toBe(isActive);
    });

    it("withholds every function when the module says it is not available", async () => {
        const { add, read } = await setup();
        add("acme", { isAvailable: () => false, functions: [FN, { ...FN, id: "acme.two" }] });
        expect([...read().functions.values()].map((f) => f.isActive)).toEqual([false, false]);
    });

    it("is not converted a second time from its buttons, even with an empty list", async () => {
        const { add, read } = await setup();
        const mobileIcon = { icon: SVG, labelKey: "k", profileKey: "x" };
        add("acme", { functions: [FN], mobileIcon });
        add("silent", { functions: [], mobileIcon });
        expect([...read().functions.keys()]).toEqual(["acme.panel"]);
    });
});

describe("a declaration that cannot be used", () => {
    it.each([
        ["no dot", { ...FN, id: "acme" }, /"acme" is not a function identifier/],
        ["capitals after the dot", { ...FN, id: "acme.Panel" }, /not a function identifier/],
        ["no identifier", { ...FN, id: undefined }, /not a function identifier/],
        ["null", null, /not a function identifier/],
        ["no name", { ...FN, labelKey: "" }, /"acme\.panel" has no name/],
        ["an unknown kind", { ...FN, kind: "popup" }, /unknown kind "popup"/],
        ["an unknown zone", { ...FN, zone: "left" }, /unknown zone "left"/],
    ])("is left out and named: %s", async (_what, wrong, message) => {
        const { add, read } = await setup();
        add("acme", { functions: [wrong, { ...FN, id: "acme.kept" }] });
        const { functions, faults } = read();
        expect([...functions.keys()]).toEqual(["acme.kept"]);
        expect(faults).toEqual([expect.stringMatching(message)]);
        expect(faults[0]).toContain('Module "acme"');
    });

    it("keeps the function whose icon is not in the list, without the icon", async () => {
        const { add, read } = await setup();
        add("acme", { functions: [{ ...FN, icon: SVG }] });
        const { functions, faults } = read();
        expect(functions.get("acme.panel")).not.toHaveProperty("icon");
        expect(faults).toEqual([expect.stringContaining("is not in the list")]);
    });

    it("keeps the first of two declarations of the same identifier", async () => {
        const { add, read } = await setup();
        add("one", { functions: [FN] });
        add("two", { functions: [{ ...FN, labelKey: "other" }] });
        const { functions, faults } = read();
        expect(functions.get("acme.panel")?.labelKey).toBe("acme.name");
        expect(faults).toEqual([
            expect.stringMatching(/Module "two".*"acme\.panel" is already declared/),
        ]);
    });

    it("ignores a value that is no list", async () => {
        const { add, read } = await setup();
        add("acme", { functions: "acme.panel" });
        const { functions, faults } = read();
        expect(functions.size).toBe(0);
        expect(faults).toEqual([expect.stringContaining("must be a list")]);
    });
});

describe("a module written before the contract", () => {
    const button = { icon: SVG, labelKey: "old.name", profileKey: "modules.old.showButton" };

    it("gets one function from its two buttons", async () => {
        const { add, read } = await setup();
        const both = { ...button, action: "old-action" };
        add("old", { mobileIcon: { ...both, order: 15 }, desktopTabButton: both });
        const { functions, faults } = read();
        expect([...functions.values()]).toEqual([
            {
                id: "old.button",
                labelKey: "old.name",
                iconMarkup: SVG,
                kind: "action",
                zone: "explore",
                order: 15,
                action: "old-action",
                isActive: true,
            },
        ]);
        expect(faults).toEqual([]);
    });

    it("opens the pane of its own name when its button emits no action", async () => {
        const { add, read } = await setup();
        add("old", { mobileIcon: button });
        const fn = read().functions.get("old.button");
        expect(fn).toMatchObject({ kind: "panel", opens: "old" });
        expect(fn).not.toHaveProperty("action");
    });

    it("is inactive when the profile withholds its button", async () => {
        const { add, read } = await setup({ "modules.old.showButton": false });
        add("old", { mobileIcon: button });
        expect(read().functions.get("old.button")?.isActive).toBe(false);
    });

    it("is a function as soon as one of its two buttons is offered", async () => {
        const { add, read } = await setup({ "a.mobile": false });
        add("old", {
            mobileIcon: { ...button, profileKey: "a.mobile" },
            desktopTabButton: { ...button, labelKey: "wide", profileKey: "a.desktop" },
        });
        expect(read().functions.get("old.button")).toMatchObject({
            isActive: true,
            labelKey: "wide",
        });
    });

    it("can be cited by a menu whatever its module is named", async () => {
        const { add, read } = await setup();
        add("@acme/tools.v2", { mobileIcon: button });
        const { functions } = read();
        expect([...functions.keys()]).toEqual(["-acme-tools-v2.button"]);
        const { readMenu } = await import("../../src/kernel/ui/menu/read-menu.ts");
        const items = [{ function: "-acme-tools-v2.button" }];
        const known = new Map([...functions].map(([id, fn]) => [id, fn.isActive]));
        expect(readMenu({ tabs: [{ id: "a", label: "A", items }] }, known).faults).toEqual([]);
    });

    it("gets none when it declares no button", async () => {
        const { add, read } = await setup();
        add("filter-only", { filterTab: { labelKey: "k", render: () => null } });
        expect(read()).toEqual({ functions: new Map(), faults: [] });
    });

    it.each([
        ["offered while its bundle waits", {}, true],
        ["withheld when its module is off", { "modules.late.enabled": false }, false],
    ])("loaded on demand, is %s", async (_what, config, isActive) => {
        const { PluginRegistry, read } = await setup(config);
        const load = vi.fn(() => Promise.resolve());
        PluginRegistry.registerLazy("late", load);
        PluginRegistry.registerLazyForAction("late-action", "late", {
            gateOnModuleEnabled: true,
            mobileIcon: { icon: SVG, labelKey: "late.name", action: "late-action" },
        });
        expect(read().functions.get("late-action.button")).toMatchObject({
            action: "late-action",
            isActive,
        });
        expect(load).not.toHaveBeenCalled();
    });
});

describe("a plugin loaded on demand", () => {
    it("is known, placed and drawn before its bundle, which nothing asks for", async () => {
        const { PluginRegistry, read } = await setup();
        const { resolveMenu } = await import("../../src/kernel/ui/menu/resolve-menu.ts");
        const resolver = vi.fn();
        PluginRegistry.registerLazy("acme", resolver);
        PluginRegistry.registerLazyForAction("acme", "acme", { functions: [FN] } as never);
        const { functions, faults } = read();
        expect(faults).toEqual([]);
        expect(functions.get("acme.panel")?.isActive).toBe(true);
        const file = { tabs: [{ id: "a", label: "A", items: [{ function: "acme.panel" }] }] };
        for (const raw of [undefined, file]) {
            const { menu } = resolveMenu(raw, functions);
            expect(menu.tabs.flatMap((t) => t.items)).toEqual([{ ...FN, isActive: true }]);
        }
        expect(resolver).not.toHaveBeenCalled();
    });

    it("keeps its functions away when its module is switched off", async () => {
        const { PluginRegistry, read } = await setup({ "modules.acme.enabled": false });
        PluginRegistry.registerLazy("acme", vi.fn());
        const ui = { gateOnModuleEnabled: true, functions: [FN] };
        PluginRegistry.registerLazyForAction("acme", "acme", ui as never);
        expect(read().functions.get("acme.panel")?.isActive).toBe(false);
    });
});

describe("a third-party module that knows only the older contract", () => {
    it("finds a place by itself, and where a menu file puts it, under the name given there", async () => {
        const { add, read } = await setup();
        const { resolveMenu } = await import("../../src/kernel/ui/menu/resolve-menu.ts");
        add("acme.tools", {
            mobileIcon: { icon: SVG, labelKey: "acme.name", profileKey: "x", action: "acme" },
        });
        const { functions } = read();
        const byDefault = resolveMenu(undefined, functions).menu;
        expect(byDefault.tabs).toMatchObject([{ id: "explore", items: [{ iconMarkup: SVG }] }]);
        const items = [{ function: "acme-tools.button", label: "Relever" }];
        const { menu, faults } = resolveMenu({ tabs: [{ id: "t", label: "T", items }] }, functions);
        expect(faults).toEqual([]);
        expect(menu.tabs[0]?.items).toMatchObject([{ label: "Relever", action: "acme" }]);
    });
});
