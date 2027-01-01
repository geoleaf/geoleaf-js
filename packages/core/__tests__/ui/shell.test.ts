/**
 * The interface around the map: what it draws of the menu, what its buttons open, and that it
 * leaves the page as it found it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MenuFunctionDeclaration } from "../../src/contracts/core-module.contract.ts";
import { getLabel } from "../../src/utils/i18n/i18n.ts";
import { registerMapTool } from "../../src/kernel/ui/map-tools.ts";
import {
    clearPanelPanes,
    closePane,
    openPane,
    registerPanelPane,
    setPaneCount,
} from "../../src/kernel/ui/panel-panes.ts";
import {
    closeShellPanel,
    destroyShell,
    getOpenShellPanel,
    initShell,
    openShellPanel,
    setShellMenu,
    setShellPaneSize,
} from "../../src/kernel/ui/shell/shell.ts";
import type { ShellOptions } from "../../src/kernel/ui/shell/shell-view.ts";

const G = globalThis as typeof globalThis & { GeoLeaf?: Record<string, unknown> };
const isOn = { value: false };

/** The functions of the page. No text is registered: a label is its own key. */
const FUNCTIONS: readonly MenuFunctionDeclaration[] = [
    {
        id: "x.layers",
        labelKey: "n.layers",
        icon: "layers",
        kind: "panel",
        zone: "explore",
        opens: "layers",
    },
    {
        id: "x.legend",
        labelKey: "n.legend",
        icon: "map",
        kind: "panel",
        zone: "explore",
        opens: "legend",
    },
    {
        id: "x.ghost",
        labelKey: "n.ghost",
        icon: "map",
        kind: "panel",
        zone: "explore",
        opens: "nobody",
    },
    {
        id: "x.share",
        labelKey: "n.share",
        icon: "map",
        kind: "action",
        zone: "share",
        action: "share",
    },
    {
        id: "x.late",
        labelKey: "n.late",
        icon: "map",
        kind: "tool",
        zone: "analyze",
        action: "late",
    },
    { id: "x.measure", labelKey: "n.measure", icon: "map", kind: "tool", zone: "analyze" },
    { id: "x.idle", labelKey: "n.idle", icon: "map", kind: "tool", zone: "analyze" },
    {
        id: "x.table",
        labelKey: "n.table",
        icon: "map",
        kind: "bottom",
        zone: "analyze",
        opens: "table",
    },
    {
        id: "x.dark",
        labelKey: "n.dark",
        icon: "moon",
        kind: "field",
        zone: "settings",
        control: {
            type: "switch",
            isOn: () => isOn.value,
            onToggle: () => void (isOn.value = !isOn.value),
        },
    },
    { id: "x.mute", labelKey: "n.mute", icon: "moon", kind: "field", zone: "settings" },
    {
        id: "x.alone",
        labelKey: "n.alone",
        icon: "moon",
        kind: "field",
        zone: "settings",
        control: {
            type: "choice",
            getValue: () => "fr",
            onChange: () => undefined,
            getOptions: () => [{ value: "fr", label: "Français" }],
        },
    },
];
const fn = (...ids: string[]) => ids.map((id) => ({ function: id }));
const MENU = {
    tabs: [
        { id: "see", label: "Voir", items: fn("x.layers", "x.legend", "x.ghost") },
        { id: "act", label: "Agir", items: fn("x.measure", "x.share", "x.idle", "x.late") },
    ],
    bottom: fn("x.table"),
    settings: fn("x.dark", "x.mute", "x.alone"),
};

const screen = { width: 1440, height: 900 };
const watchers = new Set<() => void>();
function resize(width: number, height = 900): void {
    Object.assign(screen, { width, height });
    for (const listener of [...watchers]) listener();
}
const escape = (): void => {
    const target = document.activeElement ?? document.body;
    target.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
    );
};
const dispatched = vi.fn();
const onAction = (e: Event): void => {
    if (e instanceof CustomEvent) dispatched(e.detail);
};

const page = (selector: string): HTMLElement => {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) throw new Error(`absent: ${selector}`);
    return el;
};
const buttonsIn = (part: string): string[] =>
    [...document.querySelectorAll<HTMLElement>(`${part} button`)]
        .filter((b) => !b.closest("[hidden]"))
        .map((b) => b.title);
