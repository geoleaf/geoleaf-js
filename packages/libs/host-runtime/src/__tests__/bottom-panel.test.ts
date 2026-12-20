// @vitest-environment happy-dom
/*!
 * @geoleaf/host-runtime — the panel at the bottom of the screen
 * © 2026 Mattieu Pottier — MIT License
 *
 * happy-dom lays nothing out: `offsetHeight` is set by hand, and what a real browser draws — the
 * height once the sheet has bounded it, the corners lifted above the panel — is held by
 * `e2e/21-table.spec.js`.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createBottomPanel } from "../ui/bottom-panel.js";
import { createPanelResizeHandle } from "../ui/bottom-panel-resize.js";

const HEIGHT_VAR = "--gl-bottom-panel-height";
const bodyHeight = (): string => document.body.style.getPropertyValue(HEIGHT_VAR);
const bodyOpen = (): boolean => document.body.hasAttribute("data-gl-bottom-panel-open");

/** Every observer created, so that a test can report a size change. */
let observers: { run: () => void; disconnected: boolean }[] = [];

class FakeResizeObserver {
    private readonly entry: { run: () => void; disconnected: boolean };
    constructor(callback: () => void) {
        this.entry = { run: callback, disconnected: false };
        observers.push(this.entry);
    }
    observe(): void {}
    disconnect(): void {
        this.entry.disconnected = true;
    }
}

/** A container in the page whose drawn height is `height`. */
function box(height = 270): HTMLElement & { drawn: number } {
    const el = Object.assign(document.createElement("div"), { drawn: height });
    Object.defineProperty(el, "offsetHeight", { get: () => el.drawn, configurable: true });
    el.innerHTML = '<input id="field"><button id="inner">x</button>';
    document.body.appendChild(el);
    return el;
}

function button(): HTMLButtonElement {
    const b = document.createElement("button");
    document.body.appendChild(b);
    return b;
}

function press(target: Element, key: string): KeyboardEvent {
    const e = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
    target.dispatchEvent(e);
    return e;
}

beforeEach(() => {
    observers = [];
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
});

afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
    document.body.removeAttribute("style");
    document.body.removeAttribute("data-gl-bottom-panel-open");
    Reflect.deleteProperty(document, Symbol.for("geoleaf.host-runtime.bottom-panel"));
});

describe("opening and closing", () => {
    it("is a named region, closed until opened, without touching its owner's classes", () => {
        const el = box();
        el.className = "mine";
        createBottomPanel(el, { label: "Data table", onRequestClose: () => {} });
        expect(el.getAttribute("role")).toBe("region");
        expect(el.getAttribute("aria-label")).toBe("Data table");
        expect(el.className).toBe("mine");
        expect(bodyOpen()).toBe(false);
    });

    it("publishes the height DRAWN, follows it, and removes it on closing", () => {
        const el = box(270);
        el.style.height = "180px"; // what was asked; the sheet draws 270
        const heights: (number | null)[] = [];
        const panel = createBottomPanel(el, {
            label: "t",
            onRequestClose: () => {},
            onHeightChange: (h) => heights.push(h),
        });
        panel.open();
        expect(bodyHeight()).toBe("270px");
        expect(bodyOpen()).toBe(true);

        el.drawn = 200;
        observers[0]?.run();
        expect(bodyHeight()).toBe("200px");

        panel.close();
        expect(bodyHeight()).toBe("");
        expect(bodyOpen()).toBe(false);
        expect(observers[0]?.disconnected).toBe(true);
        expect(heights).toEqual([270, 200, null]);
    });

    it("opens once and closes once, however many times it is asked", () => {
        const onHeightChange = vi.fn();
        const panel = createBottomPanel(box(), {
            label: "t",
            onRequestClose: () => {},
            onHeightChange,
        });
        panel.close();
        panel.open();
        panel.open();
        panel.close();
        panel.close();
        expect(onHeightChange.mock.calls).toEqual([[270], [null]]);
        expect(observers).toHaveLength(1);
    });

    it("destroy closes it and stops answering keys", () => {
        const el = box();
        const onRequestClose = vi.fn();
        const panel = createBottomPanel(el, { label: "t", onRequestClose });
        panel.open();
        panel.destroy();
        expect(el.classList.contains("gl-is-visible")).toBe(false);
        press(el, "Escape");
        expect(onRequestClose).not.toHaveBeenCalled();
    });
});

