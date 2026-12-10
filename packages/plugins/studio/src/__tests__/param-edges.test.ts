/*!
 * @geoleaf-plugins/studio — the edges of the pointer, the comparison and the parameter rows
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { createFile, type DraftFile } from "../domain/draft.js";
import { getAt, removeAt } from "../domain/json-pointer.js";
import { type JsonValue, sameJson } from "../domain/json.js";
import { keyState, materialize } from "../domain/materialize.js";
import type { Param } from "../services/descriptor.js";
import { renderCollection } from "../ui/param-array.js";
import { type ParamState, registerFormComponents, renderParam } from "../ui/param-field.js";

beforeAll(() => registerFormComponents());

afterEach(() => document.body.replaceChildren());

const param = (over: Partial<Param>): Param => ({
    key: "k",
    type: "string",
    widget: "text",
    help: "",
    status: "used",
    ...over,
});

describe("removing through arrays", () => {
    it("removes an element, and the array with its last one", () => {
        expect(removeAt({ a: [1, 2] }, ["a", "0"])).toEqual({ a: [2] });
        expect(removeAt({ a: [1], b: 1 }, ["a", "0"])).toEqual({ b: 1 });
    });

    it("removes a key inside an element, and the element it leaves empty", () => {
        expect(removeAt({ a: [{ x: 1, y: 2 }, { z: 3 }] }, ["a", "0", "x"])).toEqual({
            a: [{ y: 2 }, { z: 3 }],
        });
        expect(removeAt({ a: [{ x: 1 }, { z: 3 }], b: 1 }, ["a", "0", "x"])).toEqual({
            a: [{ z: 3 }],
            b: 1,
        });
    });

    it("reads nothing past a scalar", () => {
        expect(getAt({ a: 1 }, ["a", "b"])).toBeUndefined();
    });
});

describe("comparing JSON", () => {
    it("tells arrays, objects and scalars apart", () => {
        expect(sameJson([1, [2]], [1, [2]])).toBe(true);
        expect(sameJson([1], [1, 2])).toBe(false);
        expect(sameJson([1], { 0: 1 })).toBe(false);
        expect(sameJson({ a: 1 }, { a: 1, b: 2 })).toBe(false);
        expect(sameJson({ a: 1 }, { b: 1 })).toBe(false);
        expect(sameJson({ a: 1 }, "a")).toBe(false);
        expect(sameJson(1, 2)).toBe(false);
    });
});

describe("materializing a file", () => {
    const file = (over: Partial<DraftFile>): DraftFile => ({
        ...createFile("config/core/ui.json", { ui: { theme: "dark" } }),
        ...over,
    });

    it("skips a pointer that names no key", () => {
        const f = file({ overrides: new Map([["", 1]]), removed: new Set([""]) });
        expect(materialize(f, () => undefined)).toEqual({ ui: { theme: "dark" } });
        expect(keyState(f, "")).toEqual({ on: false, value: undefined, touched: false });
    });

    it("writes a value that differs from its default", () => {
        const f = file({ overrides: new Map<string, JsonValue>([["/ui/theme", "light"]]) });
        expect(materialize(f, () => ({ value: "auto" }))).toEqual({ ui: { theme: "light" } });
    });
});

function row(p: Param, state: ParamState, readOnly = false) {
    const calls: Array<["set", JsonValue] | ["off"]> = [];
    const el = renderParam(
        p,
        state,
        { set: (v) => void calls.push(["set", v]), off: () => void calls.push(["off"]) },
        { id: "r", label: p.key, readOnly }
    );
    document.body.append(el);
    return { el, calls };
}

const off: ParamState = { on: false, value: undefined, touched: false };
const on = (value: JsonValue): ParamState => ({ on: true, value, touched: true });

describe("a parameter row", () => {
    it("shows nothing for a key off without default, not a made-up 0 or sample colour", () => {
        const base = { status: "used" as const, type: "number" };
        const number = row({ ...base, key: "style.weight", widget: "number" } as Param, off);
        expect(number.el.querySelector<HTMLInputElement>("input[type=number]")?.value).toBe("");
        const color = row(
            { ...base, key: "style.color", type: "string", widget: "color" } as Param,
            off
        );
        for (const input of color.el.querySelectorAll<HTMLInputElement>("input[type=text]")) {
            expect(input.value).toBe("");
            expect(input.placeholder).toBe("");
        }
        // The descriptor writes « no default » as null.
        const none = row({ ...base, key: "s", widget: "number", default: null } as Param, off);
        expect(none.el.querySelector<HTMLInputElement>("input[type=number]")?.value).toBe("");
        const kept = row({ ...base, key: "w", widget: "number", default: 3 } as Param, off);
        expect(kept.el.querySelector<HTMLInputElement>("input[type=number]")?.value).toBe("3");
    });

    it("reads the back-quoted segments of a help as code, as text", () => {
        const p = {
            key: "k",
            type: "number",
            widget: "number",
            status: "used",
            help: "Défaut de `interaction.x` : <b>bande</b>",
        } as Param;
        const help = row(p, off).el.querySelector(".gl-studio-param__help p")!;
        expect(help.querySelector("code")?.textContent).toBe("interaction.x");
        expect(help.querySelector("b")).toBeNull();
        expect(help.textContent).toBe("Défaut de interaction.x : <b>bande</b>");
    });

    it("switches a key with no default on with the empty value of its widget", () => {
        for (const [widget, empty] of [
            ["checkbox", false],
            ["tags", []],
            ["number", 0],
            ["text", ""],
            ["json", {}],
        ] as const) {
            const { el, calls } = row(
                param({ widget, type: widget === "json" ? "object" : "x" }),
                off
            );
            el.querySelector<HTMLInputElement>("#r-on")!.click();
            expect(calls).toEqual([["set", empty]]);
            document.body.replaceChildren();
        }
        const { el, calls } = row(param({ widget: "dropdown", enum: ["a", "b"] }), off);
        el.querySelector<HTMLInputElement>("#r-on")!.click();
        expect(calls).toEqual([["set", "a"]]);
    });

    it("refuses a number out of its bounds with an error, then clears it", () => {
        const { el, calls } = row(
            param({ widget: "number", type: "number", min: 1, max: 5 }),
            on(2)
        );
        const input = el.querySelector<HTMLInputElement>("#gl-field-r")!;
        input.value = "9";
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
        expect(calls).toEqual([]);
        expect(input.getAttribute("aria-invalid")).toBe("true");
        input.value = "3";
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
        expect(calls).toEqual([["set", 3]]);
        expect(input.getAttribute("aria-invalid")).toBe("false");
    });

    it("commits a tag as soon as it is added, and a dropdown in the enum's own type", () => {
        const tags = row(param({ widget: "tags", type: "array" }), on([]));
        const input = tags.el.querySelector<HTMLInputElement>("input:not(#r-on)")!;
        input.value = "x";
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
        expect(tags.calls).toEqual([["set", ["x"]]]);
        document.body.replaceChildren();
        const drop = row(param({ widget: "dropdown", type: "number", enum: [1, 2] }), on(1));
        const select = drop.el.querySelector<HTMLSelectElement>("select")!;
        select.value = "2";
        select.dispatchEvent(new Event("change", { bubbles: true }));
        expect(drop.calls).toEqual([["set", 2]]);
    });

    it("commits a checkbox, and a url drawn as text", () => {
        const box = row(param({ widget: "checkbox", type: "boolean" }), on(false));
        expect(box.el.classList.contains("gl-studio-param--checkbox")).toBe(true);
        const input = box.el.querySelector<HTMLInputElement>("#gl-field-r")!;
        input.click();
        expect(box.calls).toEqual([["set", true]]);
        document.body.replaceChildren();
        const url = row(param({ widget: "url" }), on("./data"));
        expect(url.el.querySelector<HTMLInputElement>("#gl-field-r")?.value).toBe("./data");
    });

    it("badges an advanced, deprecated and live key, and folds its help", () => {
        const { el } = row(
            param({ advanced: true, status: "legacy", live: true, default: 3, help: "h" }),
            off
        );
        expect(el.querySelectorAll(".gl-studio-badge")).toHaveLength(3);
        expect(el.querySelector(".gl-studio-badge--live")).not.toBeNull();
        expect(el.querySelector(".gl-studio-badge--warn")).not.toBeNull();
        const more = el.querySelector<HTMLButtonElement>(".gl-studio-link")!;
        const help = el.querySelector<HTMLElement>("#r-help")!;
        more.click();
        expect([help.hidden, more.getAttribute("aria-expanded")]).toEqual([false, "true"]);
        expect(help.querySelector("code")?.textContent).toBe("3");
        more.click();
        expect(help.hidden).toBe(true);
    });

    it("switches a key off", () => {
        const { el, calls } = row(param({}), on("x"));
        el.querySelector<HTMLInputElement>("#r-on")!.click();
        expect(calls).toEqual([["off"]]);
    });
});

describe("a collection, at its edges", () => {
    const list: Param = {
        ...param({ key: "t", widget: "collection", type: "array" }),
        collection: "list",
    };

    function draw(p: Param, state: ParamState, under: Param[] = [], readOnly = false) {
        const calls: Array<["set", JsonValue] | ["off"]> = [];
        const el = renderCollection({
            id: "c",
            param: p,
            under,
            state,
            readOnly,
            commit: (next) => void calls.push(["set", next]),
            off: () => void calls.push(["off"]),
        });
        document.body.append(el);
        return { el, calls };
    }

    it("switches on empty, as a list or as a map, and off", () => {
        const a = draw(list, off);
        a.el.querySelector<HTMLInputElement>("#c-on")!.click();
        const b = draw({ ...list, collection: "map" }, off);
        b.el.querySelector<HTMLInputElement>("#c-on")!.click();
        const c = draw(list, on([]));
        c.el.querySelector<HTMLInputElement>("#c-on")!.click();
        expect([a.calls, b.calls, c.calls]).toEqual([[["set", []]], [["set", {}]], [["off"]]]);
    });

    it("reads a value of the wrong shape as an empty collection, and an element as an object", () => {
        expect(draw(list, on("x")).el.querySelectorAll(".gl-studio-element")).toHaveLength(0);
        expect(
            draw({ ...list, collection: "map" }, on([1])).el.querySelectorAll(".gl-studio-element")
        ).toHaveLength(0);
        const { el } = draw(list, on([3]), [param({ key: "t[].a" })]);
        expect(el.querySelector<HTMLInputElement>("#gl-field-c-0-0")?.value).toBe("");
    });

    it("edits a collection inside an element, and switches one of its keys off", () => {
        const under = [
            param({ key: "t[].a" }),
            { ...param({ key: "t[].n", widget: "collection", type: "array" }), collection: "list" },
            param({ key: "t[].n[].b" }),
        ] as Param[];
        const { el, calls } = draw(list, on([{ a: "x", n: [{ b: "y" }] }]), under);
        el.querySelector<HTMLButtonElement>("#c-0-1-add")!.click();
        el.querySelector<HTMLInputElement>("#c-0-1-on")!.click();
        el.querySelector<HTMLInputElement>("#c-0-0-on")!.click();
        expect(calls).toEqual([
            ["set", [{ a: "x", n: [{ b: "y" }, {}] }]],
            ["set", [{ a: "x" }]],
            ["set", [{ n: [{ b: "y" }] }]],
        ]);
    });

    it("offers no gesture when read-only", () => {
        const { el } = draw(list, on([{}]), [], true);
        expect(el.querySelector("#c-add")).toBeNull();
        expect(el.querySelector("#c-0-remove")).toBeNull();
        expect(el.querySelector<HTMLInputElement>("#c-on")?.disabled).toBe(true);
    });
});
