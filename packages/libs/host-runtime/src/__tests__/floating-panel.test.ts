// @vitest-environment happy-dom
//
// ⚠️ Mandatory here: this package defaults to the `node` environment.

/**
 * Guard — a floating tool panel the keyboard can reach, walk, move and leave.
 *
 * The editor's and the measure's pills were mouse-only: opening one left the focus on the map
 * toolbar, nothing inside answered an arrow or Escape, and the panel moved only under a dragging
 * pointer. Each clause of the WAI-ARIA toolbar pattern below was red on both.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { wireFloatingPanel } from "../ui/floating-panel.js";
import type { FloatingPanel } from "../ui/floating-panel.js";

let container: HTMLElement;
let root: HTMLElement;
let panel: HTMLElement;
let handle: HTMLElement;
let tools: HTMLButtonElement[];
let opener: HTMLButtonElement;
let keys: FloatingPanel;
const onEscape = vi.fn();

function press(target: Element, key: string, shiftKey = false): KeyboardEvent {
    const e = new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true });
    target.dispatchEvent(e);
    return e;
}

beforeEach(() => {
    container = document.createElement("div");
    root = document.createElement("div");
    panel = document.createElement("div");
    handle = document.createElement("div");
    handle.setAttribute("aria-hidden", "true");
    tools = ["a", "b", "c"].map((t) => {
        const b = document.createElement("button");
        b.textContent = t;
        return b;
    });
    panel.append(handle, ...tools);
    root.appendChild(panel);
    container.appendChild(root);
    opener = document.createElement("button");
    document.body.append(opener, container);
    onEscape.mockReset();
    keys = wireFloatingPanel(panel, {
        label: "Outils",
        onEscape,
        handle: {
            element: handle,
            label: "Déplacer le menu",
            container,
            getRoot: () => root,
            varPrefix: "test",
        },
    });
});

afterEach(() => {
    document.body.innerHTML = "";
});

describe("wireFloatingPanel — the toolbar", () => {
    it("is a named, vertical toolbar with ONE tab stop", () => {
        expect(panel.getAttribute("role")).toBe("toolbar");
        expect(panel.getAttribute("aria-label")).toBe("Outils");
        expect(panel.getAttribute("aria-orientation")).toBe("vertical");
        expect(tools.map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    });

    it("moves the focus in on opening, and back to the opener on closing", () => {
        opener.focus();
        keys.open(opener);
        expect(document.activeElement).toBe(tools[0]);
        keys.close();
        expect(document.activeElement).toBe(opener);
    });

    it("takes the focused element as the opener when none is given", () => {
        opener.focus();
        keys.open();
        keys.close();
        expect(document.activeElement).toBe(opener);
    });

    it("does not steal the focus on closing when it is already elsewhere", () => {
        keys.open(opener);
        const elsewhere = document.createElement("button");
        document.body.appendChild(elsewhere);
        elsewhere.focus();
        keys.close();
        expect(document.activeElement).toBe(elsewhere);
    });

    it("walks the tools with the arrows, Home and End — wrapping, tabindex following", () => {
        keys.open(opener);
        press(tools[0]!, "ArrowDown");
        expect(document.activeElement).toBe(tools[1]);
        expect(tools.map((t) => t.tabIndex)).toEqual([-1, 0, -1]);
        press(tools[1]!, "End");
        expect(document.activeElement).toBe(tools[2]);
        press(tools[2]!, "ArrowDown");
        expect(document.activeElement).toBe(tools[0]);
        press(tools[0]!, "ArrowUp");
        expect(document.activeElement).toBe(tools[2]);
        press(tools[2]!, "Home");
        expect(document.activeElement).toBe(tools[0]);
    });

    it("skips a disabled tool, and a hidden one", () => {
        tools[1]!.disabled = true;
        keys.refresh();
        keys.open(opener);
        press(tools[0]!, "ArrowDown");
        expect(document.activeElement).toBe(tools[2]);
        tools[1]!.disabled = false;
        tools[1]!.style.display = "none";
        press(tools[2]!, "ArrowUp");
        expect(document.activeElement).toBe(tools[0]);
    });

    it("leaves keys it does not own to the page", () => {
        keys.open(opener);
        expect(press(tools[0]!, "Tab").defaultPrevented).toBe(false);
        expect(press(tools[0]!, "Enter").defaultPrevented).toBe(false);
    });

    it("hands Escape to the owner", () => {
        keys.open(opener);
        expect(press(tools[1]!, "Escape").defaultPrevented).toBe(true);
        expect(onEscape).toHaveBeenCalledTimes(1);
    });
});

describe("wireFloatingPanel — the handle", () => {
    beforeEach(() => {
        container.getBoundingClientRect = () => ({ width: 800, height: 600 }) as DOMRect;
        Object.defineProperty(root, "offsetWidth", { value: 40 });
        Object.defineProperty(root, "offsetHeight", { value: 200 });
        root.style.setProperty("--gl-test-left", "100px");
        root.style.setProperty("--gl-test-top", "100px");
    });

    it("is a named, focusable control, no longer hidden from assistive technologies", () => {
        expect(handle.tabIndex).toBe(0);
        expect(handle.getAttribute("role")).toBe("button");
        expect(handle.getAttribute("aria-label")).toBe("Déplacer le menu");
        expect(handle.hasAttribute("aria-hidden")).toBe(false);
    });

    it("moves the panel with the arrows, by a larger step with Shift, within the map", () => {
        press(handle, "ArrowRight");
        expect(root.style.getPropertyValue("--gl-test-left")).toBe("110px");
        press(handle, "ArrowDown", true);
        expect(root.style.getPropertyValue("--gl-test-top")).toBe("150px");
        for (let i = 0; i < 20; i++) press(handle, "ArrowUp", true);
        expect(root.style.getPropertyValue("--gl-test-top")).toBe("0px");
    });

    it("does not walk the tools from the handle", () => {
        keys.open(opener);
        handle.focus();
        press(handle, "ArrowDown");
        expect(document.activeElement).toBe(handle);
    });
});
