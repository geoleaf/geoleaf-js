/*!
 * GeoLeaf Core (toast-renderer capability)
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Keeps the toast stack off the controls of an open dialog, off the open popup of the map, and off
 * the control that has the keyboard's focus.
 *
 * The stack stands above every dialog, so that a message is read while a form is open. Its usual
 * place, the bottom centre of the window, is also where a form puts its buttons: an error covered
 * « Cancel » and « Save » until it was closed. While a dialog is open the stack is placed
 * around it — beside it, else above it, else above its footer, on the part that scrolls.
 *
 * A dialog is recognised by `aria-modal="true"`, which every modal of the platform carries: the
 * renderer names none of them.
 *
 * A popup is another matter: most of the time the stack stands well under it. It reaches it when
 * a panel at the bottom of the screen lifts the stack to the middle of the map, and then covered
 * the popup's link — for good, since the clock of a toast stops under the pointer. The stack
 * leaves its place only while it would overlap the popup: beside it, else above it.
 *
 * Last, whatever the place: a control the keyboard reaches is never hidden under a toast (WCAG
 * 2.4.11). The credits of the map are the case that was met: they unfold upwards, on several
 * lines, when one of their links takes the focus, and the link landed under the stack.
 */

/** Room between the stack and what it keeps clear of, in CSS px. */
const GAP = 16;
/** The narrowest column a toast is still read in, in CSS px. */
const MIN_COLUMN = 280;
/** The width of a stack placed beside a dialog — the one of the corner positions. */
const COLUMN = 360;
/** The room above a dialog one toast needs, in CSS px. */
const MIN_BAND = 64;
/** Room left between the stack and the window's edge, or a footer, in CSS px. */
const EDGE = 8;

/** The inline declarations a placement sets; all of them are removed with it. */
const PLACED = ["left", "right", "top", "bottom", "width", "min-width", "max-width", "transform"];

/** The element children that are drawn. */
function _drawnChildren(el: Element): Element[] {
    return [...el.children].filter((child) => child.getBoundingClientRect().height > 0);
}

/**
 * The panel of the open dialog, or `null`. The last one in the page wins: a dialog opened from
 * another one comes after it.
 */
function _openPanel(): Element | null {
    const dialogs = [...document.querySelectorAll('[aria-modal="true"]')].filter(
        (el) => el.getBoundingClientRect().width > 0
    );
    const dialog = dialogs.at(-1);
    if (!dialog) return null;
    // Some dialogs carry the role on their backdrop, which fills the window around one panel.
    const box = dialog.getBoundingClientRect();
    const inner = _drawnChildren(dialog);
    const isBackdrop = box.width >= window.innerWidth && box.height >= window.innerHeight;
    return isBackdrop && inner.length === 1 ? (inner[0] ?? dialog) : dialog;
}

/** Where the stack goes around `panel`, as inline declarations; `null` when nothing is better. */
function _placementAround(panel: Element): Record<string, string> | null {
    const box = panel.getBoundingClientRect();
    const beside = window.innerWidth - box.right - 2 * GAP;
    if (beside >= MIN_COLUMN) {
        const width = `${Math.min(COLUMN, beside)}px`;
        return { left: `${box.right + GAP}px`, right: "auto", width, "min-width": "0" };
    }
    const across = { left: `${EDGE}px`, right: `${EDGE}px`, "min-width": "0" };
    if (box.top >= MIN_BAND) return { ...across, top: `${EDGE}px`, bottom: "auto" };
    // A footer, not a dialog of one block: it takes a small part of the panel, at its foot.
    const footer = _drawnChildren(panel).at(-1)?.getBoundingClientRect();
    if (!footer || footer.height > box.height / 3) return null;
    return { ...across, top: "auto", bottom: `${window.innerHeight - footer.top + EDGE}px` };
}

/** The popup open on the map, or `null`. The engine's class: every popup of the map carries it. */
function _openPopup(): Element | null {
    return document.querySelector(".maplibregl-popup");
}

/**
 * Where the stack goes to leave `popup` readable, as inline declarations; `null` when it does not
 * cover it, or when nothing is better. To be called with the stack in the stylesheet's place.
 *
 * The bottom edge stays the stylesheet's beside the popup: it follows the panel under it.
 */
