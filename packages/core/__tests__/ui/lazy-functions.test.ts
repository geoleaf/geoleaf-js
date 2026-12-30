/**
 * The functions of a plugin loaded on demand: in the menu before its bundle loads, and still
 * there once it is loaded, whatever the plugin declares then.
 *
 * Driven through the real plugin registry and the real module registry, the two lists the
 * catalogue reads.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PluginRegistry } from "../../src/kernel/api/plugin-registry.ts";
import { ModuleRegistry } from "../../src/app/module-registry.ts";
import { readFunctionCatalog } from "../../src/kernel/ui/menu/function-catalog.ts";

const icon = '<svg viewBox="0 0 24 24"><rect width="1" height="1"/></svg>';
const button = { icon, labelKey: "acme.button", action: "acme" };
const flags: Record<string, unknown> = {};
let registry: ModuleRegistry;
let turn = 0;
let id = "";

const isOffered = (): boolean | undefined =>
    readFunctionCatalog().functions.get(`${id}.button`)?.isActive;

beforeEach(() => {
    // The plugin registry lives as long as the page: one plugin per test.
    id = `acme${turn++}`;
    registry = new ModuleRegistry();
    vi.stubGlobal("GeoLeaf", {
        registry,
        plugins: PluginRegistry,
        Config: { get: (key: string, fallback?: unknown) => flags[key] ?? fallback },
    });
    PluginRegistry.registerLazy(id, () => Promise.resolve());
});

afterEach(() => {
    vi.unstubAllGlobals();
    for (const key of Object.keys(flags)) Reflect.deleteProperty(flags, key);
});

describe("a plugin loaded on demand", () => {
    it("is offered before its bundle loads, and again by the next mount once loaded", () => {
        PluginRegistry.registerLazyForAction(id, id, { mobileIcon: button });
        expect(isOffered()).toBe(true);
        PluginRegistry.register(id, {});
        expect(PluginRegistry.isLazyAction(id)).toBe(false);
        expect(isOffered()).toBe(true);
    });

    it("is judged by its own declaration alone once it has one", () => {
        PluginRegistry.registerLazyForAction(id, id, { mobileIcon: button });
        PluginRegistry.register(id, {});
        const own = { ...button, profileKey: `modules.${id}.showButton`, defaultVisible: false };
        registry.register({ id, ui: { mobileIcon: own } } as never);
        expect(isOffered()).toBe(false);
    });

    it("a lifecycle without a declaration does not take the function away", () => {
        PluginRegistry.registerLazyForAction(id, id, { mobileIcon: button });
        PluginRegistry.register(id, {});
        registry.register({ id, dependencies: [], init: () => {}, destroy: () => {} });
        expect(isOffered()).toBe(true);
    });

    it("follows the older key of a profile while the present one is absent", () => {
        const keys = { profileKey: `modules.${id}.showButton`, legacyProfileKey: "ui.showAcme" };
        PluginRegistry.registerLazyForAction(id, id, { mobileIcon: { ...button, ...keys } });
        flags["ui.showAcme"] = false;
        expect(isOffered()).toBe(false);
        flags[`modules.${id}.showButton`] = true;
        expect(isOffered()).toBe(true);
    });

    it("is not offered when nothing can load it", () => {
        PluginRegistry.registerLazyForAction(`${id}-orphan`, "nobody", { mobileIcon: button });
        expect(readFunctionCatalog().functions.has(`${id}-orphan.button`)).toBe(false);
    });
});
