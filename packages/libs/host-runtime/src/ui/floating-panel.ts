/*!
 * @geoleaf/host-runtime — A floating tool panel the keyboard can reach, walk, move and leave
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The keyboard half of a floating tool panel — the editor's and the measure's pills.
 *
 * Both were mouse-only: opening them left the focus on the map toolbar, nothing inside answered
 * an arrow or Escape, and the panel moved only under a dragging pointer. What this adds is the
 * WAI-ARIA toolbar pattern, and nothing of what the panel shows:
 *
 * - **One tab stop for the tools.** `role="toolbar"`; the arrows, Home and End walk the tools
 *   (roving tabindex), and Tab leaves the panel. The arithmetic is the core's, copied
 *   (`roving.ts`).
 * - **Opening moves the focus in, closing gives it back.** {@link FloatingPanel.open} focuses the
 *   current tool; {@link FloatingPanel.close} returns the focus to what opened the panel — only
 *   if the focus was inside, so a panel closed by another tool does not steal it.
 * - **Escape closes**, by the owner's own close (`onEscape`): what closing does stays its own.
 * - **The handle moves the panel with the arrows** (Shift: a larger step), within the map —
 *   the keyboard alternative to dragging it, by the same geometry as the drag.
 */

import { applyDragOffset, readDragOffset } from "./drag.js";
import { resolveRovingIndex } from "./roving.js";

/** The tools: enabled buttons that are shown. Disabled ones cannot take the focus. */
function _tools(
    panel: HTMLElement,
    isTool: (b: HTMLButtonElement) => boolean
): HTMLButtonElement[] {
    return Array.from(panel.querySelectorAll<HTMLButtonElement>("button")).filter(
        (b) =>
            isTool(b) &&
            !b.disabled &&
            !b.closest("[hidden]") &&
            getComputedStyle(b).display !== "none"
    );
}

/** Options of {@link wireFloatingPanel}. */
export interface FloatingPanelOptions {
    /** The toolbar's accessible name. */
    label: string;
    /** `"vertical"` (default) for a pill of stacked tools. */
    orientation?: "vertical" | "horizontal";
    /** Called on Escape inside the panel — the owner closes, and calls {@link FloatingPanel.close}. */
    onEscape(): void;
    /** Which buttons are tools. Default: every button of the panel. */
    isTool?(button: HTMLButtonElement): boolean;
    /** The drag handle, made focusable and movable with the arrows. */
    handle?: {
        readonly element: HTMLElement;
        /** Its accessible name — "Move the edit menu". */
        readonly label: string;
        /** The element the panel is clamped within (the map container). */
        readonly container: HTMLElement;
        /** The element whose offset moves, resolved at key time. */
        getRoot(): HTMLElement | null;
        /** CSS custom-property prefix — `"editor"` writes `--gl-editor-left`. */
        readonly varPrefix: string;
    };
}

/** A wired panel. */
export interface FloatingPanel {
    /**
     * Call after showing the panel: remembers who opened it and moves the focus to the current
     * tool.
     *
     * @param trigger - The control that opened the panel. Default: the focused element.
     */
    open(trigger?: Element | null): void;
    /** Call after hiding the panel: gives the focus back to the opener, if it was inside. */
    close(): void;
    /** Re-reads the tools — after one was enabled, disabled, shown or hidden. */
    refresh(): void;
}

/** Arrow steps of the handle, in px. */
const STEP_PX = 10;
const LARGE_STEP_PX = 50;

/** The handle's arrows: each moves the panel by one step on its axis. */
const MOVES: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
};

/** Makes the handle a focusable control the arrows move the panel with. */
function _wireHandle(handle: NonNullable<FloatingPanelOptions["handle"]>): void {
    const el = handle.element;
    el.removeAttribute("aria-hidden");
    el.setAttribute("role", "button");
    el.tabIndex = 0;
    el.setAttribute("aria-label", handle.label);
    el.setAttribute("aria-keyshortcuts", "ArrowUp ArrowDown ArrowLeft ArrowRight");
    el.addEventListener("keydown", (e: KeyboardEvent) => {
        const move = MOVES[e.key];
        const root = handle.getRoot();
        if (!move || !root) return;
        e.preventDefault();
        e.stopPropagation();
        const step = e.shiftKey ? LARGE_STEP_PX : STEP_PX;
        const { left, top } = readDragOffset(root, handle.varPrefix);
        applyDragOffset(
            root,
            handle.container,
            handle.varPrefix,
            left,
            top,
            move[0] * step,
            move[1] * step
        );
    });
}

/**
 * Gives a floating tool panel its keyboard: toolbar role, roving focus, Escape, focus in on
 * opening and back on closing, and a handle the arrows move.
 *
 * @param panel - The panel element — the one shown and hidden, holding the tools.
 * @param options - Name, orientation, Escape, which buttons are tools, and the handle.
 * @returns The panel's controller: call `open()` after showing it, `close()` after hiding it.
 * @example
 * const keys = wireFloatingPanel(menu, { label: "Outils de mesure", onEscape: closeMenu });
 * function openMenu(trigger: HTMLElement): void {
 *     menu.hidden = false;
 *     keys.open(trigger);
 * }
 * function closeMenu(): void {
 *     menu.hidden = true;
 *     keys.close();
 * }
 */
export function wireFloatingPanel(
    panel: HTMLElement,
    options: FloatingPanelOptions
): FloatingPanel {
    const isTool = options.isTool ?? (() => true);
    let current: HTMLButtonElement | null = null;
    let opener: HTMLElement | null = null;

    panel.setAttribute("role", "toolbar");
    panel.setAttribute("aria-label", options.label);
    panel.setAttribute("aria-orientation", options.orientation ?? "vertical");

    /** One tab stop: the current tool at 0, every other at -1. */
    const refresh = (): void => {
        const tools = _tools(panel, isTool);
        if (!current || !tools.includes(current)) current = tools[0] ?? null;
        for (const b of panel.querySelectorAll<HTMLButtonElement>("button")) {
            if (isTool(b)) b.tabIndex = b === current ? 0 : -1;
        }
    };

    panel.addEventListener("focusin", (e: FocusEvent) => {
        const target = e.target;
        if (target instanceof HTMLButtonElement && isTool(target) && target !== current) {
            current = target;
            refresh();
        }
    });

    panel.addEventListener("keydown", (e: KeyboardEvent) => {
        if (e.key === "Escape") {
            e.preventDefault();
            options.onEscape();
            return;
        }
        const tools = _tools(panel, isTool);
        const at = tools.indexOf(e.target as HTMLButtonElement);
        if (at < 0) return;
        const next = resolveRovingIndex(e.key, at, tools.length);
        if (next === null) return;
        e.preventDefault();
        tools[next]?.focus();
    });

    if (options.handle) _wireHandle(options.handle);
    refresh();

    return {
        open(trigger) {
            const from = trigger ?? document.activeElement;
            const outside = from instanceof HTMLElement && from !== document.body;
            opener = outside && !panel.contains(from) ? from : opener;
            refresh();
            current?.focus();
        },
        close() {
            const active = document.activeElement;
            const focusWasInside = !active || active === document.body || panel.contains(active);
            if (focusWasInside && opener?.isConnected) opener.focus();
        },
        refresh,
    };
}
