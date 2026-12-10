// @vitest-environment happy-dom
//
// ⚠️ Mandatory here: this package defaults to the `node` environment, and the trap listens on
// `document`.

/**
 * Guard — the focus trap holds the focus even when the focused control goes away under it.
 *
 * 🛑 **The case this suite exists for.** A modal disables its submit button while a request is in
 * flight. In a real browser a focused control that becomes `disabled` drops the focus to
 * `<body>`. The next Tab then starts from `<body>`: it is neither the first nor the last element
 * of the trap, so the trap let it through, and the focus walked out of the modal into the page
 * behind it — the one place a modal promises it cannot go.
 *
 * happy-dom does not move the focus when a control is disabled, so the tests below reproduce
 * what the browser does by blurring the control themselves.
 *
 * The cycle, Escape and focus restoration are also covered by the form's suite
 * (`field-renderer/src/__tests__/modal.test.ts`), which consumes this trap; they are repeated
 * here so that the trap has a suite in the package that owns it.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createFocusTrap } from "../ui/focus-trap.js";
import type { FocusTrap } from "../ui/focus-trap.js";

let container: HTMLElement;
let buttons: HTMLButtonElement[];
let opener: HTMLButtonElement;
let trap: FocusTrap | null = null;

beforeEach(() => {
    opener = document.createElement("button");
    opener.textContent = "open";
    document.body.appendChild(opener);
    opener.focus();

    container = document.createElement("div");
    container.className = "gl-test-modal";
    buttons = ["a", "b", "c"].map((label) => {
        const b = document.createElement("button");
        b.textContent = label;
        container.appendChild(b);
        return b;
    });
    document.body.appendChild(container);
});

afterEach(() => {
    trap?.deactivate();
    trap = null;
    document.body.innerHTML = "";
});

/** Dispatches a Tab from wherever the focus is, as the browser does, and returns the event. */
function tab(shiftKey = false): KeyboardEvent {
    const target = (document.activeElement as HTMLElement | null) ?? document.body;
    const event = new KeyboardEvent("keydown", {
        key: "Tab",
        shiftKey,
        bubbles: true,
        cancelable: true,
    });
    target.dispatchEvent(event);
    return event;
}

/** What a real browser does when the focused control becomes `disabled`. */
function disableFocused(button: HTMLButtonElement): void {
    // Blur FIRST: happy-dom ignores `blur()` on a control that is already disabled.
    button.blur();
    button.disabled = true;
}

describe("createFocusTrap — activation and release", () => {
    it("focuses the first focusable element and gives the focus back on release", () => {
        trap = createFocusTrap(container);
        trap.activate();
        expect(document.activeElement).toBe(buttons[0]);

        trap.deactivate();
        trap = null;
        expect(document.activeElement).toBe(opener);
    });

    it("cycles from the last element to the first, and back with Shift", () => {
        trap = createFocusTrap(container);
        trap.activate();

        buttons[2]!.focus();
        expect(tab().defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(buttons[0]);

        expect(tab(true).defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(buttons[2]);
    });

    it("leaves a Tab between two inner elements to the browser", () => {
        trap = createFocusTrap(container);
        trap.activate();
        expect(tab().defaultPrevented).toBe(false);
    });

    it("fires onEscape", () => {
        const onEscape = vi.fn();
        trap = createFocusTrap(container, onEscape);
        trap.activate();
        buttons[0]!.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
        );
        expect(onEscape).toHaveBeenCalledTimes(1);
    });
});

describe("createFocusTrap — the focused control is disabled under it", () => {
    it("brings a Tab from <body> back to the first element of the container", () => {
        trap = createFocusTrap(container);
        trap.activate();
        buttons[1]!.focus();

        disableFocused(buttons[1]!);
        expect(document.activeElement).toBe(document.body);

        const event = tab();
        expect(event.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(buttons[0]);
    });

    it("brings a Shift+Tab from <body> back to the last element", () => {
        trap = createFocusTrap(container);
        trap.activate();
        buttons[2]!.focus();

        disableFocused(buttons[2]!);

        expect(tab(true).defaultPrevented).toBe(true);
        // The disabled control is no longer focusable: the last ENABLED one takes the focus.
        expect(document.activeElement).toBe(buttons[1]);
    });

    it("still leaves a key aimed at a host element outside GeoLeaf to the host", () => {
        trap = createFocusTrap(container);
        trap.activate();

        const hostInput = document.createElement("input");
        document.body.appendChild(hostInput);
        hostInput.focus();

        expect(tab().defaultPrevented).toBe(false);
        expect(document.activeElement).toBe(hostInput);
    });
});

describe("createFocusTrap — a dialog opened over another", () => {
    /** A second modal, over the first, with one button focused. */
    function overModal(): HTMLButtonElement {
        const over = document.createElement("div");
        over.className = "gl-test-over";
        const ok = document.createElement("button");
        ok.textContent = "ok";
        over.appendChild(ok);
        document.body.appendChild(over);
        return ok;
    }

    function escape(): void {
        const target = (document.activeElement as HTMLElement | null) ?? document.body;
        target.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
        );
    }

    it("lets Escape close the dialog on top only, then the one under it", () => {
        const under = vi.fn();
        const top = vi.fn();
        trap = createFocusTrap(container, under);
        trap.activate();
        const ok = overModal();
        const over = createFocusTrap(ok.parentElement!, top);
        over.activate();
        escape();
        expect(top).toHaveBeenCalledTimes(1);
        expect(under).not.toHaveBeenCalled();
        over.deactivate();
        escape();
        expect(under).toHaveBeenCalledTimes(1);
    });

    it("agrees on the top across two copies of this module, as two plugin bundles hold", async () => {
        const under = vi.fn();
        const top = vi.fn();
        trap = createFocusTrap(container, under);
        trap.activate();
        vi.resetModules();
        const other = await import("../ui/focus-trap.js");
        const ok = overModal();
        const over = other.createFocusTrap(ok.parentElement!, top);
        over.activate();
        escape();
        expect(top).toHaveBeenCalledTimes(1);
        expect(under).not.toHaveBeenCalled();
        over.deactivate();
    });
});
