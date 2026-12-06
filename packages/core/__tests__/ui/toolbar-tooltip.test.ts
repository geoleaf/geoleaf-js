/**
 * The toolbar's floating tooltip (WCAG 1.4.13): it is lit one animation frame after its button
 * takes the focus or the pointer, so a button left before that frame must not get it back.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
    attachTooltipHandlers,
    createTooltipDom,
} from "../../src/kernel/ui/mobile/toolbar-tooltip.js";

let frames: FrameRequestCallback[];

beforeEach(() => {
    frames = [];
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
        wrapper.appendChild(b);
        return b;
    });
    const tip = createTooltipDom();
    glMain.append(wrapper, tip);
    document.body.appendChild(glMain);
    attachTooltipHandlers(wrapper, glMain);
    return { tip, buttons };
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
});