describe("one panel at a time", () => {
    it("🛑 two panels of two COPIES of this module see each other", async () => {
        // Every plugin bundle inlines its own copy: the exclusion must not rest on a variable
        // of the module, which two panels of one test file would share.
        vi.resetModules();
        const other = await import("../ui/bottom-panel.js");
        expect(other.createBottomPanel).not.toBe(createBottomPanel);

        const a = box(300);
        const b = box(200);
        const closed: string[] = [];
        const first = createBottomPanel(a, {
            label: "a",
            onRequestClose: () => {
                closed.push("a");
                first.close();
            },
        });
        const second = other.createBottomPanel(b, {
            label: "b",
            onRequestClose: () => {
                closed.push("b");
                second.close();
            },
        });

        first.open();
        second.open();
        expect(closed).toEqual(["a"]);
        expect(a.classList.contains("gl-is-visible")).toBe(false);
        expect(b.classList.contains("gl-is-visible")).toBe(true);
        expect(bodyHeight()).toBe("200px");
        expect(bodyOpen()).toBe(true);

        first.open();
        expect(closed).toEqual(["a", "b"]);
        expect(bodyHeight()).toBe("300px");
    });

    it("an owner that closes late does not wipe what the new panel published", () => {
        const late = createBottomPanel(box(300), { label: "late", onRequestClose: () => {} });
        const next = createBottomPanel(box(200), { label: "next", onRequestClose: () => {} });
        late.open();
        next.open();
        late.close();
        expect(bodyHeight()).toBe("200px");
        expect(bodyOpen()).toBe(true);
    });
});

describe("the keyboard", () => {
    it("the focus enters the region — not its first field — and goes back on closing", () => {
        const opener = button();
        const el = box();
        const panel = createBottomPanel(el, { label: "t", onRequestClose: () => {} });
        opener.focus();
        panel.open();
        expect(document.activeElement).toBe(el);
        el.querySelector<HTMLElement>("#inner")?.focus();
        panel.close();
        expect(document.activeElement).toBe(opener);
    });

    it("🛑 opened over a panel that held the focus, gives it back to what opened that one", () => {
        const opener = button();
        const table = box();
        const first = createBottomPanel(table, {
            label: "table",
            onRequestClose: () => first.close(),
        });
        const second = createBottomPanel(box(), { label: "profile", onRequestClose: () => {} });
        opener.focus();
        first.open();
        table.querySelector<HTMLElement>("#inner")?.focus();
        second.open();
        second.close();
        expect(document.activeElement).toBe(opener);
    });

    it("opened over a panel nothing had opened, still takes the focus it held", () => {
        const table = box();
        const first = createBottomPanel(table, {
            label: "table",
            onRequestClose: () => first.close(),
        });
        const el = box();
        first.open();
        table.querySelector<HTMLElement>("#inner")?.focus();
        createBottomPanel(el, { label: "profile", onRequestClose: () => {} }).open();
        expect(document.activeElement).toBe(el);
    });

    it("opened while nothing has the focus, it takes it from nobody", () => {
        const el = box();
        createBottomPanel(el, { label: "t", onRequestClose: () => {} }).open();
        expect(document.activeElement).not.toBe(el);
    });

    it("closed while the focus is elsewhere, it does not steal it", () => {
        const opener = button();
        const elsewhere = button();
        const panel = createBottomPanel(box(), { label: "t", onRequestClose: () => {} });
        opener.focus();
        panel.open();
        elsewhere.focus();
        panel.close();
        expect(document.activeElement).toBe(elsewhere);
    });

    it("Escape inside asks the owner to close, and goes no further", () => {
        const el = box();
        const onRequestClose = vi.fn();
        const onDocument = vi.fn();
        document.addEventListener("keydown", onDocument);
        createBottomPanel(el, { label: "t", onRequestClose }).open();
        const inner = el.querySelector("#inner") as Element;
        expect(press(inner, "Escape").defaultPrevented).toBe(true);
        press(inner, "a");
        document.removeEventListener("keydown", onDocument);
        expect(onRequestClose).toHaveBeenCalledTimes(1);
        expect(onDocument.mock.calls.map(([e]) => e.key)).toEqual(["a"]);
    });

    it("an Escape a menu of the panel already took is left alone", () => {
        const el = box();
        const onRequestClose = vi.fn();
        createBottomPanel(el, { label: "t", onRequestClose }).open();
        const inner = el.querySelector("#inner") as Element;
        inner.addEventListener("keydown", (e) => e.preventDefault());
        press(inner, "Escape");
        expect(onRequestClose).not.toHaveBeenCalled();
    });
});