const press = (title: string): HTMLElement => {
    const button = [...document.querySelectorAll<HTMLElement>("button")].find(
        (b) => b.title === title
    );
    if (!button) throw new Error(`no button: ${title}`);
    button.click();
    return button;
};
const RIBBON = ".gl-shell__ribbon";

function start(options: Partial<ShellOptions> = {}): void {
    initShell({
        glMain: page(".gl-main"),
        map: null,
        menu: MENU,
        hasThemes: false,
        hasGeolocation: false,
        hasQueue: false,
        ...options,
    });
}

beforeEach(() => {
    resize(1440);
    // The test page has no layout: an element is on screen when it is in the page.
    vi.spyOn(Element.prototype, "getClientRects").mockImplementation(function (this: Element) {
        const rects = this.closest("[hidden]") ? [] : [new DOMRect(0, 0, 10, 10)];
        return Object.assign(rects, { item: (i: number) => rects[i] ?? null });
    });
    vi.stubGlobal(
        "ResizeObserver",
        class {
            constructor(private readonly _listener: () => void) {}
            observe(): void {
                watchers.add(this._listener);
            }
            disconnect(): void {
                watchers.delete(this._listener);
            }
        }
    );
    document.body.innerHTML = `<div class="gl-page"><main class="gl-main"><div id="geoleaf-map">
        <div class="corner"><i class="before"></i><div class="gl-map-legend">L</div><i></i></div>
        <div class="gl-layer-manager">C</div><div class="maplibregl-ctrl-attrib">© OSM</div>
    </div></main></div><div class="table">T</div>`;
    const frame = page(".gl-page");
    vi.spyOn(frame, "clientWidth", "get").mockImplementation(() => screen.width);
    vi.spyOn(frame, "clientHeight", "get").mockImplementation(() => screen.height);
    G.GeoLeaf = { registry: { getAll: () => [{ id: "x", ui: { functions: FUNCTIONS } }] } };
    registerPanelPane({ id: "table", labelKey: "table", selector: ".table" });
    document.addEventListener("geoleaf:toolbar:action", onAction);
});
afterEach(() => {
    document.removeEventListener("geoleaf:toolbar:action", onAction);
    destroyShell();
    clearPanelPanes();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    dispatched.mockClear();
    watchers.clear();
    delete G.GeoLeaf;
    isOn.value = false;
});

describe("what is drawn", () => {
    it("the tabs of the menu, and the functions of the open one", () => {
        start();
        expect(buttonsIn(".gl-shell__nav")).toEqual(["Voir", "Agir"]);
        expect(buttonsIn(RIBBON)).toEqual(["n.layers", "n.legend"]);
    });

    it("no button for a panel nobody declared, a tool nobody serves or a mute setting", () => {
        start();
        press("Agir");
        expect(buttonsIn(RIBBON)).not.toContain("n.idle");
        press(getLabel("ui.shell.settings"));
        expect(page(".gl-shell__actions .gl-shell__list").textContent).toBe("n.dark");
    });

    it("a panel or a tool declared later finds its button", () => {
        start();
        registerPanelPane({ id: "nobody", labelKey: "g", selector: ".ghost" });
        expect(buttonsIn(RIBBON)).toContain("n.ghost");
        press("Agir");
        registerMapTool({ id: "x.measure", start: () => undefined, stop: () => undefined });
        expect(buttonsIn(RIBBON)).toEqual(["n.measure", "n.share", "n.late"]);
    });
});

describe("what opens says whether it is open", () => {
    it("🛑 from the start, its module not loaded yet: a plain button says nothing", () => {
        start();
        press("Agir");
        const state = (name: string) =>
            [...page(RIBBON).querySelectorAll("button")]
                .find((b) => b.title === name)
                ?.getAttribute("aria-pressed");
        expect(state("n.late")).toBe("false");
        // An action opens nothing: it has no state.
        expect(state("n.share")).toBeNull();
    });
});

