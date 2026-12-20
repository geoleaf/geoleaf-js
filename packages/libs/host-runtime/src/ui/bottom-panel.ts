/*!
 * @geoleaf/host-runtime — The panel at the bottom of the screen
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * One panel at the bottom of the screen, for every plugin that needs one.
 *
 * The data table carried it alone: sliding in, the height it publishes, the map's corners, the
 * toolbar and the toasts it lifts. What lives here is that behaviour; what the panel SHOWS stays
 * its owner's, which brings the container already filled.
 *
 * - **One at a time.** Opening a panel asks the one already open to close, whichever plugin owns
 *   it.
 * - **Its real height, always.** The body carries `--gl-bottom-panel-height`, measured on the
 *   container and not computed from what was asked: the sheet bounds the height, so a panel
 *   dragged to 180 px on a wide screen is drawn 270 px high. Measured again whenever the size
 *   changes — dragged, or the window resized.
 * - **The keyboard.** The panel is a named region; the focus enters it on opening and goes back
 *   where it came from on closing; Escape inside it asks its owner to close it.
 * - **It leaves the screen to guidance.** When the core enters its immersive mode, the panel open
 *   is asked to close: it stood over the controls of the guidance.
 */

import css from "../css/bottom-panel.lazy.css";

import { adoptStylesheet } from "./css-adopt.js";

/** Marks the container; the sheet styles it by this and not by a class, which is the owner's. */
const PANEL_ATTR = "data-gl-bottom-panel";
/** On the body while a panel is open: what the sheet lifts the map's controls by. */
const OPEN_ATTR = "data-gl-bottom-panel-open";
const HEIGHT_VAR = "--gl-bottom-panel-height";
const VISIBLE_CLASS = "gl-is-visible";
/** The core's, on the body, while something takes the whole screen. */
const IMMERSIVE_CLASS = "gl-immersive";

/**
 * Why a panel is asked to close: `escape` — the user did; `replaced` — another panel, or the
 * immersive mode, takes the place.
 */
export type BottomPanelCloseReason = "escape" | "replaced";

/** Options of {@link createBottomPanel}. */
export interface BottomPanelOptions {
    /** The region's accessible name — "Data table". */
    label: string;
    /**
     * Asked to close: Escape inside the panel, another panel opening, or the immersive mode. The
     * owner runs its own close, which calls {@link BottomPanel.close}.
     *
     * @param reason - Who asks.
     */
    onRequestClose(reason: BottomPanelCloseReason): void;
    /** Told the height drawn, in px, on opening and at each change; `null` once closed. */
    onHeightChange?(heightPx: number | null): void;
}

/** A panel under the control of {@link createBottomPanel}. */
export interface BottomPanel {
    /** Shows the panel, after asking the one already open to close. No-op when open. */
    open(): void;
    /** Hides the panel, and gives the focus back if it was inside. No-op when closed. */
    close(): void;
    /** Closes the panel and releases its listeners. The container is its owner's to remove. */
    destroy(): void;
}

/**
 * The panel open on the page.
 *
 * 🛑 Shared through the page, not held by this module: this library is inlined into every
 * plugin, so each bundle has its own copy of this file. Two panels of two plugins would not see
 * each other through a variable here.
 */
interface PanelRegistry {
    current: { requestClose(): void } | null;
}

const REGISTRY_KEY = Symbol.for("geoleaf.host-runtime.bottom-panel");

function isRegistry(value: unknown): value is PanelRegistry {
    return typeof value === "object" && value !== null && "current" in value;
}

function registry(): PanelRegistry {
    const held: unknown = Reflect.get(document, REGISTRY_KEY);
    if (isRegistry(held)) return held;
    const fresh: PanelRegistry = { current: null };
    Reflect.set(document, REGISTRY_KEY, fresh);
    return fresh;
}

/** What holds the focus outside `container`, or `null` when nothing on the page does. */
function focusedOutside(container: HTMLElement): HTMLElement | null {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || active === document.body) return null;
    return container.contains(active) ? null : active;
}

