/*!
 * @geoleaf-plugins/studio — the layer tabs: the « + » form, the configuration form
 * © 2026 Mattieu Pottier — MIT License
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { createController } from "../app/controller.js";
import { addLayer } from "../domain/commands/structure.js";
import { addStyle } from "../domain/commands/style-set.js";
import { createEmptyDraft, createFile, type ProfileDraft } from "../domain/draft.js";
import { materialize } from "../domain/materialize.js";
import { loadDescriptor } from "../services/descriptor.js";
import { type Autosave, createMemoryAssetStore } from "../services/persistence.js";
import { registerFormComponents } from "../ui/param-field.js";
import { buildShell, type ShellParts } from "../ui/shell.js";

beforeAll(() => registerFormComponents());
afterEach(() => document.body.replaceChildren());

const HOSTILE = '<img src=x onerror="globalThis.__studioPwned=1">';

function withThemes(): ProfileDraft {
    const empty = createEmptyDraft("demo");
    const themes = createFile("config/core/themes.json", {
        themes: [
            { id: "base", layers: [] },
            { id: HOSTILE, layers: [] },
        ],
    });
    return { ...empty, files: new Map([...empty.files, [themes.path, themes]]) };
}

async function open(draft: ProfileDraft, route: readonly string[]) {
    const saved: ProfileDraft[] = [];
    const noop = (): void => undefined;
    const parts: ShellParts = buildShell(document.body, {
        newProfile: noop,
        openProfile: noop,
        undo: noop,
        redo: noop,
        close: noop,
    });
    const autosave: Autosave = {
        schedule: (d) => void saved.push(d),
        flush: () => Promise.resolve(),
        forget: () => Promise.resolve(),
        hold: () => undefined,
        release: () => undefined,
    };
    const controller = createController(parts, autosave, createMemoryAssetStore(), draft);
    for (const label of route) {
        [...parts.tabs.querySelectorAll<HTMLElement>('[role="tab"]')]
            .find((t) => t.textContent === label || t.getAttribute("aria-label") === label)!
            .click();
    }
    await loadDescriptor();
    await Promise.resolve();
    return { parts, controller, saved };
}

describe("the « + » tab of layers", () => {
    it("names the layer and places it in the checked themes", async () => {
        const { parts, saved } = await open(withThemes(), ["layers", "studio.tab.addLayer"]);
        const boxes = [...parts.panel.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
        expect(boxes.map((b) => b.value)).toEqual(["base", HOSTILE]);
        expect(document.querySelector("img")).toBeNull();
        boxes[0]!.checked = true;
        parts.panel.querySelector<HTMLInputElement>("#gl-studio-new-layer")!.value = "sites";
        parts.panel.querySelector<HTMLInputElement>("#gl-studio-new-layer-label")!.value = "Sites";
        parts.panel.querySelector("form")!.dispatchEvent(new Event("submit", { cancelable: true }));
        const draft = saved.at(-1)!;
        const json = (path: string) => materialize(draft.files.get(path)!, () => undefined);
        expect(json("layers/sites/sites_config.json")["label"]).toBe("Sites");
        expect(json("config/core/layers.json")["layers"]).toEqual([
            { id: "sites", configFile: "layers/sites/sites_config.json" },
        ]);
        expect(json("config/core/themes.json")["themes"]).toEqual([
            { id: "base", layers: [{ id: "sites", visible: true, style: "default" }] },
            { id: HOSTILE, layers: [] },
        ]);
        expect(json("layers/sites/sites_config.json")["styles"]).toMatchObject({
            available: [{ id: "default", label: "studio.style.defaultLabel" }],
        });
        // A first style that reads on any basemap, not the map's pale defaults.
        expect(json("layers/sites/styles/default.json")).toEqual({
            id: "default",
            style: {
                fillColor: "#2b6cb0",
                fillOpacity: 0.7,
                color: "#1a365d",
                weight: 2,
                radius: 6,
            },
        });
        expect((globalThis as { __studioPwned?: number }).__studioPwned).toBeUndefined();
    });

    it("says so when the profile declares no theme", async () => {
        const { parts } = await open(createEmptyDraft("demo"), ["layers", "studio.tab.addLayer"]);
        expect(parts.panel.querySelector('input[type="checkbox"]')).toBeNull();
        expect(parts.panel.textContent).toContain("studio.form.layerNoTheme");
    });
});

describe("the configuration tab of a layer", () => {
    it("leaves the source to the Data tab, and the styles block read-only", async () => {
        const { parts } = await open(createEmptyDraft("demo"), ["layers", "studio.tab.addLayer"]);
        parts.panel.querySelector<HTMLInputElement>("#gl-studio-new-layer")!.value = "sites";
        parts.panel.querySelector("form")!.dispatchEvent(new Event("submit", { cancelable: true }));
        await Promise.resolve();
        const keys = [...parts.panel.querySelectorAll<HTMLElement>("[data-key]")].map(
            (el) => el.dataset["key"]
        );
        expect(keys).toContain("label");
        expect(keys).toContain("join.table.url");
        expect(keys.filter((k) => /^(?:data\.|inlineData\.|plugin$)/.test(k ?? ""))).toEqual([]);
        expect(parts.panel.textContent).toContain("studio.panel.layerKeys");
        const switchOf = (key: string) =>
            parts.panel.querySelector<HTMLInputElement>(
                `[data-key="${key}"] .gl-studio-param__switch`
            );
        expect(switchOf("styles.default")!.disabled).toBe(true);
        expect(switchOf("id")!.disabled).toBe(true);
        expect(switchOf("label")!.disabled).toBe(false);
    });
});

describe("the tab of a style", () => {
    function withStyle(content: Record<string, unknown>): ProfileDraft {
        const base = addLayer("sites").apply(createEmptyDraft("demo"));
        const style = createFile("layers/sites/styles/default.json", content as never);
        return { ...base, files: new Map([...base.files, [style.path, style]]) };
    }
    const route = ["layers", "sites", "studio.tab.layerStyles", "default.json"];
    const switchOf = (parts: ShellParts, key: string) =>
        parts.panel.querySelector<HTMLInputElement>(`[data-key="${key}"] .gl-studio-param__switch`);

    it("draws the style's keys from the descriptor, its id read-only", async () => {
        const { parts } = await open(withStyle({ id: "default", style: {} }), route);
        expect(switchOf(parts, "style.fillColor")!.disabled).toBe(false);
        expect(switchOf(parts, "label.enabled")!.disabled).toBe(false);
        expect(switchOf(parts, "id")!.disabled).toBe(true);
        expect(parts.panel.querySelector('[data-key="style.lineColor"]')).toBeNull();
    });

    it("holds the label block read-only under a name written as a string, and says why", async () => {
        const { parts } = await open(withStyle({ id: "default", label: "Défaut" }), route);
        expect(switchOf(parts, "label.enabled")!.disabled).toBe(true);
        expect(parts.panel.textContent).toContain("studio.style.barred.label");
    });

    it("holds the rules read-only in a graduated style, and the reverse", async () => {
        const graduated = { id: "default", classes: { field: "v", method: "quantile", count: 3 } };
        const a = await open(withStyle(graduated), route);
        expect(
            a.parts.panel.querySelector<HTMLInputElement>(
                '[data-key="styleRules"] .gl-studio-param__switch'
            )!.disabled
        ).toBe(true);
        expect(a.parts.panel.textContent).toContain("studio.style.barred.styleRules");
        document.body.replaceChildren();
        const ruled = { id: "default", styleRules: [] };
        const b = await open(withStyle(ruled), route);
        expect(switchOf(b.parts, "classes.field")!.disabled).toBe(true);
        expect(b.parts.panel.textContent).toContain("studio.style.barred.classes");
    });
});

describe("the styles of a layer", () => {
    const styleRoute = ["layers", "sites", "studio.tab.layerStyles"];

    it("adds a style from its « + » tab and lands on it", async () => {
        const base = addLayer("sites").apply(createEmptyDraft("demo"));
        const { parts, saved } = await open(base, [...styleRoute, "studio.tab.addStyle"]);
        parts.panel.querySelector<HTMLInputElement>("#gl-studio-new-style")!.value = "night";
        parts.panel.querySelector<HTMLInputElement>("#gl-studio-new-style-label")!.value = "Nuit";
        parts.panel.querySelector("form")!.dispatchEvent(new Event("submit", { cancelable: true }));
        const draft = saved.at(-1)!;
        expect(draft.files.has("layers/sites/styles/night.json")).toBe(true);
        const selected = parts.tabs.querySelectorAll('[role="tab"][aria-selected="true"]');
        expect([...selected].at(-1)!.textContent).toContain("night.json");
    });

    it("marks the default, removes another, and closes each theme's choice to the styles", async () => {
        const d = addStyle("sites", "night", "Nuit").apply(
            addLayer("sites", { themes: ["base"] }).apply(withThemes())
        );
        const { parts, saved } = await open(d, [...styleRoute, "studio.tab.allStyles"]);
        const items = [...parts.panel.querySelectorAll("li")];
        expect(items[0]!.textContent).toContain("studio.styles.isDefault");
        expect(items[0]!.querySelector("button")).toBeNull();
        const choice = parts.panel.querySelector<HTMLSelectElement>("#gl-studio-theme-style-0")!;
        expect([...choice.options].map((o) => o.value)).toEqual(["default", "night"]);
        choice.value = "night";
        choice.dispatchEvent(new Event("change"));
        const themes = materialize(
            saved.at(-1)!.files.get("config/core/themes.json")!,
            () => undefined
        );
        expect(JSON.stringify(themes)).toContain('"style":"night"');
        const remove = parts.panel.querySelector<HTMLButtonElement>(
            'button[aria-label="studio.styles.removeNamed"]'
        )!;
        remove.click();
        expect(saved.at(-1)!.files.has("layers/sites/styles/night.json")).toBe(false);
    });
});
