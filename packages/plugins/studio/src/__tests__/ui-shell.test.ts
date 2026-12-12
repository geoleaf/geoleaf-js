/*!
 * @geoleaf-plugins/studio — the window: tabs, keyboard, panel, undo
 * © 2026 Mattieu Pottier — MIT License
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createController, type Controller } from "../app/controller.js";
import { addLayer } from "../domain/commands/structure.js";
import { createEmptyDraft } from "../domain/draft.js";
import { type Autosave, createMemoryAssetStore } from "../services/persistence.js";
import { registerFormComponents } from "../ui/param-field.js";
import { buildShell, type ShellParts } from "../ui/shell.js";

// The application registers them at start; the controller drawn alone here needs them too, as
// soon as a file tab draws its form.
beforeAll(() => registerFormComponents());

const saved: unknown[] = [];
const autosave: Autosave = {
    schedule: (draft) => void saved.push(draft),
    flush: () => Promise.resolve(),
    forget: () => Promise.resolve(),
    hold: () => undefined,
    release: () => undefined,
};
const noop = (): void => undefined;

let parts: ShellParts;
let controller: Controller;

function tabs(depth: number): HTMLElement[] {
    const bar = parts.tabs.querySelectorAll(".gl-studio-tabbar")[depth];
    return [...(bar?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])];
}
function selected(depth: number): string | undefined {
    return (
        tabs(depth).find((t) => t.getAttribute("aria-selected") === "true")?.textContent ??
        undefined
    );
}
function press(target: HTMLElement, key: string, init: KeyboardEventInit = {}): void {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, ...init }));
}
function submitNew(kind: "layer" | "module", id: string): void {
    const input = parts.panel.querySelector<HTMLInputElement>(`#gl-studio-new-${kind}`)!;
    input.value = id;
    input.form!.dispatchEvent(new Event("submit", { cancelable: true }));
}
function clickTab(depth: number, text: string): void {
    tabs(depth)
        .find((t) => t.textContent?.startsWith(text) || t.getAttribute("aria-label") === text)
        ?.click();
}

beforeEach(() => {
    saved.length = 0;
    parts = buildShell(document.body, {
        newProfile: noop,
        openProfile: noop,
        undo: () => controller.undo(),
        redo: () => controller.redo(),
        close: noop,
    });
    controller = createController(
        parts,
        autosave,
        createMemoryAssetStore(),
        createEmptyDraft("demo")
    );
});

afterEach(() => {
    document.body.replaceChildren();
});

describe("tabs mirror the profile tree", () => {
    it("opens on the profile tab, with one tab in the tab order", () => {
        expect(tabs(0).map((t) => t.textContent)).toEqual([
            "studio.tab.profile",
            "core",
            "plugins",
            "layers",
            "icons",
            "studio.tab.validation",
            "studio.tab.export",
        ]);
        expect(tabs(0).filter((t) => t.tabIndex === 0)).toHaveLength(1);
        expect(parts.panel.getAttribute("aria-labelledby")).toBe(tabs(0)[0]?.id);
        expect(parts.panel.textContent).toContain("profile.json");
    });

    it("adds a layer from the + tab: its tab appears and is selected", () => {
        clickTab(0, "layers");
        clickTab(1, "studio.tab.addLayer");
        submitNew("layer", "sites");
        expect(tabs(1).map((t) => t.textContent?.replace(/●.*/, ""))).toContain("sites");
        expect(selected(1)).toMatch(/^sites/);
        expect(selected(2)).toMatch(/^studio\.tab\.layerConfig/);
        expect(saved).toHaveLength(1);
        expect(parts.status.textContent).toBe("studio.status.modified");
    });

    it("refuses an invalid or taken identifier, says why, and adds nothing", () => {
        clickTab(0, "plugins");
        submitNew("module", "Bad Id");
        const input = parts.panel.querySelector<HTMLInputElement>("#gl-studio-new-module")!;
        expect(input.getAttribute("aria-invalid")).toBe("true");
        expect(parts.panel.querySelector(".gl-studio-error")?.textContent).toBe(
            "studio.id.invalid"
        );
        expect(input.getAttribute("aria-describedby")).toContain("gl-studio-new-module-error");
        submitNew("module", "table");
        clickTab(1, "studio.tab.addModule");
        submitNew("module", "table");
        expect(parts.panel.querySelector(".gl-studio-error")?.textContent).toBe("studio.id.taken");
        expect(saved).toHaveLength(1);
    });

    it("marks a modified file's tab, its folder's tab, and drops the mark on undo", () => {
        clickTab(0, "plugins");
        submitNew("module", "table");
        expect(tabs(0).find((t) => t.textContent?.startsWith("plugins"))?.textContent).toContain(
            "studio.mark.modified"
        );
        controller.undo();
        expect(parts.tabs.querySelector(".gl-studio-mark")).toBeNull();
        expect(parts.statusLine.textContent).toBe("studio.undo.done");
        controller.redo();
        expect(parts.statusLine.textContent).toBe("studio.redo.done");
        expect(selected(1)).toMatch(/^table/);
    });

    it("removes a layer from its config tab, and the route falls back", () => {
        controller.load(addLayer("sites").apply(createEmptyDraft("demo")));
        clickTab(0, "layers");
        clickTab(1, "sites");
        parts.panel.querySelector<HTMLButtonElement>(".gl-studio-btn--danger")!.click();
        expect(tabs(1).map((t) => t.textContent)).not.toContain("sites");
        expect(selected(1)).toBe("studio.tab.allLayers");
        expect(parts.panel.textContent).toContain("studio.panel.none");
    });

    it("lists the layers on the overview tab", () => {
        controller.load(addLayer("sites").apply(createEmptyDraft("demo")));
        clickTab(0, "layers");
        const labels = [...parts.panel.querySelectorAll(".gl-studio-order__label")];
        expect(labels.map((label) => label.textContent)).toEqual(["sites"]);
    });

    it("removes a module from its tab", () => {
        clickTab(0, "plugins");
        submitNew("module", "table");
        parts.panel.querySelector<HTMLButtonElement>(".gl-studio-btn--danger")!.click();
        expect(tabs(1).map((t) => t.textContent)).toEqual(["+"]);
    });
});