function _placementOffPopup(stack: HTMLElement, popup: Element): Record<string, string> | null {
    const own = stack.getBoundingClientRect();
    const box = popup.getBoundingClientRect();
    const isApart =
        own.right <= box.left ||
        own.left >= box.right ||
        own.bottom <= box.top ||
        own.top >= box.bottom;
    if (isApart) return null;
    const after = window.innerWidth - box.right - 2 * GAP;
    const before = box.left - 2 * GAP;
    const room = after >= MIN_COLUMN ? after : before;
    if (room >= MIN_COLUMN) {
        const width = Math.min(COLUMN, room);
        const left = room === after ? box.right + GAP : box.left - GAP - width;
        return {
            left: `${left}px`,
            right: "auto",
            width: `${width}px`,
            "min-width": "0",
            transform: "none",
        };
    }
    // `top` and not a `bottom` above the popup: the stylesheet animates `bottom`, and a stack in
    // motion cannot be measured.
    return own.height + 2 * EDGE <= box.top ? { top: `${EDGE}px`, bottom: "auto" } : null;
}

/**
 * Where the stack goes to show the control that has the keyboard's focus, as inline declarations:
 * just above it. `null` when it hides less than half of it, or when there is no room above.
 *
 * Half, and not an overlap: a region that takes the focus, the map itself, is larger than the
 * stack and stays seen around it.
 */
function _placementOffFocus(stack: HTMLElement): Record<string, string> | null {
    const focused = document.activeElement;
    if (!focused || stack.contains(focused) || !focused.matches(":focus-visible")) return null;
    const own = stack.getBoundingClientRect();
    const box = focused.getBoundingClientRect();
    const across = Math.min(own.right, box.right) - Math.max(own.left, box.left);
    const down = Math.min(own.bottom, box.bottom) - Math.max(own.top, box.top);
    if (across <= 0 || down <= 0 || across * down < (box.width * box.height) / 2) return null;
    const top = box.top - EDGE - own.height;
    return top >= EDGE ? { top: `${top}px`, bottom: "auto" } : null;
}

/** Writes a placement on the stack. */
function _apply(stack: HTMLElement, placement: Record<string, string> | null | false): void {
    if (!placement) return;
    for (const [name, value] of Object.entries(placement)) stack.style.setProperty(name, value);
}

/** Gives the stack back to the stylesheet. */
function _release(stack: HTMLElement): void {
    for (const name of PLACED) stack.style.removeProperty(name);
    if (stack.style.length === 0) stack.removeAttribute("style");
}

/**
 * Places the stack for what is open now, a dialog first, or gives it back to the stylesheet; then
 * moves it off the focused control, which the place just chosen may hide.
 */
function _place(stack: HTMLElement, popup: Element | null): void {
    _release(stack);
    const panel = _openPanel();
    const around = panel && _placementAround(panel);
    // Centred by the stylesheet with a shift, which an explicit place does not want.
    const placement = around
        ? { transform: "none", ...around }
        : !panel && popup && _placementOffPopup(stack, popup);
    _apply(stack, placement);
    _apply(stack, _placementOffFocus(stack));
}

/**
 * Keeps the stack clear of the open dialog, or of the map's popup, and of the control that has the
 * keyboard's focus, for as long as it holds a toast: either may open under a toast already shown,
 * and close before it, and the focus moves.
 *
 * The page is watched only while a toast is shown. The watch ends by itself with the last one.
 *
 * @param stack - The toast container.
 * @returns A function that stops the watch and gives the stack back to the stylesheet.
 *
 * @example
 * ```ts
 * const stop = keepClearOfOpenSurfaces(container);
 * ```
 */
export function keepClearOfOpenSurfaces(stack: HTMLElement): () => void {
    let watched: Element | null = null;
    /** The two inline styles that bring the popup and the stack together: see `follow`. */
    const moves = new MutationObserver(() => _place(stack, watched));
    /**
     * Follows the popup, which moves with the map, and the body, where a panel at the bottom of
     * the screen writes the height that lifts the stack. Neither is watched without a popup.
     */
    const follow = (popup: Element | null): void => {
        if (popup === watched) return;
        moves.disconnect();
        watched = popup;
        if (!popup) return;
        for (const el of [popup, document.body])
            moves.observe(el, { attributes: true, attributeFilter: ["style"] });
    };
    const place = (): void => {
        follow(_openPopup());
        _place(stack, watched);
    };
    // The stack slides to the height a panel gives it: judged again once it has arrived.
    const settled = (e: Event): void => {
        if (e.target === stack) place();
    };
    const observer = new MutationObserver(() => {
        if (stack.childElementCount === 0) stop();
        else place();
    });
    const stop = (): void => {
        observer.disconnect();
        follow(null);
        window.removeEventListener("resize", place);
        document.removeEventListener("focusin", place);
        document.removeEventListener("scroll", place, true);
        stack.removeEventListener("transitionend", settled);
        _release(stack);
    };
    place();
    window.addEventListener("resize", place);
    document.addEventListener("focusin", place);
    // The browser scrolls a control into view after it has given it the focus.
    document.addEventListener("scroll", place, true);
    stack.addEventListener("transitionend", settled);
    observer.observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["aria-modal", "hidden", "open"],
    });
    return stop;
}