describe("what a closed panel has to say", () => {
    const count = (title: string) =>
        page(`button[title="${title}"]`).querySelector(".gl-shell__count")?.firstChild?.textContent;

    it("🛑 is on its button, and on the tab that hides it", () => {
        start();
        setPaneCount("legend", { count: 2, text: "2 active filters" });
        expect([count("n.legend"), count("Voir")]).toEqual(["2", undefined]);
        press("Agir");
        expect(count("Voir")).toBe("2");
        setPaneCount("legend", null);
        expect(count("Voir")).toBeUndefined();
    });
});

describe("a panel named after the function that opens it", () => {
    it("shows its button pressed, though the function only asks for an action", () => {
        const share = document.createElement("div");
        share.className = "share";
        document.body.append(share);
        start();
        press("Agir");
        const button = () =>
            [...page(RIBBON).querySelectorAll("button")].find((b) => b.title === "n.share");
        expect(button()?.getAttribute("aria-pressed")).toBeNull();
        registerPanelPane({ id: "x.share", labelKey: "n.share", selector: ".share" });
        openPane("x.share");
        expect(button()?.getAttribute("aria-pressed")).toBe("true");
        press("n.share");
        expect(getOpenShellPanel()).toBeNull();
    });
});

describe("a map set in a page", () => {
    it("takes its layout from its frame, and keeps it while the frame is out of sight", () => {
        start();
        const layout = () => page(".gl-shell").dataset.glLayout;
        resize(600, 700);
        expect(layout()).toBe("narrow");
        resize(0, 0);
        expect(layout()).toBe("narrow");
        resize(800, 400);
        expect(layout()).toBe("landscape");
    });

    it("shows no bar when the host has its own, opens its panels, and leaves nothing behind", () => {
        start({ hasBars: false });
        const frame = page(".gl-page");
        expect(frame.classList).toContain("gl-shell--no-bars");
        expect(openShellPanel("layers")).toBe(true);
        expect(getOpenShellPanel()).toBe("layers");
        escape();
        expect(getOpenShellPanel()).toBeNull();
        destroyShell();
        expect(frame.className).toBe("gl-page");
    });
});

describe("a menu being tried", () => {
    it("takes the place of the profile's, what is open staying open, then gives it back", () => {
        start();
        const names = () =>
            [...document.querySelectorAll(".gl-shell__nav [role=tab]")].map((t) => t.textContent);
        const before = names();
        openShellPanel("layers");
        expect(setShellMenu({ tabs: [{ id: "one", label: "Seul", items: fn("x.legend") }] })).toBe(
            true
        );
        expect(names()).toEqual(["Seul"]);
        expect(getOpenShellPanel()).toBe("layers");
        setShellMenu();
        expect(names()).toEqual(before);
    });

    it("says that there is no interface to draw it", () => {
        expect(setShellMenu({ tabs: [] })).toBe(false);
    });
});

describe("panels", () => {
    it("one at a time on the left, under its name; pressed again, it closes", () => {
        start();
        const layers = press("n.layers");
        expect(getOpenShellPanel()).toBe("layers");
        expect(layers.getAttribute("aria-pressed")).toBe("true");
        expect(page(".gl-shell__pane--left h2").textContent).toBe("n.layers");
        press("n.legend");
        expect(getOpenShellPanel()).toBe("legend");
        expect(page(".gl-layer-manager").closest("[hidden]")).not.toBeNull();
        press("n.legend");
        expect(getOpenShellPanel()).toBeNull();
    });

    it("makes room for the pane, and takes it back", () => {
        start();
        const frame = page(".gl-shell");
        openShellPanel("layers");
        expect(frame.style.getPropertyValue("--gl-shell-left")).not.toBe("");
        closeShellPanel();
        expect(frame.style.getPropertyValue("--gl-shell-left")).toBe("");
    });

    it("the left button opens the first panel, then the last one shown", () => {
        start();
        press(getLabel("ui.shell.left"));
        expect(getOpenShellPanel()).toBe("layers");
        press("n.legend");
        press(getLabel("ui.shell.left"));
        press(getLabel("ui.shell.left"));
        expect(getOpenShellPanel()).toBe("legend");
    });

    it("changing tab leaves the open panel alone", () => {
        start({ openPanel: "layers" });
        press("Agir");
        expect(getOpenShellPanel()).toBe("layers");
    });

    it("a bottom function opens at the bottom, beside the left panel", () => {
        start({ openPanel: "layers" });
        press(getLabel("ui.shell.bottom"));
        expect(page(".table").closest(".gl-shell__pane--bottom")).not.toBeNull();
        expect(page(".gl-shell__pane--left").hidden).toBe(false);
    });

    it("`openPane` reaches it, and an unknown panel is refused", () => {
        start();
        expect(openPane("table")).toBe(true);
        expect(openShellPanel("nobody")).toBe(false);
    });
});

