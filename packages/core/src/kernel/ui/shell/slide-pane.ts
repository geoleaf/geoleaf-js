/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * One pane of the interface: it slides over the map, then takes its room in one go.
 *
 * 🛑 The map is never resized while the pane slides. Each step would allocate its drawing surface
 * again, and the map would flicker through a dozen sizes. The engine keeps its centre and its zoom
 * when its box changes, so nothing here moves the view.
 *
 * On a phone the same pane is a sheet: it lies over the map at one of three heights, and only the
 * lowest one, its header alone, takes its room from the map. A fitted sheet serves a content that is
 * used together with the map: as high as that content, up to half, it takes its room too.
 */
import { getLabel } from "../../../utils/i18n/i18n.js";
import { isSheetLayout, type ShellLayout } from "./layout.js";
import { shellBlock, shellButton } from "./shell-dom.js";

/** The side a pane holds. */
export type PaneSide = "left" | "right" | "bottom";

/** The heights of a sheet: its header alone, half of the map, all of it. */
export type SheetSize = "peek" | "half" | "full";

/** A pane and what drives it. */
export interface SlidePane {
    readonly el: HTMLElement;
    isOpen(): boolean;
    /**
     * Opens it, or serves another content. `isInstant` reserves the room at once: the view is about
     * to be framed in it. `isFitted`: the content is used together with the map.
     */
    open(isInstant?: boolean, isFitted?: boolean): void;
    close(): void;
    setLayout(layout: ShellLayout): void;
    setSize(size: SheetSize): void;
    /** Stops what is still running. */
    dispose(): void;
}

const OPEN_CLASS = "gl-is-open";

/** How far the handle is dragged, in CSS pixels, before it is more than a press. */
const DRAG_MIN = 40;

/** How long the pane takes to slide, in ms, as the stylesheet says; `0` when it does not. */
function slideMs(el: HTMLElement): number {
    const seconds = parseFloat(getComputedStyle(el).transitionDuration);
    return Number.isFinite(seconds) ? seconds * 1000 : 0;
}

/** The class of each side, written out for the tools that look for unused styles. */
const SIDE_CLASSES: Readonly<Record<PaneSide, string>> = {
    left: "gl-shell__pane--left",
    right: "gl-shell__pane--right",
    bottom: "gl-shell__pane--bottom",
};

/**
 * The handle of a sheet: dragged or pressed, it changes the height. Every gesture has its button:
 * a press goes from half to full and back, and the header closes.
 */
function createHandle(
    el: HTMLElement,
    getSize: () => SheetSize,
    onSize: (size: SheetSize | null) => void
): { button: HTMLButtonElement; sync(): void } {
    let start: number | null = null;
    let isDragged = false;
    const button = shellButton({
        label: getLabel("ui.shell.sheet_size"),
        look: "icon",
        onClick: () => {
            if (!isDragged) onSize(getSize() === "full" ? "half" : "full");
            isDragged = false;
        },
    });
    button.classList.add("gl-shell__handle");
    const end = (y: number): void => {
        if (start === null) return;
        const moved = y - start;
        start = null;
        el.style.removeProperty("translate");
        isDragged = Math.abs(moved) >= DRAG_MIN;
        if (!isDragged) return;
        if (moved < 0) onSize(getSize() === "peek" ? "half" : "full");
        else onSize(getSize() === "full" ? "half" : null);
    };
    button.addEventListener("pointerdown", (e) => {
        start = e.clientY;
        isDragged = false;
        button.setPointerCapture(e.pointerId);
    });
    button.addEventListener("pointermove", (e) => {
        if (start !== null) el.style.translate = `0 ${Math.max(0, e.clientY - start)}px`;
    });
    button.addEventListener("pointerup", (e) => end(e.clientY));
    button.addEventListener("pointercancel", () => end(start ?? 0));
    return {
        button,
        sync: () => button.setAttribute("aria-expanded", String(getSize() === "full")),
    };
}

/** Whether an open pane takes its room from the map, rather than covering it. */
function doesPush(
    layout: ShellLayout,
    side: PaneSide,
    { size, isFit }: { readonly size: SheetSize; readonly isFit: boolean }
): boolean {
    if (layout === "landscape") return false;
    if (layout === "narrow") return size === "peek" || (isFit && size === "half");
    return layout === "wide" || side === "bottom";
}

/** Where the sheet of a phone writes how high it stands: what floats over the page reads it there. */
const SHEET_TOP = "--gl-shell-sheet-top";

