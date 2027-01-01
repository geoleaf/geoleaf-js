/*!
 * @geoleaf-plugins/guided-tour — The drop and the bubble
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Draws a step over the interface, which stays usable: no veil, and no focus trap. The focus goes to
 * the bubble, a dialog that is not modal; Tab goes from its last button to the thing shown.
 */
import { adoptStylesheet, createEl, createShapesIcon, tLabel } from "@geoleaf/host-runtime";
import css from "../css/guided-tour.lazy.css";
import { isShown } from "./marks.js";
import { place, type Box, type Room } from "./placement.js";

/** What a step says. */
export interface StepText {
    readonly title: string;
    readonly text: string;
    readonly rank: number;
    readonly count: number;
    readonly isLast: boolean;
}

/** What the buttons do. */
interface StepActions {
    next(): void;
    previous(): void;
    quit(): void;
}

/** What a step points at: an element, or a region read each time. */
export type Target = HTMLElement | (() => Box | null);

/** The drawing of one tour. */
interface StepView {
    show(text: StepText, target: Target | null): void;
    /** Takes the drop and the bubble away between two steps. */
    clear(): void;
    destroy(): void;
}

/** The id the thing shown is linked by. */
const BUBBLE_ID = "gl-guided-tour-bubble";
const FOLLOW_EVERY = 100;
const DROP_PATH = "M27 2C31 11 40 18 40 29a13 13 0 0 1-26 0C14 18 23 11 27 2Z";

function createDrop(): HTMLElement {
    const drop = createEl("div", "gl-guided-tour__drop");
    drop.setAttribute("aria-hidden", "true");
    drop.append(
        createShapesIcon(
            54,
            54,
            [
                ["circle", { class: "gl-guided-tour__wave", cx: "27", cy: "29", r: "25" }],
                ["circle", { class: "gl-guided-tour__halo", cx: "27", cy: "29", r: "19" }],
                ["path", { class: "gl-guided-tour__body", d: DROP_PATH }],
            ],
            { viewBox: "0 0 54 54" }
        )
    );
    return drop;
}

function button(label: string, look: string, onClick: () => void): HTMLButtonElement {
    const el = createEl("button", `gl-guided-tour__button ${look}`);
    el.type = "button";
    el.textContent = label;
    el.addEventListener("click", onClick);
    return el;
}

function createBubble(content: StepText, actions: StepActions): HTMLElement {
    const bubble = createEl("div", "gl-guided-tour__bubble");
    bubble.id = BUBBLE_ID;
    bubble.tabIndex = -1;
    bubble.setAttribute("role", "dialog");
    bubble.setAttribute("aria-labelledby", `${BUBBLE_ID}-title`);
    bubble.setAttribute("aria-describedby", `${BUBBLE_ID}-text ${BUBBLE_ID}-rank`);
    const title = createEl("h2", "gl-guided-tour__title");
    title.id = `${BUBBLE_ID}-title`;
    title.textContent = content.title;
    const text = createEl("p", "gl-guided-tour__text");
    text.id = `${BUBBLE_ID}-text`;
    text.textContent = content.text;
    const rank = createEl("span", "gl-guided-tour__rank");
    rank.id = `${BUBBLE_ID}-rank`;
    rank.textContent = tLabel("guided-tour.bubble.rank")
        .replace("{0}", String(content.rank))
        .replace("{1}", String(content.count));
    const foot = createEl("div", "gl-guided-tour__foot");
    foot.append(rank);
    if (content.rank > 1) {
        foot.append(button(tLabel("guided-tour.bubble.previous"), "is-plain", actions.previous));
    }
    const nextKey = content.isLast ? "guided-tour.bubble.finish" : "guided-tour.bubble.next";
    foot.append(button(tLabel(nextKey), "is-main", actions.next));
    const quit = button(tLabel("guided-tour.bubble.quit"), "is-quit", actions.quit);
    bubble.append(title, text, foot, quit);
    return bubble;
}

/** The arrows turn the pages; Tab on the last button goes to the thing shown. */
function wireKeys(
    bubble: HTMLElement,
    actions: StepActions,
    shown: () => HTMLElement | null
): void {
    bubble.addEventListener("keydown", (e) => {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        const isLeaving = e.key === "Tab" && !e.shiftKey && e.target === bubble.lastElementChild;
        if (isLeaving) {
            if (!goTo(shown())) return;
        } else if (e.key === "ArrowRight" || (e.key === "Enter" && e.target === bubble)) {
            actions.next();
        } else if (e.key === "ArrowLeft") actions.previous();
        else return;
        e.preventDefault();
        e.stopPropagation();
    });
}

/** Gives the focus to the button shown; `false` when there is none, or when it takes no focus. */
function goTo(target: HTMLElement | null): boolean {
    target?.focus();
    return target !== null && document.activeElement === target;
}

/** The list something stands in, when it is long enough to scroll. */
function listOf(target: HTMLElement): HTMLElement | null {
    for (let list = target.parentElement; list; list = list.parentElement) {
        if (list === document.body) return null;
        if (list.scrollHeight <= list.clientHeight + 1) continue;
        if (/auto|scroll/.test(getComputedStyle(list).overflowY)) return list;
    }
    return null;
}

