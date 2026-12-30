/*!
 * @geoleaf-plugins/studio — the menu tab
 * © 2026 Mattieu Pottier — MIT License
 *
 * The menu is composed by the gestures an author makes, on a page whose interface is a fake: what
 * is held here is what the menu file receives, and what the page is asked to draw.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
    createEmptyDraft,
    type JsonObject,
    loadMenuFunctions,
    materialize,
    MENU_FILE,
    setMenu,
    startMenu,
} from "@geoleaf/profile-kit";

import { clearMenuPreview } from "../adapters/menu-preview.js";
import { createController } from "../app/controller.js";
import langEn from "../lang/lang-en.js";
import { SHARED_WORDS } from "../lang/shared-words.js";
import { createMemoryAssetStore } from "../services/persistence.js";
import { buildShell } from "../ui/shell.js";

/** The words of the core this tab reads. */
const CORE: Record<string, string> = {
    "common.add": "Add",
    "ui.menu.tab.explore": "Explore",
    "aria.toolbar.layers": "Layers",
};
const getLabel = (key: string): string => {
    const word = SHARED_WORDS[key] ?? key;
    return CORE[word] ?? (langEn as Record<string, string>)[word] ?? word;
};

const drawMenu = vi.fn((_menu?: unknown) => true);

function open(menu: JsonObject | null) {
    const parts = buildShell({ newProfile() {}, openProfile() {}, undo() {}, redo() {} });
    document.body.append(parts.root);
    const autosave = {
        schedule: vi.fn(),
        flush: async () => undefined,
        hold() {},
        release() {},
        forget: async () => undefined,
    };
    const draft = createEmptyDraft("demo");
    const controller = createController(
        parts,
        autosave,
        createMemoryAssetStore(),
        menu ? setMenu(menu).apply(draft) : draft
    );
    parts.tabs.querySelector<HTMLElement>("#gl-studio-tab-core")?.click();
    parts.tabs.querySelector<HTMLElement>("#gl-studio-tab-core--menu")?.click();
    const byId = <T extends HTMLElement>(id: string): T => {
        const el = document.getElementById(`gl-studio-menu-${id}`);
        if (!el) throw new Error(`no ${id}`);
        return el as T;
    };
    return {
        controller,
        byId,
        panel: parts.panel,
        click: (id: string) => byId(id).click(),
        type: (id: string, value: string) => {
            const input = byId<HTMLInputElement>(id);
            input.value = value;
            input.dispatchEvent(new Event("change"));
        },
        written: () => {
            const file = controller.draft().files.get(MENU_FILE);
            return file ? materialize(file, () => undefined) : null;
        },
    };
}

const MENU: JsonObject = {
    defaultTab: "see",
    _comment: "kept",
    tabs: [
        {
            id: "see",
            label: "Voir",
            items: [{ function: "core.layers" }, { separator: true }, { function: "legend.panel" }],
        },
        { id: "act", label: "Agir", items: [{ function: "acme.tool" }] },
    ],
};

beforeEach(async () => {
    vi.stubGlobal("GeoLeaf", { I18n: { getLabel }, UI: { setMenu: drawMenu } });
    await loadMenuFunctions();
});
afterEach(() => {
    clearMenuPreview();
    drawMenu.mockClear();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
});

/** The functions are fetched when the tab first shows. */
const ready = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("a profile without a menu file", () => {
    it("starts from the default menu, and goes back to it", async () => {
        const studio = open(null);
        await ready();
        studio.click("compose");
        const menu = studio.written();
        expect(menu).toMatchObject({ defaultTab: "explore" });
        expect(menu?.["tabs"]).toHaveLength(4);
        // The tabs the core names carry no name: it follows the language of the interface.
        expect(JSON.stringify(menu)).not.toContain('"label"');
        expect(studio.byId<HTMLInputElement>("tab-0-label").placeholder).toBe("Explore");
        studio.click("default");
        expect(studio.written()).toBeNull();
        studio.controller.undo();
        expect(studio.written()).toEqual(menu);
    });

    it("the default menu holds every function once", async () => {
        const functions = await loadMenuFunctions();
        const text = JSON.stringify(startMenu(functions));
        for (const { id } of functions) expect(text.split(`"${id}"`)).toHaveLength(2);
    });
});