/**
 * How far the top of a sheet is from the foot of the window. Read on the layout, not on the box:
 * a sheet that slides in already says where it will stop.
 */
function sheetTop(el: HTMLElement): string {
    const from = (el.offsetParent ?? document.body).getBoundingClientRect().top;
    return `${Math.round(window.innerHeight - from - el.offsetTop)}px`;
}

/**
 * Tells the page where a sheet stands while it is shown; then takes back what it said, never what
 * another sheet said since.
 */
function createAnnouncer(el: HTMLElement): (isSheet: boolean) => void {
    let said = "";
    return (isSheet) => {
        const { style } = document.body;
        if (isSheet) {
            said = sheetTop(el);
            style.setProperty(SHEET_TOP, said);
            return;
        }
        if (said !== "" && style.getPropertyValue(SHEET_TOP) === said) {
            style.removeProperty(SHEET_TOP);
        }
        said = "";
    };
}

/**
 * Builds a pane, closed.
 *
 * @param frame - The shell's frame. It carries the room each pane takes, as `--gl-shell-<side>`.
 * @param side - The side it holds.
 * @param options - `label`: its name, for a screen reader. `onDismiss`: the sheet dragged away.
 * @returns The pane, to be placed in the frame by the caller.
 */
export function createSlidePane(
    frame: HTMLElement,
    side: PaneSide,
    options: { readonly label: string; onDismiss(): void }
): SlidePane {
    const el = shellBlock("gl-shell__pane", "section");
    el.classList.add(SIDE_CLASSES[side]);
    el.setAttribute("aria-label", options.label);
    el.hidden = true;
    const room = `--gl-shell-${side}`;
    let isOpen = false;
    let layout: ShellLayout = "wide";
    let size: SheetSize = "half";
    let isFit = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let isSettled = false;

    const announce = createAnnouncer(el);
    const reserve = (): void => {
        announce(isOpen && layout === "narrow");
        if (!isOpen || !doesPush(layout, side, { size, isFit })) {
            for (const name of [room, "--gl-shell-bottom"]) {
                if (name === room || isSheetLayout(layout)) frame.style.removeProperty(name);
            }
            return;
        }
        const isLow = side === "bottom" || isSheetLayout(layout);
        const taken = isLow ? el.offsetHeight : el.offsetWidth;
        frame.style.setProperty(isLow ? "--gl-shell-bottom" : room, `${taken}px`);
    };
    const after = (ms: number, step: () => void): void => {
        clearTimeout(timer);
        if (ms > 0) timer = setTimeout(step, ms);
        else step();
    };
    const setSize = (next: SheetSize): void => {
        size = next;
        el.dataset.glSize = next === "half" && isFit ? "fit" : next;
        handle.sync();
        reserve();
    };
    const handle = createHandle(
        el,
        () => size,
        (next) => {
            if (next !== null) setSize(next);
            // What serves the map steps aside from it: its close button ends it.
            else if (isFit) setSize("peek");
            else options.onDismiss();
        }
    );
    // Its height follows its content, once it has slid in.
    const resized = new ResizeObserver(() => {
        if (isSettled) reserve();
    });
    resized.observe(el);
    el.append(handle.button);
    setSize("half");

    return {
        el,
        isOpen: () => isOpen,
        setSize,
        setLayout(next) {
            layout = next;
            reserve();
        },
        open(isInstant = false, isFitted = false) {
            const hasChanged = isFit !== isFitted;
            isFit = isFitted;
            if (isOpen) {
                if (hasChanged) setSize("half");
                return;
            }
            isOpen = true;
            // Every opening starts at half: a height chosen for another content is not this one's.
            setSize("half");
            frame.style.removeProperty(room);
            el.hidden = false;
            announce(layout === "narrow");
            // Commits the closed position first: without it the browser has nothing to slide from.
            if (!isInstant) void el.offsetWidth;
            el.classList.add(OPEN_CLASS);
            after(isInstant ? 0 : slideMs(el), () => {
                isSettled = true;
                reserve();
            });
        },
        close() {
            if (!isOpen) return;
            isOpen = false;
            isSettled = false;
            // The map takes its room back first, under the pane, which then uncovers it.
            reserve();
            el.classList.remove(OPEN_CLASS);
            after(slideMs(el), () => {
                el.hidden = true;
            });
        },
        dispose() {
            clearTimeout(timer);
            resized.disconnect();
            isOpen = false;
            reserve();
        },
    };
}
