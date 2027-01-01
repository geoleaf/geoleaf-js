/**
 * @license
 * @geoleaf-plugins/guided-tour
 * © 2026 Mattieu Pottier — MIT License
 */
/** The thing shown, in a list that scrolls: a phone shows a card in a box shorter than the card. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createStepView } from "../tour/step-view.js";

const actions = { next: vi.fn(), previous: vi.fn(), quit: vi.fn() };
const content = { title: "Card", text: "Text", rank: 1, count: 1, isLast: true };

/** A list 200 px high at y = 300, scrolled by `scrolled`, holding one thing `height` px high. */
function listWith(height: number, scrolled: number): { list: HTMLElement; thing: HTMLElement } {
    const list = document.createElement("div");
    const thing = document.createElement("div");
    list.style.overflowY = "auto";
    list.append(thing);
    document.body.append(list);
    Object.defineProperty(list, "scrollHeight", { value: 1000 });
    Object.defineProperty(list, "clientHeight", { value: 200 });
    list.scrollTop = scrolled;
    vi.spyOn(list, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 300, 240, 200));
    vi.spyOn(thing, "getBoundingClientRect").mockImplementation(
        () => new DOMRect(100, 300 - list.scrollTop, 240, height)
    );
    vi.spyOn(thing, "getClientRects").mockReturnValue([new DOMRect()] as unknown as DOMRectList);
    thing.checkVisibility = () => true;
    return { list, thing };
}

afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
});

describe("a thing taller than its list", () => {
    it("is shown from its top, the drop on what is visible of it", () => {
        const { list, thing } = listWith(700, 120);
        const view = createStepView(actions, vi.fn());
        view.show(content, thing);
        expect(list.scrollTop).toBe(0);
        const drop = document.querySelector<HTMLElement>(".gl-guided-tour__drop");
        // Below the 200 px on screen, and not below the 700 px of the card.
        expect(drop?.style.translate).toBe("193px 500px");
        view.destroy();
    });

    it("leaves a shorter one in the middle of the list", () => {
        const { list, thing } = listWith(40, 30);
        const view = createStepView(actions, vi.fn());
        view.show(content, thing);
        expect(list.scrollTop).toBe(-80);
        view.destroy();
    });
});