describe("a menu", () => {
    it("shows each function by its name, an unknown one by its identifier", async () => {
        const studio = open(MENU);
        await ready();
        expect(studio.byId<HTMLInputElement>("tab-0-0-name").placeholder).toBe("Layers");
        expect(studio.byId<HTMLInputElement>("tab-1-0-name").placeholder).toBe("acme.tool");
    });

    it("renames, moves, takes away and adds, the rest of the file untouched", async () => {
        const studio = open(MENU);
        await ready();
        studio.type("tab-0-0-name", "  Mes couches ");
        studio.click("tab-0-2-up");
        expect(document.activeElement?.id).toBe("gl-studio-menu-tab-0-1-up");
        studio.click("tab-0-2-remove");
        studio.byId<HTMLSelectElement>("tab-1-pick").value = "print.panel";
        studio.click("tab-1-add");
        expect(studio.written()).toEqual({
            defaultTab: "see",
            _comment: "kept",
            tabs: [
                {
                    id: "see",
                    label: "Voir",
                    items: [
                        { function: "core.layers", label: "Mes couches" },
                        { function: "legend.panel" },
                    ],
                },
                {
                    id: "act",
                    label: "Agir",
                    items: [{ function: "acme.tool" }, { function: "print.panel" }],
                },
            ],
        });
        studio.type("tab-0-0-name", "");
        expect(JSON.stringify(studio.written())).not.toContain("Mes couches");
    });

    it("offers a function once: what a tab holds is offered by none", async () => {
        const studio = open(MENU);
        await ready();
        const offered = [...studio.byId<HTMLSelectElement>("tab-1-pick").options];
        const ids = offered.map((o) => o.value);
        expect(ids).toContain("print.panel");
        expect(ids).not.toContain("core.layers");
        expect(ids).not.toContain("table.panel");
    });

    it("adds a tab under an identifier of its own, and picks the one open at start", async () => {
        const studio = open({ tabs: [{ id: "tab-2", label: "A", items: [] }] });
        await ready();
        studio.click("add-tab");
        studio.type("start", "tab-3");
        expect(studio.written()).toMatchObject({
            defaultTab: "tab-3",
            tabs: [{ id: "tab-2" }, { id: "tab-3", label: "New tab" }],
        });
        studio.type("tab-0-label", "   ");
        expect(studio.written()).toMatchObject({ tabs: [{ label: "A" }, {}] });
    });

    it("shows a hostile name as text", async () => {
        const studio = open({ tabs: [{ id: "x", label: "<img src=x>", items: [] }] });
        await ready();
        expect(studio.panel.querySelector("img")).toBeNull();
        expect(studio.panel.querySelector("legend")?.textContent).toBe("<img src=x>");
    });
});

describe("the preview", () => {
    it("follows every change, and gives the page its own menu back", async () => {
        const studio = open(MENU);
        await ready();
        studio.type("tab-0-label", "Avant");
        expect(drawMenu).not.toHaveBeenCalled();
        studio.click("preview");
        expect(studio.byId("preview").getAttribute("aria-pressed")).toBe("true");
        studio.type("tab-0-label", "Regarder");
        expect(drawMenu).toHaveBeenLastCalledWith(studio.written());
        studio.controller.undo();
        expect(JSON.stringify(drawMenu.mock.lastCall)).toContain("Avant");
        studio.click("preview");
        expect(drawMenu.mock.lastCall).toEqual([undefined]);
    });

    it("says so when the page has no interface", async () => {
        const studio = open(MENU);
        await ready();
        drawMenu.mockReturnValueOnce(false);
        studio.click("preview");
        expect(studio.byId("preview").getAttribute("aria-pressed")).toBe("false");
    });
});
