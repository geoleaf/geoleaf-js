/**
 * The toolbar's floating tooltip (WCAG 1.4.13): it is lit one animation frame after its button
 * takes the focus or the pointer, so a button left before that frame must not get it back.
 *
 * It is for a pointer that hovers and for the keyboard, never after a finger.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
    attachTooltipHandlers,
    createTooltipDom,
} from "../../src/kernel/ui/mobile/toolbar-tooltip.js";

let frames: FrameRequestCallback[];
/** What the browser answers to `:focus-visible`; jsdom knows nothing of the last input used. */
let keyboard: boolean;

beforeEach(() => {
    frames = [];
    keyboard = true;
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
        frames.push(cb);
        return frames.length;
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
    document.body.replaceChildren();
});

function mount() {
    const glMain = document.createElement("div");
    const wrapper = document.createElement("div");
    const buttons = ["Couches", "Filtres"].map((label) => {
        const b = document.createElement("button");
        b.setAttribute("data-tooltip", label);
        b.matches = (selector: string) => selector === ":focus-visible" && keyboard;
        wrapper.appendChild(b);
        return b;
    });
    const tip = createTooltipDom();
    glMain.append(wrapper, tip);
    document.body.appendChild(glMain);
    attachTooltipHandlers(wrapper, glMain);
    return { tip, buttons };
}

/** jsdom has no `PointerEvent`: the type of pointer is written on a plain event. */
function pointer(button: HTMLElement, type: string, pointerType: string): void {
    button.dispatchEvent(Object.assign(new Event(type), { pointerType }));
}

const runFrames = () => frames.splice(0).forEach((cb) => cb(0));

describe("toolbar tooltip", () => {
    it("shows the focused button's label once the frame has run", () => {
        const { tip, buttons } = mount();
        buttons[0]!.focus();
        runFrames();
        expect(tip.classList.contains("gl-is-visible")).toBe(true);
        expect(tip.textContent).toBe("Couches");
    });

    it("🛑 a button left before the frame does not get its tooltip back", () => {
        const { tip, buttons } = mount();
        buttons[0]!.focus();
        buttons[0]!.blur();
        runFrames();
        expect(tip.classList.contains("gl-is-visible")).toBe(false);
        expect(tip.style.display).toBe("none");
    });

    it("tabbing through the bar leaves only the last button's tooltip", () => {
        const { tip, buttons } = mount();
        buttons[0]!.focus();
        buttons[1]!.focus();
        runFrames();
        expect(tip.classList.contains("gl-is-visible")).toBe(true);
        expect(tip.textContent).toBe("Filtres");
    });

    it("shows under a mouse, and leaves a moment after it", () => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        const { tip, buttons } = mount();
        pointer(buttons[0]!, "pointerenter", "mouse");
        runFrames();
        expect(tip.classList.contains("gl-is-visible")).toBe(true);

        pointer(buttons[0]!, "pointerleave", "mouse");
        vi.advanceTimersByTime(299);
        expect(tip.classList.contains("gl-is-visible")).toBe(true);
        vi.advanceTimersByTime(1);
        expect(tip.classList.contains("gl-is-visible")).toBe(false);
        vi.useRealTimers();
    });

    it("stays hidden under a finger, and when a panel hands the focus back after one", () => {
        keyboard = false;
        const { tip, buttons } = mount();
        pointer(buttons[0]!, "pointerenter", "touch");
        runFrames();
        expect(tip.classList.contains("gl-is-visible")).toBe(false);

        buttons[0]!.focus();
        runFrames();
        expect(tip.classList.contains("gl-is-visible")).toBe(false);
    });
});