describe("the band and the bottom pane", () => {
    const BAND = ".gl-shell__band";
    const BOTTOM = ".gl-shell__pane--bottom";
    beforeEach(() => {
        const frise = document.createElement("div");
        frise.className = "frise";
        document.body.append(frise);
        registerPanelPane({ id: "frise", labelKey: "frise", selector: ".frise", isBand: true });
    });

    it("the band stands under the table, and stays when the table goes", () => {
        start();
        openPane("frise");
        expect(page(BOTTOM).querySelector(`${BAND} .frise`)).not.toBeNull();
        expect(page(BOTTOM).classList.contains("gl-is-band-alone")).toBe(true);
        openPane("table");
        expect(page(BOTTOM).classList.contains("gl-is-band-alone")).toBe(false);
        closePane("table");
        expect(page(BOTTOM).classList.contains("gl-is-open")).toBe(true);
        closePane("frise");
        expect(page(BOTTOM).classList.contains("gl-is-open")).toBe(false);
    });

    it("on a phone it stands under the map, reduced at its top while a sheet is open", () => {
        resize(390);
        start();
        openPane("frise");
        expect(page(BAND).hidden).toBe(false);
        expect(page(BAND).closest(".gl-main")).toBeNull();
        openShellPanel("layers");
        expect(page(BAND).classList.contains("gl-is-brief")).toBe(true);
        expect(page(BAND).closest(".gl-main")).not.toBeNull();
        closeShellPanel();
        expect(page(BAND).classList.contains("gl-is-brief")).toBe(false);
        page(`${BAND} .gl-shell__band-close`).click();
        expect(page(BAND).hidden).toBe(true);
    });

    it("a content may take the band's functions without closing it", () => {
        start();
        openPane("frise");
        openPane("table");
        openPane("table");
        expect(page(BAND).hidden).toBe(false);
    });

    it("its height follows the handle, by the mouse and by the keyboard, within the map's room", () => {
        start();
        openPane("table");
        const body = page(`${BOTTOM} .gl-shell__pane-body`);
        const height = () =>
            Number.parseInt(page(BOTTOM).style.getPropertyValue("--gl-shell-pane-height"));
        Object.defineProperty(body, "offsetHeight", { get: () => height() || 260 });
        Object.defineProperty(page(BOTTOM), "offsetHeight", { get: () => body.offsetHeight + 40 });
        page(BOTTOM).getBoundingClientRect = () => new DOMRect(0, 800 - 300, 1440, 300);
        page(".gl-main").getBoundingClientRect = () => new DOMRect(0, 100, 1440, 400);
        const handle = page(".gl-shell__resizer");
        handle.setPointerCapture = vi.fn();
        const point = (type: string, clientY: number, button = 0) =>
            handle.dispatchEvent(new PointerEvent(type, { clientY, button, bubbles: true }));
        point("pointerdown", 500, 2);
        point("pointermove", 400);
        expect(height()).toBeNaN();
        point("pointerdown", 500);
        point("pointerdown", 300);
        point("pointermove", 400);
        expect(height()).toBe(360);
        point("pointercancel", 0);
        point("pointermove", 100);
        expect(height()).toBe(360);
        const key = (name: string) =>
            handle.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
        key("ArrowDown");
        expect(height()).toBe(336);
        key("End");
        expect(height()).toBe(500);
        key("Home");
        expect(height()).toBe(120);
        expect(handle.getAttribute("aria-valuenow")).toBe(handle.getAttribute("aria-valuemin"));
    });
});