/** The box of an element, without the part its list hides when it is taller than the list. */
function visibleBox(target: HTMLElement): Box {
    const box = target.getBoundingClientRect();
    const room = listOf(target)?.getBoundingClientRect();
    if (!room || box.height <= room.height) return box;
    const y = Math.max(box.top, room.top);
    return { x: box.x, y, width: box.width, height: Math.min(box.bottom, room.bottom) - y };
}

function boxOf(target: Target | null): Box | null {
    if (target === null) return null;
    if (typeof target === "function") return target();
    return target.isConnected && isShown(target) ? visibleBox(target) : null;
}

/** How far from the edges of a list what is shown must stand, for its drop to be seen. */
const MARGIN = 60;

/**
 * Brings what is shown away from the edges of the list it is in; what is taller than its list is
 * shown from its top. The page itself never moves.
 */
function bringIn(target: HTMLElement): void {
    const list = listOf(target);
    if (!list) return;
    const box = target.getBoundingClientRect();
    const room = list.getBoundingClientRect();
    if (box.height > room.height) list.scrollTop += box.top - room.top;
    else if (box.top < room.top + MARGIN || box.bottom > room.bottom - MARGIN) {
        list.scrollTop += box.top + box.height / 2 - (room.top + room.height / 2);
    }
}

/** The boxes of what matches and is on screen. */
export function boxesOf(selector: string): Box[] {
    return [...document.querySelectorAll(selector)]
        .filter(isShown)
        .map((el) => el.getBoundingClientRect())
        .filter((box) => box.width > 0 && box.height > 0);
}

/** On a phone, where the bars at the foot of the screen begin. */
function footOf(view: Box): number | undefined {
    if (!document.querySelector('[data-gl-layout="narrow"]')) return undefined;
    const bars = boxesOf(".gl-shell > :is(.gl-shell__ribbon, .gl-shell__nav, .gl-shell__status)");
    return Math.min(
        view.y + view.height,
        ...bars.filter((b) => b.y > view.height / 2).map((b) => b.y)
    );
}

/** What the placement needs to know of the screen. */
function roomFor(bubble: HTMLElement, box: Box | null): Room {
    const view = { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };
    const foot = footOf(view);
    return {
        ...(box && { target: box }),
        bubble: { width: bubble.offsetWidth, height: bubble.offsetHeight },
        view,
        avoid: boxesOf(".gl-shell__pane"),
        ...(foot !== undefined && { foot }),
    };
}

/**
 * Creates the drawing.
 *
 * @param actions - What the buttons do.
 * @param onLost - Called once when the thing shown leaves the screen: the interface was drawn again.
 */
export function createStepView(actions: StepActions, onLost: () => void): StepView {
    adoptStylesheet(css, "gl-guided-tour");
    const root = createEl("div", "gl-guided-tour");
    const drop = createDrop();
    document.body.append(root);
    let bubble: HTMLElement | null = null;
    let target: Target | null = null;
    let last = "";

    const position = (): void => {
        if (!bubble) return;
        const box = boxOf(target);
        if (target !== null && box === null) {
            target = null;
            onLost();
            return;
        }
        const room = roomFor(bubble, box);
        const key = JSON.stringify([room, box && [box.x, box.y, box.width, box.height]]);
        if (key === last) return;
        last = key;
        const at = place(room);
        bubble.style.translate = `${at.bubble.x}px ${at.bubble.y}px`;
        drop.hidden = !at.drop;
        if (!at.drop) return;
        drop.setAttribute("data-side", at.drop.side);
        drop.style.translate = `${at.drop.x}px ${at.drop.y}px`;
    };

    const link = (element: HTMLElement | null, isLinked: boolean): void => {
        if (isLinked) element?.setAttribute("aria-details", BUBBLE_ID);
        else if (element?.getAttribute("aria-details") === BUBBLE_ID) {
            element.removeAttribute("aria-details");
        }
    };
    const element = (): HTMLElement | null => (target instanceof HTMLElement ? target : null);
    const clear = (): void => {
        link(element(), false);
        bubble?.remove();
        drop.remove();
        bubble = null;
        target = null;
        last = "";
    };

    const timer = setInterval(position, FOLLOW_EVERY);
    window.addEventListener("resize", position);
    document.addEventListener("scroll", position, { capture: true, passive: true });

    return {
        show(text, shown) {
            clear();
            target = shown;
            bubble = createBubble(text, actions);
            wireKeys(bubble, actions, element);
            root.append(drop, bubble);
            link(element(), true);
            if (target instanceof HTMLElement) bringIn(target);
            position();
            bubble.focus({ preventScroll: true });
        },
        clear,
        destroy() {
            clear();
            clearInterval(timer);
            window.removeEventListener("resize", position);
            document.removeEventListener("scroll", position, { capture: true });
            root.remove();
        },
    };
}