/**
 * Makes `container` a panel at the bottom of the screen.
 *
 * The container is the caller's: its content, its classes, its initial height (`style.height`)
 * and its place in the document, which must be the body. Closed until {@link BottomPanel.open}.
 *
 * ⚠️ The focus enters the panel only when something on the page had it: a panel opened by the
 * application as the page loads takes it from nobody.
 *
 * @param container - The element to show at the bottom of the screen.
 * @param options - Its name, and what its owner does when asked to close.
 * @returns The panel's controller.
 * @example
 * const panel = createBottomPanel(box, { label: "Elevation profile", onRequestClose: hide });
 * function hide(): void {
 *     panel.close();
 * }
 * panel.open();
 */
export function createBottomPanel(
    container: HTMLElement,
    options: BottomPanelOptions
): BottomPanel {
    adoptStylesheet(css, "gl-bottom-panel");

    container.setAttribute(PANEL_ATTR, "");
    container.setAttribute("role", "region");
    container.setAttribute("aria-label", options.label);
    // Focusable by script, not by Tab: the focus lands on the region, never on its first field,
    // which would raise a phone's keyboard over the panel just opened.
    container.tabIndex = -1;

    const self = { requestClose: () => options.onRequestClose("replaced") };
    let isOpen = false;
    let opener: HTMLElement | null = null;
    let observer: ResizeObserver | null = null;
    let immersion: MutationObserver | null = null;

    const publish = (): void => {
        const height = container.offsetHeight;
        document.body.style.setProperty(HEIGHT_VAR, `${height}px`);
        options.onHeightChange?.(height);
    };

    const onKeyDown = (e: KeyboardEvent): void => {
        // A menu of the panel that closed on this key has consumed it.
        if (e.key !== "Escape" || e.defaultPrevented || e.isComposing) return;
        e.preventDefault();
        // The core's popup and side panel listen on the document: one press closes one surface.
        e.stopPropagation();
        options.onRequestClose("escape");
    };
    container.addEventListener("keydown", onKeyDown);

    /** Asks to close when the immersive mode STARTS: a panel opened during it was asked for. */
    const watchImmersion = (): void => {
        const on = (): boolean => document.body.classList.contains(IMMERSIVE_CLASS);
        let was = on();
        immersion = new MutationObserver(() => {
            const is = on();
            if (is && !was) self.requestClose();
            was = is;
        });
        immersion.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    };

    const close = (): void => {
        // Even when not opened from here: closed means not shown, whoever showed it.
        container.classList.remove(VISIBLE_CLASS);
        if (!isOpen) return;
        isOpen = false;
        // The class only asks for the hiding; until the next style pass the focus is still inside.
        const hadFocus = container.contains(document.activeElement);
        observer?.disconnect();
        observer = null;
        immersion?.disconnect();
        immersion = null;
        const reg = registry();
        // Another panel may already have taken the place: its marks on the body are not ours.
        if (reg.current === self) {
            reg.current = null;
            document.body.removeAttribute(OPEN_ATTR);
            document.body.style.removeProperty(HEIGHT_VAR);
        }
        options.onHeightChange?.(null);
        if (hadFocus && opener?.isConnected) opener.focus();
        opener = null;
    };

    return {
        open() {
            if (isOpen) return;
            // Read before the other panel closes: closing moves the focus, possibly to nowhere.
            const held = focusedOutside(container);
            const reg = registry();
            reg.current?.requestClose();
            // And again after: from inside that panel the focus went back to what had opened it,
            // which is still on screen, whereas what it left is now hidden.
            opener = focusedOutside(container) ?? held;
            reg.current = self;
            isOpen = true;
            container.classList.add(VISIBLE_CLASS);
            document.body.setAttribute(OPEN_ATTR, "");
            publish();
            if (typeof ResizeObserver !== "undefined") {
                observer = new ResizeObserver(publish);
                observer.observe(container);
            }
            watchImmersion();
            // Still sliding in from off screen: without `preventScroll` the page would scroll to it.
            if (opener) container.focus({ preventScroll: true });
        },
        close,
        destroy() {
            close();
            container.removeEventListener("keydown", onKeyDown);
        },
    };
}