describe("keyboard — WAI-ARIA tabs", () => {
    it("arrows, Home and End move the selection and the focus", () => {
        tabs(0)[0]!.focus();
        press(tabs(0)[0]!, "ArrowRight");
        expect(selected(0)).toBe("core");
        expect(document.activeElement?.textContent).toBe("core");
        press(document.activeElement as HTMLElement, "End");
        expect(selected(0)).toBe("studio.tab.export");
        press(document.activeElement as HTMLElement, "ArrowRight");
        expect(selected(0)).toBe("studio.tab.profile");
        press(document.activeElement as HTMLElement, "Home");
        expect(selected(0)).toBe("studio.tab.profile");
        press(document.activeElement as HTMLElement, "x");
        expect(selected(0)).toBe("studio.tab.profile");
    });

    it("Ctrl+Z and Ctrl+Y undo and redo, but not while typing in a field", () => {
        clickTab(0, "plugins");
        submitNew("module", "table");
        press(parts.panel, "z", { ctrlKey: true });
        expect(parts.statusLine.textContent).toBe("studio.undo.done");
        press(parts.panel, "y", { ctrlKey: true });
        expect(parts.statusLine.textContent).toBe("studio.redo.done");
        clickTab(1, "studio.tab.addModule");
        // Another tab: the line no longer speaks of the last action.
        expect(parts.statusLine.textContent).toBe("");
        const input = parts.panel.querySelector<HTMLInputElement>("#gl-studio-new-module")!;
        press(input, "z", { ctrlKey: true });
        expect(parts.statusLine.textContent).toBe("");
        expect(parts.undo.getAttribute("aria-disabled")).toBe("false");
        press(parts.panel, "z", { ctrlKey: true, shiftKey: true });
        expect(parts.statusLine.textContent).toBe("");
    });

    it("says undo and redo are unavailable when they are", () => {
        expect(parts.undo.getAttribute("aria-disabled")).toBe("true");
        expect(parts.redo.getAttribute("aria-disabled")).toBe("true");
        controller.undo();
        expect(parts.statusLine.textContent).toBe("");
    });

    it("offers the same entries in a select, which navigates", () => {
        const select = parts.tabs.querySelector<HTMLSelectElement>("#gl-studio-tabselect-0")!;
        expect([...select.options].map((o) => o.value)).toEqual([
            "profile",
            "core",
            "plugins",
            "layers",
            "icons",
            "_validation",
            "_export",
        ]);
        select.value = "plugins";
        select.dispatchEvent(new Event("change"));
        expect(selected(0)).toBe("plugins");
        const sub = parts.tabs.querySelector<HTMLSelectElement>("#gl-studio-tabselect-1")!;
        expect([...sub.options].map((o) => o.textContent)).toEqual(["+ studio.tab.addModule"]);
    });
});
