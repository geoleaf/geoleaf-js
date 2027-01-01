/**
 * The functions the interface draws, listed without moving anything; and one of them brought on
 * screen wherever it is stored, then everything put back.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MenuFunctionDeclaration } from "../../src/contracts/core-module.contract.ts";
import { clearPanelPanes, registerPanelPane } from "../../src/kernel/ui/panel-panes.ts";
import {
    destroyShell,
    getOpenShellPanel,
    getOpenShellPanels,
    initShell,
    listShellFunctions,
    openShellPanel,
    revealShellFunction,
} from "../../src/kernel/ui/shell/shell.ts";

const G = globalThis as typeof globalThis & { GeoLeaf?: Record<string, unknown> };

type Kind = MenuFunctionDeclaration["kind"];
const declare = (
    id: string,
    kind: Kind,
    zone: MenuFunctionDeclaration["zone"],
    extra: Partial<MenuFunctionDeclaration> = {}
): MenuFunctionDeclaration => ({ id, labelKey: `n.${id}`, icon: "map", kind, zone, ...extra });

const FUNCTIONS = [
    declare("x.layers", "panel", "explore", { opens: "layers" }),
    declare("x.share", "action", "share", { action: "share" }),
    declare("x.table", "bottom", "bottom", { opens: "table" }),
    declare("x.chart", "bottom", "bottom", { action: "chart" }),
    declare("x.dark", "field", "settings", {
        control: { type: "switch", isOn: () => false, onToggle: () => undefined },
    }),
    declare("x.search", "field", "explore", { control: { type: "element", selector: ".search" } }),
];
const fn = (...ids: string[]) => ids.map((id) => ({ function: id }));
const MENU = {
    tabs: [
        { id: "see", label: "Voir", items: fn("x.layers", "x.search") },
        { id: "act", label: "Agir", items: fn("x.share") },
    ],
    bottom: fn("x.table", "x.chart"),
    settings: fn("x.dark"),
};

let width = 1440;
const page = (selector: string): HTMLElement => {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) throw new Error(`absent: ${selector}`);
    return el;
};
const openTab = (): string => page('[role="tab"][aria-selected="true"]').title;
const isListOpen = (): boolean => document.querySelector(".gl-shell__list") !== null;

function start(): void {
    initShell({
        glMain: page(".gl-main"),
        map: null,
        menu: MENU,
        hasThemes: false,
        hasGeolocation: false,
        hasQueue: false,
    });
}

beforeEach(() => {
    width = 1440;
    // No layout in the test page: an element is on screen when nothing around it is hidden, and a
    // pane that is closed is hidden.
    vi.spyOn(Element.prototype, "getClientRects").mockImplementation(function (this: Element) {
        const isOut =
            !this.isConnected ||
            this.closest("[hidden]") !== null ||
            (this.closest(".gl-shell__pane--bottom") !== null && getOpenShellPanel() === null);
        const rects = isOut ? [] : [new DOMRect(0, 0, 10, 10)];
        return Object.assign(rects, { item: (i: number) => rects[i] ?? null });
    });
    vi.stubGlobal(
        "ResizeObserver",
        class {
            observe(): void {}
            disconnect(): void {}
        }
    );
    document.body.innerHTML = `<div class="gl-page"><main class="gl-main"><div id="geoleaf-map">
        <div class="gl-layer-manager">C</div></div></main></div>
        <div class="table">T</div><div class="search"><input></div><button id="before"></button>`;
    vi.spyOn(page(".gl-page"), "clientWidth", "get").mockImplementation(() => width);
    vi.spyOn(page(".gl-page"), "clientHeight", "get").mockImplementation(() => 900);
    G.GeoLeaf = { registry: { getAll: () => [{ id: "x", ui: { functions: FUNCTIONS } }] } };
    registerPanelPane({ id: "table", labelKey: "table", selector: ".table" });
});
afterEach(() => {
    destroyShell();
    clearPanelPanes();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete G.GeoLeaf;
});

describe("the list", () => {
    it("gives every function with its place, those of a closed tab included, and moves nothing", () => {
        start();
        const before = page(".gl-page").innerHTML;
        const list = listShellFunctions();
        expect(list.filter(({ place }) => place !== "shell")).toEqual([
            { id: "x.layers", label: "n.x.layers", kind: "panel", place: "tab", tab: "see" },
            { id: "x.search", label: "n.x.search", kind: "field", place: "tab", tab: "see" },
            { id: "x.share", label: "n.x.share", kind: "action", place: "tab", tab: "act" },
            { id: "x.table", label: "n.x.table", kind: "bottom", place: "bottom" },
            { id: "x.chart", label: "n.x.chart", kind: "bottom", place: "bottom" },
            { id: "x.dark", label: "n.x.dark", kind: "field", place: "settings" },
        ]);
        expect(list.map(({ id }) => id)).toContain("shell.settings");
        expect(page(".gl-page").innerHTML).toBe(before);
    });

    it("is empty without an interface", () => {
        expect(listShellFunctions()).toEqual([]);
    });
});

describe("the panels open", () => {
    it("names every one of them, where `getOpenPanel` names one", () => {
        start();
        expect(getOpenShellPanels()).toEqual([]);
        openShellPanel("layers");
        openShellPanel("table");
        expect([...getOpenShellPanels()].sort()).toEqual(["layers", "table"]);
    });

    it("is empty without an interface", () => {
        expect(getOpenShellPanels()).toEqual([]);
    });
});

describe("one function brought on screen", () => {
    it("already there: its button, and nothing to put back", async () => {
        start();
        const shown = await revealShellFunction("x.layers");
        expect(shown?.element.title).toBe("n.x.layers");
        shown?.release();
        expect(openTab()).toBe("Voir");
    });

    it("in another tab: the tab opens, then the first one is back", async () => {
        start();
        const shown = await revealShellFunction("x.share");
        expect(shown?.element.title).toBe("n.x.share");
        expect(openTab()).toBe("Agir");
        shown?.release();
        expect(openTab()).toBe("Voir");
    });

    it("🛑 among the settings: the list stays open when the focus or a click goes elsewhere", async () => {
        start();
        const shown = await revealShellFunction("x.dark");
        expect(shown?.element.dataset.glFunction).toBe("x.dark");
        const elsewhere = page("#before");
        elsewhere.focus();
        elsewhere.click();
        expect(isListOpen()).toBe(true);
        shown?.release();
        expect(isListOpen()).toBe(false);
        // Put back, a list closes again as it always did.
        page('[data-gl-function="shell.settings"]').click();
        elsewhere.click();
        expect(isListOpen()).toBe(false);
    });

    it("in the bottom pane: it opens on that function, then closes", async () => {
        start();
        const shown = await revealShellFunction("x.table");
        expect(shown?.element.title).toBe("n.x.table");
        expect(getOpenShellPanel()).toBe("table");
        shown?.release();
        expect(getOpenShellPanel()).toBeNull();
    });

    it("a pane already open stays open after", async () => {
        start();
        openShellPanel("table");
        const shown = await revealShellFunction("x.chart");
        expect(shown?.element.title).toBe("n.x.chart");
        shown?.release();
        expect(getOpenShellPanel()).toBe("table");
    });

    it("🛑 on a phone, a bottom function is in the first tab, whichever tab is open", async () => {
        width = 390;
        start();
        page('[data-gl-tab="act"]').click();
        const shown = await revealShellFunction("x.table");
        expect(shown?.element.title).toBe("n.x.table");
        expect(openTab()).toBe("Voir");
        shown?.release();
        expect(openTab()).toBe("Agir");
    });

    it("a field the module builds: what holds it", async () => {
        start();
        const shown = await revealShellFunction("x.search");
        expect(shown?.element.querySelector(".search input")).not.toBeNull();
    });

    it("the interface hidden: it comes back, then hides again", async () => {
        start();
        page('[data-gl-function="shell.hide"]').click();
        const frame = page(".gl-page");
        for (const bar of document.querySelectorAll<HTMLElement>(".gl-shell__ribbon")) {
            bar.hidden = true;
        }
        const pending = revealShellFunction("x.layers");
        expect(frame.classList).not.toContain("gl-shell--bare");
        for (const bar of document.querySelectorAll<HTMLElement>(".gl-shell__ribbon")) {
            bar.hidden = false;
        }
        (await pending)?.release();
        expect(frame.classList).toContain("gl-shell--bare");
    });

    it("unknown, or without an interface: nothing, and everything as it was", async () => {
        expect(await revealShellFunction("x.layers")).toBeNull();
        start();
        expect(await revealShellFunction("x.nobody")).toBeNull();
        expect(openTab()).toBe("Voir");
        expect(isListOpen()).toBe(false);
    });
});
