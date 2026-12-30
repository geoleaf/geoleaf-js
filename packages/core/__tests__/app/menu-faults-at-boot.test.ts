/**
 * From the menu file to the console: the profile loads, its menu reaches the configuration, and
 * the interface starts whatever the file holds, naming what is wrong in it. Only the network is
 * scripted.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { fetchJsonMock } = vi.hoisted(() => ({ fetchJsonMock: vi.fn() }));
vi.mock("../../src/kernel/config/loader.js", () => ({
    ConfigLoader: { fetchJson: fetchJsonMock },
}));

const { ProfileManager } = await import("../../src/kernel/config/profile.js");
const { initUIPanels } = await import("../../src/app/init-features.js");

type ProfileConfig = Parameters<typeof ProfileManager.init>[0];

const PROFILE = {
    id: "demo",
    map: { center: [45, 5], zoom: 6 },
    Files: { menuFile: "config/core/menu.json" },
};

/** Loads a profile whose menu file holds `menu`, starts the interface, gives the warnings. */
async function start(menu: unknown): Promise<{ warnings: string[]; built: boolean }> {
    fetchJsonMock.mockImplementation(async (url: string) =>
        url.includes("menu.json") ? menu : structuredClone(PROFILE)
    );
    const config = { data: { activeProfile: "demo" } } as ProfileConfig;
    ProfileManager.init(config);
    const cfg = await ProfileManager.loadActiveProfileResources({});
    const warn = vi.fn();
    const initShell = vi.fn();
    const deps = { GeoLeaf: { UI: { initShell } }, cfg, map: {} };
    initUIPanels({ ...deps, AppLog: { log: vi.fn(), warn } } as never);
    return {
        warnings: warn.mock.calls.map(String),
        built: initShell.mock.calls.length > 0,
    };
}

/** The modules of the page: one function that is on, `core.layers`, and those given. */
function offer(...more: object[]): void {
    const functions = [
        { id: "core.layers", labelKey: "k", icon: "layers", kind: "panel", zone: "explore" },
    ];
    const modules = [{ id: "ui", ui: { functions } }, ...more];
    vi.stubGlobal("GeoLeaf", { registry: { getAll: () => modules } });
}

afterEach(() => vi.unstubAllGlobals());

beforeEach(() => {
    offer();
    ProfileManager.reset();
    document.body.innerHTML = '<div class="gl-main"></div>';
});

describe("the menu file at start-up", () => {
    it("says nothing of a right menu", async () => {
        const items = [{ function: "core.layers" }];
        const { warnings, built } = await start({ tabs: [{ id: "a", label: "A", items }] });
        expect(warnings).toEqual([]);
        expect(built).toBe(true);
    });

    it("names the tab and the function at fault, and the interface starts", async () => {
        const items = [{ function: "core.layers" }, { function: "core.layers" }];
        const { warnings, built } = await start({ tabs: [{ id: "carte", items }] });
        expect(warnings).toEqual([
            expect.stringMatching(/^\[Menu\] Tab "carte".*no name/),
            expect.stringMatching(/^\[Menu\] Tab "carte".*"core\.layers"/),
        ]);
        expect(built).toBe(true);
    });

    it.each([[["a", "list"]], ["a text"], [{ tabs: "none" }]])(
        "starts with a file that holds %j",
        async (menu) => {
            const { warnings, built } = await start(menu);
            expect(warnings).toEqual([expect.stringContaining("the default menu is used")]);
            expect(built).toBe(true);
        }
    );

    it("names a function nobody offers, and an active one left without a place", async () => {
        const print = { id: "print.panel", labelKey: "k", icon: "print", kind: "panel" };
        const functions = [{ ...print, zone: "share" }];
        offer({ id: "print", ui: { functions } }, { id: "off", ui: { functions: [] } });
        const items = [{ function: "core.layers" }, { function: "ghost.panel" }];
        const { warnings } = await start({ tabs: [{ id: "a", label: "A", items }] });
        expect(warnings).toEqual([
            expect.stringMatching(/Tab "a".*offers the function "ghost\.panel"/),
            expect.stringMatching(/"print\.panel" is active and the menu gives it no place/),
        ]);
    });

    it("names the module whose declared function cannot be used", async () => {
        const ui = { functions: [{ id: "Wrong", labelKey: "k" }] };
        offer({ id: "acme", ui });
        const { warnings, built } = await start(undefined);
        expect(warnings).toEqual([
            '[Menu] Module "acme": "Wrong" is not a function identifier, ignored.',
        ]);
        expect(built).toBe(true);
    });
});