describe("tools and actions", () => {
    it("an action goes to its owner, with the button", () => {
        start();
        press("Agir");
        const share = press("n.share");
        expect(dispatched).toHaveBeenCalledWith({ action: "share", element: share });
    });

    /** A tool that says it runs; `isUnsaved`: with something to lose. */
    const declareTool = (isUnsaved = false) => {
        const stop = vi.fn();
        registerMapTool({
            id: "x.measure",
            start: (zone) =>
                zone.show([
                    { label: "Aire", isPressed: true, run: () => undefined },
                    { text: "12 m²" },
                ]),
            stop,
            hasUnsavedInput: () => isUnsaved,
        });
        start();
        return stop;
    };
    const LEFT = ".gl-shell__pane--left";

    it("🛑 a tool takes the left pane, under its name, and one content only stands there", () => {
        const stop = declareTool();
        press("n.layers");
        press("Agir");
        expect(getOpenShellPanel()).toBe("layers");
        press("n.measure");
        expect(getOpenShellPanel()).toBeNull();
        expect(page(`${LEFT} h2`).textContent).toBe("n.measure");
        expect(page(`${LEFT} .gl-shell__options`).textContent).toBe("Aire12 m²");
        expect(document.querySelector(`${RIBBON} .gl-shell__options`)).toBeNull();
        press("Voir");
        expect(stop).not.toHaveBeenCalled();
        press("n.legend");
        expect(stop).toHaveBeenCalledOnce();
        expect(getOpenShellPanel()).toBe("legend");
        expect(page(".gl-shell__options").hidden).toBe(true);
    });

    it("its close button, and its own button, stop it and close the pane", () => {
        const stop = declareTool();
        press("Agir");
        press("n.measure");
        page(`${LEFT} [data-gl-function="shell.close"]`).click();
        expect(stop).toHaveBeenCalledOnce();
        expect(page(".gl-shell").style.getPropertyValue("--gl-shell-left")).toBe("");
        press("n.measure");
        press("n.measure");
        expect(stop).toHaveBeenCalledTimes(2);
    });

    it("an unsaved input keeps the pane until the user gives it up", () => {
        const stop = declareTool(true);
        press("Agir");
        press("n.measure");
        openShellPanel("legend");
        expect(getOpenShellPanel()).toBeNull();
        press(getLabel("ui.shell.unsaved_keep"));
        expect(page(".gl-shell__options").textContent).toBe("Aire12 m²");
        openShellPanel("legend");
        press(getLabel("ui.shell.unsaved_drop"));
        expect(stop).toHaveBeenCalledOnce();
        expect(getOpenShellPanel()).toBe("legend");
    });

    it("🛑 a function beside the tabs opens its panel whichever tab is open", () => {
        start({
            menu: { ...MENU, tabs: MENU.tabs.slice(1), main: fn("x.legend") },
        });
        const direct = page('.gl-shell__nav [data-gl-function="x.legend"]');
        expect(direct.closest('[role="tablist"]')).toBeNull();
        direct.click();
        expect(getOpenShellPanel()).toBe("legend");
        expect(direct.getAttribute("aria-pressed")).toBe("true");
        direct.click();
        expect(getOpenShellPanel()).toBeNull();
    });

    it("a switch of the settings says its state and changes it", () => {
        start();
        press(getLabel("ui.shell.settings"));
        const control = page("[role='switch']");
        expect(control.getAttribute("aria-checked")).toBe("false");
        control.click();
        expect(control.getAttribute("aria-checked")).toBe("true");
    });
});

