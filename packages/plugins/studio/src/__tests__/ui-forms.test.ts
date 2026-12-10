/*!
 * @geoleaf-plugins/studio — the parameter forms
 * © 2026 Mattieu Pottier — MIT License
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { createController } from "../app/controller.js";
import { createFile, type DraftFile } from "../domain/draft.js";
import type { JsonObject, JsonValue } from "../domain/json.js";
import descriptorJson from "../generated/descriptor.json";
import {
    type Descriptor,
    defaultsOf,
    entryFor,
    loadDescriptor,
    type Param,
    pointerOf,
} from "../services/descriptor.js";
import { renderCollection } from "../ui/param-array.js";
import { FORM_COMPONENT_IDS, registerFormComponents } from "../ui/param-field.js";
import { initialFilters, matches } from "../ui/param-filters.js";
import { renderFileForm } from "../ui/param-form.js";
import { type Autosave, createMemoryAssetStore } from "../services/persistence.js";
import { buildShell } from "../ui/shell.js";

const descriptor = descriptorJson as unknown as Descriptor;
const HOSTILE = '<img src=x onerror="globalThis.__studioPwned=1">';

type FormIntents = Parameters<typeof renderFileForm>[1];

interface Call {
    readonly kind: "set" | "off";
    readonly pointer: string;
    readonly value?: JsonValue;
}

function form(path: string, base: JsonObject, filters = initialFilters()) {
    const calls: Call[] = [];
    const intents: FormIntents = {
        set: (pointer, value) => void calls.push({ kind: "set", pointer, value }),
        off: (pointer) => void calls.push({ kind: "off", pointer }),
    };
    const file: DraftFile = createFile(path, base);
    const entry = entryFor(descriptor, path)!;
    const el = renderFileForm({ file, entry, filters }, intents);
    document.body.append(el);
    return { el, calls };
}

function rowOf(el: HTMLElement, key: string): HTMLElement {
    return el.querySelector<HTMLElement>(`.gl-studio-param[data-key="${key}"]`)!;
}

beforeAll(() => registerFormComponents());

afterEach(() => {
    document.body.replaceChildren();
    delete (globalThis as { __studioPwned?: number }).__studioPwned;
});

describe("the descriptor and the forms agree", () => {
    const all: Param[] = [
        ...Object.values(descriptor.files).flat(),
        ...Object.values(descriptor.modules).flatMap((m) => m.params),
    ];

    it("registers a component for every widget the generator emits", () => {
        const widgets = new Set(all.map((p) => p.widget));
        const drawn = new Set([...FORM_COMPONENT_IDS, "url", "json", "collection"]);
        expect([...widgets].filter((w) => !drawn.has(w))).toEqual([]);
    });

    it.each([
        ["profile.json", "profile.json"],
        ["config/core/ui.json", "config/core/ui.json"],
        ["layers/sites/sites_config.json", "layers/<id>/<id>_config.json"],
        ["layers/sites/styles/default.json", "layers/<id>/styles/<style>.json"],
    ])("matches %s to its list", (path, name) => {
        expect(entryFor(descriptor, path)?.params).toBe(descriptor.files[name]);
    });

    it("matches a module file to its module, and an unknown file to nothing", () => {
        expect(entryFor(descriptor, "config/plugins/measure.json")?.origin).toBe("plugin");
        expect(entryFor(descriptor, "config/plugins/nope.json")).toBeNull();
        expect(entryFor(descriptor, "icons/x.json")).toBeNull();
    });

    it("looks a default up by pointer, never inside a collection", () => {
        const lookup = defaultsOf([
            { key: "a.b", type: "number", widget: "number", default: 2, help: "", status: "used" },
            {
                key: "l[].c",
                type: "number",
                widget: "number",
                default: 3,
                help: "",
                status: "used",
            },
        ]);
        expect(lookup("/a/b")).toEqual({ value: 2 });
        expect(lookup("/l/0/c")).toBeUndefined();
    });
});

describe("a file's form", () => {
    it("draws a switch and a field per shown key, the switch off for an absent key", () => {
        const { el } = form("config/core/ui.json", {});
        const theme = el.querySelector<HTMLElement>(".gl-studio-param")!;
        const toggle = theme.querySelector<HTMLInputElement>(".gl-studio-param__switch")!;
        expect(toggle.checked).toBe(false);
        expect(theme.querySelector("input:not(.gl-studio-param__switch), select")).not.toBeNull();
        const field = theme.querySelector<HTMLInputElement>(
            "input:not(.gl-studio-param__switch), select"
        )!;
        expect(field.disabled).toBe(true);
    });

    it("switches a key on with its default, and off", () => {
        const param = entryFor(descriptor, "config/core/ui.json")!.params.find(
            (p) => p.default !== undefined && !p.key.includes("[]") && !p.advanced
        )!;
        const { el, calls } = form("config/core/ui.json", {});
        const toggle = rowOf(el, param.key).querySelector<HTMLInputElement>(
            ".gl-studio-param__switch"
        )!;
        toggle.checked = true;
        toggle.dispatchEvent(new Event("change"));
        expect(calls).toEqual([
            { kind: "set", pointer: pointerOf(param.key), value: param.default },
        ]);
        toggle.checked = false;
        toggle.dispatchEvent(new Event("change"));
        expect(calls[1]).toEqual({ kind: "off", pointer: pointerOf(param.key) });
    });

    it("commits a typed value when the field is left, not at each keystroke", () => {
        const { el, calls } = form("profile.json", { label: "Démo" });
        const input = rowOf(el, "label").querySelector<HTMLInputElement>("#gl-field-gl-studio-p1")!;
        input.value = "Démo 2";
        input.dispatchEvent(new Event("input", { bubbles: true }));
        expect(calls).toEqual([]);
        input.dispatchEvent(new Event("change", { bubbles: true }));
        expect(calls).toEqual([{ kind: "set", pointer: "/label", value: "Démo 2" }]);
    });

    it("shows a hostile value as text and creates no element", () => {
        const { el } = form("profile.json", { label: HOSTILE, description: HOSTILE });
        const input = rowOf(el, "label").querySelector<HTMLInputElement>("input[type=text]")!;
        expect(input.value).toBe(HOSTILE);
        expect(el.querySelector("img")).toBeNull();
        expect((globalThis as { __studioPwned?: number }).__studioPwned).toBeUndefined();
    });

    it("refuses invalid JSON and keeps the value", () => {
        const { el, calls } = form("profile.json", { map: { center: [1, 2] } });
        const area = rowOf(el, "map.center").querySelector<HTMLTextAreaElement>("textarea")!;
        area.value = "[1, ";
        area.dispatchEvent(new Event("change"));
        expect(calls).toEqual([]);
        expect(area.getAttribute("aria-invalid")).toBe("true");
        area.value = '{"__proto__": {"x": 1}, "y": 2}';
        area.dispatchEvent(new Event("change"));
        expect(calls).toEqual([{ kind: "set", pointer: "/map/center", value: { y: 2 } }]);
    });
});

describe("the filter bar", () => {
    const param = (over: Partial<Param>): Param => ({
        key: "ui.theme",
        type: "string",
        widget: "text",
        help: "Thème de l'interface",
        status: "used",
        ...over,
    });

    it("hides the advanced and deprecated keys until asked for", () => {
        const filters = initialFilters();
        expect(matches(param({ advanced: true }), false, filters)).toBe(false);
        expect(matches(param({ status: "legacy" }), false, filters)).toBe(false);
        expect(matches(param({ advanced: true }), false, { ...filters, advanced: true })).toBe(
            true
        );
    });

    it("searches the key and the help, accents and case aside", () => {
        const filters = { ...initialFilters(), query: "THEME de l'INTERFACE" };
        expect(matches(param({}), false, filters)).toBe(true);
        expect(matches(param({}), false, { ...filters, query: "zoom" })).toBe(false);
    });

    it("narrows to the modified keys", () => {
        const filters = { ...initialFilters(), modifiedOnly: true };
        expect(matches(param({}), false, filters)).toBe(false);
        expect(matches(param({}), true, filters)).toBe(true);
    });

    it("redraws the list as the search is typed, and says when nothing matches", () => {
        const { el } = form("config/core/ui.json", {});
        const search = el.querySelector<HTMLInputElement>("#gl-studio-filter-query")!;
        search.value = "zzz-no-such-key";
        search.dispatchEvent(new Event("input"));
        expect(el.querySelectorAll(".gl-studio-param")).toHaveLength(0);
        expect(el.querySelector(".gl-studio-params")?.textContent).toBe("studio.filter.none");
    });
});

describe("a collection", () => {
    const param: Param = {
        key: "themes",
        type: "array",
        widget: "collection",
        collection: "list",
        help: "",
        status: "used",
    };
    const under: Param[] = [
        { key: "themes[].id", type: "string", widget: "text", help: "", status: "used" },
        { key: "themes[].label", type: "string", widget: "text", help: "", status: "used" },
    ];

    function draw(value: JsonValue) {
        const commits: JsonValue[] = [];
        const el = renderCollection({
            id: "c",
            param,
            under,
            state: { on: true, value, touched: false },
            readOnly: false,
            commit: (next) => void commits.push(next),
            off: () => undefined,
        });
        document.body.append(el);
        return { el, commits };
    }

    it("draws one group per element, with its keys", () => {
        const { el } = draw([{ id: "a" }, { id: "b" }]);
        expect(el.querySelectorAll(".gl-studio-element")).toHaveLength(2);
        expect(el.querySelector<HTMLInputElement>("#gl-field-c-1-0")?.value).toBe("b");
    });

    it("edits one key of one element, and keeps the keys it does not know", () => {
        const { el, commits } = draw([{ id: "a", x_custom: 1 }, { id: "b" }]);
        const input = el.querySelector<HTMLInputElement>("#gl-field-c-0-0")!;
        input.value = "a2";
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
        expect(commits).toEqual([[{ id: "a2", x_custom: 1 }, { id: "b" }]]);
    });

    it("adds, moves and removes elements", () => {
        const { el, commits } = draw([{ id: "a" }, { id: "b" }]);
        el.querySelector<HTMLButtonElement>("#c-add")!.click();
        el.querySelector<HTMLButtonElement>("#c-1-up")!.click();
        el.querySelector<HTMLButtonElement>("#c-0-remove")!.click();
        expect(commits).toEqual([
            [{ id: "a" }, { id: "b" }, {}],
            [{ id: "b" }, { id: "a" }],
            [{ id: "b" }],
        ]);
        expect(el.querySelector<HTMLButtonElement>("#c-0-up")!.disabled).toBe(true);
    });

    it("adds a keyed element to a map, refusing an id it already holds", () => {
        const commits: JsonValue[] = [];
        const el = renderCollection({
            id: "m",
            param: { ...param, key: "basemaps", collection: "map" },
            under: [],
            state: { on: true, value: { street: { type: "tile" } }, touched: false },
            readOnly: false,
            commit: (next) => void commits.push(next),
            off: () => undefined,
        });
        document.body.append(el);
        const input = el.querySelector<HTMLInputElement>("#m-add-id")!;
        const submit = (): void =>
            void input.form!.dispatchEvent(new Event("submit", { cancelable: true }));
        input.value = "street";
        submit();
        expect(commits).toEqual([]);
        input.value = "satellite";
        submit();
        expect(commits).toEqual([{ street: { type: "tile" }, satellite: {} }]);
    });

    it("hides an element's advanced and deprecated keys until the bar asks for them", () => {
        const path = "config/core/basemaps.json";
        const hidden = entryFor(descriptor, path)!.params.filter(
            (p) => p.key.startsWith("basemaps[].") && !matches(p, false, initialFilters())
        );
        expect(hidden.length).toBeGreaterThan(0);
        const shown = (filters = initialFilters()): string[] =>
            [
                ...form(path, { basemaps: { street: {} } }, filters).el.querySelectorAll(
                    ".gl-studio-element .gl-studio-param"
                ),
            ].map((row) => row.getAttribute("data-key") ?? "");
        expect(shown()).not.toContain(hidden[0]!.key);
        document.body.replaceChildren();
        expect(shown({ ...initialFilters(), advanced: true, deprecated: true })).toContain(
            hidden[0]!.key
        );
    });

    it("shows an element's hostile key as text", () => {
        const el = renderCollection({
            id: "h",
            param: { ...param, key: "basemaps", collection: "map" },
            under: [],
            state: { on: true, value: { [HOSTILE]: {} }, touched: false },
            readOnly: true,
            commit: () => undefined,
            off: () => undefined,
        });
        document.body.append(el);
        expect(el.querySelector("legend.gl-studio-element__title")?.textContent).toBe(HOSTILE);
        expect(el.querySelector("img")).toBeNull();
    });
});

describe("the window's forms, through the controller", () => {
    async function open(route: string[]) {
        const draft = {
            id: "demo",
            files: new Map([
                [
                    "profile.json",
                    createFile("profile.json", { id: "demo", Files: { uiFile: "ui.json" } }),
                ],
                ["config/core/ui.json", createFile("config/core/ui.json", {})],
            ]),
            assets: new Map(),
        };
        const noop = (): void => undefined;
        const parts = buildShell(document.body, {
            newProfile: noop,
            openProfile: noop,
            undo: noop,
            redo: noop,
            close: noop,
        });
        const autosave: Autosave = {
            schedule: noop,
            flush: () => Promise.resolve(),
            forget: () => Promise.resolve(),
            hold: () => undefined,
            release: () => undefined,
        };
        const controller = createController(parts, autosave, createMemoryAssetStore(), draft);
        const tab = (label: string): HTMLElement =>
            [...parts.tabs.querySelectorAll<HTMLElement>('[role="tab"]')].find(
                (t) => t.textContent === label
            )!;
        for (const label of route) tab(label).click();
        await loadDescriptor();
        await Promise.resolve();
        return { parts, controller };
    }

    it("keeps the file list and the bundle name read-only in the profile tab", async () => {
        const { parts } = await open([]);
        const row = parts.panel.querySelector<HTMLElement>('[data-key="Files.uiFile"]')!;
        expect(row.querySelector<HTMLInputElement>(".gl-studio-param__switch")!.disabled).toBe(
            true
        );
        const label = parts.panel.querySelector<HTMLElement>('[data-key="label"]')!;
        expect(label.querySelector<HTMLInputElement>(".gl-studio-param__switch")!.disabled).toBe(
            false
        );
    });

    it("switches a key on, undoes it, and gives the focus back to its switch", async () => {
        const { parts, controller } = await open(["core", "ui.json"]);
        const first = parts.panel.querySelector<HTMLElement>(".gl-studio-param")!;
        const toggle = first.querySelector<HTMLInputElement>(".gl-studio-param__switch")!;
        const id = toggle.id;
        toggle.focus();
        toggle.click();
        const again = document.getElementById(id) as HTMLInputElement;
        expect(again).not.toBe(toggle);
        expect(again.checked).toBe(true);
        expect(document.activeElement).toBe(again);
        expect(parts.status.textContent).toBe("studio.status.modified");
        controller.undo();
        expect((document.getElementById(id) as HTMLInputElement).checked).toBe(false);
    });
});