describe("the resize handle", () => {
    const VIEWPORT = 1000;

    function wired(drawn = 400) {
        vi.stubGlobal("innerHeight", VIEWPORT);
        const el = box(drawn);
        el.style.height = "40%";
        const made = createPanelResizeHandle(el, {
            label: "Height",
            minHeight: "20%",
            maxHeight: "600px",
        });
        el.prepend(made.element);
        return { el, ...made };
    }

    it("is a focusable, named separator that says its value and its bounds", () => {
        const { element } = wired();
        expect(element.getAttribute("role")).toBe("separator");
        expect(element.getAttribute("aria-orientation")).toBe("horizontal");
        expect(element.getAttribute("aria-label")).toBe("Height");
        expect(element.tabIndex).toBe(0);
        const value = ["min", "now", "max"].map((k) => element.getAttribute(`aria-value${k}`));
        expect(value).toEqual(["20", "40", "60"]);
    });

    it("says the asked height while the panel is not drawn yet", () => {
        expect(wired(0).element.getAttribute("aria-valuenow")).toBe("40");
    });

    it.each([
        ["ArrowUp", "424px"],
        ["ArrowDown", "376px"],
        ["PageUp", "520px"],
        ["PageDown", "280px"],
        ["Home", "200px"],
        ["End", "600px"],
    ])("%s moves the edge to %s", (key, height) => {
        const { el, element } = wired();
        expect(press(element, key).defaultPrevented).toBe(true);
        expect(el.style.height).toBe(height);
    });

    it("stays within its bounds, and leaves the other keys alone", () => {
        const { el, element } = wired(590);
        press(element, "ArrowUp");
        expect(el.style.height).toBe("600px");
        expect(press(element, "Tab").defaultPrevented).toBe(false);
        expect(el.style.height).toBe("600px");
    });

    it("dispose ends a drag under way and detaches everything", () => {
        const { el, element, dispose } = wired();
        element.dispatchEvent(new PointerEvent("pointerdown", { clientY: 500, button: 0 }));
        expect(document.body.style.cursor).toBe("ns-resize");
        dispose();
        expect(document.body.style.cursor).toBe("");
        element.dispatchEvent(new PointerEvent("pointermove", { clientY: 300 }));
        press(element, "ArrowUp");
        expect(el.style.height).toBe("40%");
    });

    it("falls back on readable bounds when a height cannot be read", () => {
        vi.stubGlobal("innerHeight", VIEWPORT);
        const { element } = createPanelResizeHandle(box(), {
            label: "Height",
            minHeight: "tall",
            maxHeight: 700,
        });
        expect(element.getAttribute("aria-valuemin")).toBe("30");
        expect(element.getAttribute("aria-valuemax")).toBe("70");
    });
});

describe("the sheet", () => {
    const css = readFileSync(resolve(import.meta.dirname, "../css/bottom-panel.lazy.css"), "utf8");

    it("the left toolbar stops above the panel, on its published height", () => {
        expect(css).toMatch(
            /body\[data-gl-bottom-panel-open\] \.gl-map-toolbar-wrapper\s*\{[^}]*bottom:\s*calc\(var\(--gl-bottom-panel-height/
        );
    });

    it("the handle keeps the finger's gesture for the script", () => {
        expect(css).toMatch(/\.gl-bottom-panel__handle\s*\{[^}]*touch-action:\s*none/);
    });
});

describe("what asks the owner to close", () => {
    /** An open panel, and the reasons its owner was given. */
    function opened(): { el: HTMLElement; reasons: string[]; close: () => void } {
        const el = box();
        const reasons: string[] = [];
        const panel = createBottomPanel(el, {
            label: "t",
            onRequestClose: (reason) => {
                reasons.push(reason);
                panel.close();
            },
        });
        panel.open();
        return { el, reasons, close: () => panel.close() };
    }
    afterEach(() => document.body.classList.remove("gl-immersive"));

    it("says whether the user asked, or something took the place", () => {
        const first = opened();
        const second = opened();
        expect(first.reasons).toEqual(["replaced"]);
        press(second.el, "Escape");
        expect(second.reasons).toEqual(["escape"]);
    });

    it("🛑 leaves the screen to a guidance that starts: once, and only while open", async () => {
        const shown = opened();
        document.body.classList.add("other");
        await Promise.resolve();
        expect(shown.reasons).toEqual([]);
        document.body.classList.add("gl-immersive");
        await Promise.resolve();
        expect(shown.reasons).toEqual(["replaced"]);

        document.body.classList.remove("gl-immersive");
        const again = opened();
        again.close();
        document.body.classList.add("gl-immersive");
        await Promise.resolve();
        expect(again.reasons).toEqual([]);
    });

    it("opens during a guidance when asked to, and stays", async () => {
        document.body.classList.add("gl-immersive");
        const shown = opened();
        document.body.classList.add("other");
        await Promise.resolve();
        expect(shown.reasons).toEqual([]);
    });
});