describe("the card", () => {
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(null)));

    it("opens and closes the right pane with it", async () => {
        const card = document.createElement("div");
        card.className = "gl-poi-sidepanel open";
        document.body.append(card);
        start();
        await nextFrame();
        expect(card.closest(".gl-shell__pane--right")).not.toBeNull();
        expect(page(".gl-shell__pane--right").hidden).toBe(false);
        card.classList.remove("open");
        await nextFrame();
        await nextFrame();
        expect(page(".gl-shell__pane--right").hidden).toBe(true);
    });

    it("🛑 gives the focus to the name of the entity, not to « Close »", async () => {
        const card = document.createElement("div");
        card.className = "gl-poi-sidepanel open";
        card.innerHTML = '<h2 class="gl-poi-sidepanel__title">Papangue</h2>';
        document.body.append(card);
        start();
        await nextFrame();
        expect(document.activeElement?.textContent).toBe("Papangue");
    });

    it("the pane opened without one says what to do", () => {
        start();
        press(getLabel("ui.shell.right_card"));
        expect(page(".gl-shell__pane--right .gl-shell__hint").hidden).toBe(false);
    });
});

describe("the page", () => {
    it("hides the interface, and only its own button brings it back", () => {
        start();
        press(getLabel("ui.shell.hide"));
        expect(page(".gl-page").classList.contains("gl-shell--bare")).toBe(true);
        press(getLabel("ui.shell.show"));
        expect(page(".gl-page").classList.contains("gl-shell--bare")).toBe(false);
    });

    it("is given back exactly as it was", () => {
        const before = document.body.innerHTML;
        start();
        openShellPanel("legend");
        openShellPanel("layers");
        openPane("table");
        expect(document.body.innerHTML).not.toBe(before);
        destroyShell();
        expect(
            document.body.innerHTML.replace(' class="gl-page" style=""', ' class="gl-page"')
        ).toBe(before);
    });
});

describe("the four layouts", () => {
    const layout = () => page(".gl-shell").dataset.glLayout;

    it.each([
        [1100, 700, "wide"],
        [1099, 700, "medium"],
        [768, 1000, "medium"],
        [767, 700, "narrow"],
        [844, 390, "landscape"],
        [320, 480, "narrow"],
        [1440, 450, "wide"],
    ])("%i × %i is %s", (width, height, expected) => {
        resize(width, height);
        start();
        expect(layout()).toBe(expected);
    });

    it("a tablet has its functions and its tabs at the foot, a computer at the top", () => {
        const isAfterMap = (part: string): boolean =>
            Boolean(
                page(".gl-main").compareDocumentPosition(page(part)) &
                Node.DOCUMENT_POSITION_FOLLOWING
            );
        resize(1024, 768);
        start();
        expect([RIBBON, ".gl-shell__nav"].map(isAfterMap)).toEqual([true, true]);
        resize(1440, 900);
        expect([RIBBON, ".gl-shell__nav"].map(isAfterMap)).toEqual([false, false]);
    });

    it("the fields on the map come after a message and before the map itself", () => {
        const main = page(".gl-main");
        const message = document.createElement("div");
        const map = document.createElement("div");
        main.replaceChildren(message, map);
        resize(390, 800);
        const getZoom = (): number => 1;
        start({ map: { getZoom, setZoom: vi.fn(), getContainer: () => map } });
        const fields = page(".gl-shell__map-fields");
        expect([...main.children].slice(0, 3)).toEqual([message, fields, map]);
    });

    it("a low phone screen — a page zoomed in four times — keeps one row, and a list for the rest", () => {
        const row = () => page(".gl-shell__ribbon .gl-shell__strip-row");
        const shown = () =>
            [...row().children].filter((c) => c instanceof HTMLElement && !c.hidden);
        resize(390, 800);
        start();
        const all = shown().length;
        expect(all).toBeGreaterThan(2);
        // Room for two, « More » included.
        resize(160, 256);
        expect(shown()).toHaveLength(1);
        resize(390, 800);
        expect(shown()).toHaveLength(all);
    });

    it("keeps the open panel, the tab and the running tool when the window changes", () => {
        const stop = vi.fn();
        const input = document.createElement("input");
        registerMapTool({
            id: "x.measure",
            start: (zone) => zone.show([{ element: input }]),
            stop,
        });
        start();
        openPane("table");
        press("Agir");
        press("n.measure");
        input.value = "typed";
        resize(900);
        resize(1300);
        expect(getOpenShellPanel()).toBe("table");
        expect(buttonsIn(RIBBON)).toContain("n.share");
        expect(page(".gl-shell__options input")).toBe(input);
        expect(input.value).toBe("typed");
        expect(stop).not.toHaveBeenCalled();
    });

    it("the sheet of a phone says how high it stands, and takes it back once closed", () => {
        const told = () => document.body.style.getPropertyValue("--gl-shell-sheet-top");
        resize(400);
        start();
        openShellPanel("layers");
        expect(told()).not.toBe("");
        closeShellPanel();
        expect(told()).toBe("");
        openShellPanel("layers");
        resize(1300);
        expect(told()).toBe("");
    });

    it("a tablet lays the side pane over the map; the bottom one still pushes it", () => {
        resize(900);
        start();
        openShellPanel("layers");
        openPane("table");
        expect(page(".gl-shell").style.getPropertyValue("--gl-shell-left")).toBe("");
        expect(page(".gl-shell").style.getPropertyValue("--gl-shell-bottom")).not.toBe("");
        expect(page(".gl-shell__pane--left").hidden).toBe(false);
    });

    it("a tablet shows one side pane at a time", () => {
        resize(900);
        start();
        openShellPanel("layers");
        press(getLabel("ui.shell.right_card"));
        expect(getOpenShellPanel()).toBeNull();
        openShellPanel("layers");
        expect(page(".gl-shell__pane--right").hidden).toBe(true);
    });

    it("a phone shows one content at a time, the bottom functions in the first tab", () => {
        resize(390);
        start({ openPanel: "layers" });
        expect(getOpenShellPanel()).toBeNull();
        expect(buttonsIn(RIBBON)).toEqual(["n.layers", "n.legend", "n.table"]);
        press("n.layers");
        press("n.table");
        expect(getOpenShellPanel()).toBe("table");
        expect(page(".gl-shell__pane--left").hidden).toBe(true);
    });

    it("a field a module builds stands in the ribbon, then at the top of a phone's map", () => {
        const find: MenuFunctionDeclaration = {
            id: "x.find",
            labelKey: "n.find",
            icon: "search",
            kind: "field",
            zone: "explore",
            control: { type: "element", selector: ".find" },
        };
        G.GeoLeaf = {
            registry: { getAll: () => [{ id: "x", ui: { functions: [...FUNCTIONS, find] } }] },
        };
        const menu = { tabs: [{ id: "see", label: "Voir", items: fn("x.find", "x.layers") }] };
        start({ menu });
        // Its module builds it later.
        const field = document.createElement("div");
        field.className = "find";
        field.innerHTML = "<input>";
        document.body.append(field);
        return vi.waitFor(() => {
            expect(field.closest(RIBBON)).not.toBeNull();
            page(".find input").focus();
            resize(390);
            expect(field.closest(".gl-main .gl-shell__map-fields")).not.toBeNull();
            expect(buttonsIn(RIBBON)).toEqual(["n.layers"]);
            resize(1440);
            expect(field.closest(RIBBON)).not.toBeNull();
            expect(page(".gl-shell__map-fields").childElementCount).toBe(0);
            destroyShell();
            expect(field.parentElement).toBe(document.body);
        });
    });

    it("a sheet is told what the keyboard covers of the map", () => {
        const viewport = Object.assign(new EventTarget(), { offsetTop: 0, height: 500, scale: 1 });
        vi.stubGlobal("visualViewport", viewport);
        page(".gl-main").getBoundingClientRect = () => new DOMRect(0, 50, 390, 700);
        resize(390);
        start();
        const covered = () => page(".gl-shell").style.getPropertyValue("--gl-shell-keyboard");
        viewport.dispatchEvent(new Event("resize"));
        expect(covered()).toBe("250px");
        // A page zoomed in by the reader is not a keyboard.
        viewport.scale = 2;
        viewport.dispatchEvent(new Event("resize"));
        expect(covered()).toBe("0px");
    });

    it("closes the panel named, and it alone", () => {
        start();
        openShellPanel("layers");
        openShellPanel("table");
        closePane("legend");
        // Of the two, the one opened last.
        expect(getOpenShellPanel()).toBe("table");
        closePane("table");
        expect(getOpenShellPanel()).toBe("layers");
        closePane();
        expect(getOpenShellPanel()).toBeNull();
    });

    it("🛑 the sheet of a tool leaves the map usable, and steps aside instead of closing", () => {
        const stop = vi.fn();
        registerMapTool({ id: "x.measure", start: () => undefined, stop });
        resize(390);
        start();
        press("n.layers");
        press("Agir");
        press("n.measure");
        expect(getOpenShellPanel()).toBeNull();
        const pane = page(".gl-shell__pane--left");
        expect(pane.dataset.glSize).toBe("fit");
        expect(page(".gl-shell").style.getPropertyValue("--gl-shell-bottom")).not.toBe("");
        expect(setShellPaneSize("peek")).toBe(true);
        expect(pane.dataset.glSize).toBe("peek");
        expect(stop).not.toHaveBeenCalled();
        openShellPanel("legend");
        expect(stop).toHaveBeenCalledOnce();
        expect(pane.dataset.glSize).toBe("half");
    });

    it("a sheet has three heights; the lowest alone takes room from the map", () => {
        resize(390);
        start();
        expect(setShellPaneSize("peek")).toBe(false);
        press("n.layers");
        const pane = page(".gl-shell__pane--left");
        const room = () => page(".gl-shell").style.getPropertyValue("--gl-shell-bottom");
        expect(pane.dataset.glSize).toBe("half");
        expect(room()).toBe("");
        expect(setShellPaneSize("peek")).toBe(true);
        expect(room()).not.toBe("");
        const handle = page(".gl-shell__pane--left .gl-shell__handle");
        handle.click();
        expect(pane.dataset.glSize).toBe("full");
        expect(handle.getAttribute("aria-expanded")).toBe("true");
        press("n.layers");
        expect(room()).toBe("");
        resize(1440);
        openShellPanel("layers");
        expect(setShellPaneSize("peek")).toBe(false);
    });

    it("a phone reads the scale in the settings, and the bar has it back", () => {
        resize(390);
        start();
        press(getLabel("ui.shell.settings"));
        expect(page(".gl-shell__scale").closest(".gl-shell__list")).not.toBeNull();
        resize(1440);
        expect(page(".gl-shell__scale").closest(".gl-shell__status")).not.toBeNull();
    });
});

describe("the keyboard", () => {
    it("Escape closes what was opened last, one press each", () => {
        const stop = vi.fn();
        registerMapTool({ id: "x.measure", start: () => undefined, stop });
        start();
        press("Agir");
        press("n.measure");
        openPane("table");
        escape();
        expect(getOpenShellPanel()).toBeNull();
        expect(stop).not.toHaveBeenCalled();
        escape();
        expect(stop).toHaveBeenCalledOnce();
    });

    it("Escape on an open list closes the list alone", () => {
        start();
        openShellPanel("layers");
        press(getLabel("ui.shell.settings"));
        escape();
        expect(document.querySelector(".gl-shell__list")).toBeNull();
        expect(getOpenShellPanel()).toBe("layers");
    });

    it("the focus goes to the pane a button opened, and back to that button", () => {
        start();
        const legend = page(`${RIBBON} [title='n.legend']`);
        legend.focus();
        legend.click();
        expect(document.activeElement).toBe(page(".gl-shell__pane--left h2"));
        escape();
        expect(document.activeElement).toBe(legend);
    });

    it("a panel the application opens leaves the focus where it is", () => {
        start();
        openShellPanel("legend");
        expect(document.activeElement).toBe(document.body);
    });

    it("the button gone, the focus goes to the open tab", () => {
        start();
        const legend = page(`${RIBBON} [title='n.legend']`);
        legend.focus();
        legend.click();
        press("Agir");
        // The tool the tab started, then the panel.
        escape();
        escape();
        expect(document.activeElement).toBe(page("[role='tab'][aria-selected='true']"));
    });

    it("the arrows move along the tabs, which are one stop for the Tab key", () => {
        start();
        const [first, second] = document.querySelectorAll<HTMLElement>("[role='tab']");
        first?.focus();
        first?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
        expect(document.activeElement).toBe(second);
        expect([first?.tabIndex, second?.tabIndex]).toEqual([-1, 0]);
        expect(second?.getAttribute("aria-selected")).toBe("false");
    });
});
