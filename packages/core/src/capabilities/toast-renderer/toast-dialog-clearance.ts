/*!
 * GeoLeaf Core (toast-renderer capability)
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Keeps the toast stack off the controls of an open dialog.
 *
 * The stack stands above every dialog, so that a message is read while a form is open. Its usual
 * place, the bottom centre of the window, is also where a form puts its buttons: an error covered
 * « Cancel » and « Save » until it was closed. While a dialog is open the stack is placed
 * around it — beside it, else above it, else above its footer, on the part that scrolls.
 *
 * A dialog is recognised by `aria-modal="true"`, which every modal of the platform carries: the
 * renderer names none of them.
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

/** Places the stack for the dialog open now, or gives it back to the stylesheet. */
function _place(stack: HTMLElement): void {
    const panel = _openPanel();
    const placement = panel && _placementAround(panel);
    for (const name of PLACED) stack.style.removeProperty(name);
    if (!placement) {
        if (stack.style.length === 0) stack.removeAttribute("style");
        return;
    }
    // Centred by the stylesheet with a shift, which an explicit place does not want.
    stack.style.setProperty("transform", "none");
    for (const [name, value] of Object.entries(placement)) stack.style.setProperty(name, value);
}

/**
 * Keeps the stack clear of the open dialog for as long as it holds a toast: a dialog may open
 * under a toast already shown, and close before it.
 *
 * The page is watched only while a toast is shown. The watch ends by itself with the last one.
 *
 * @param stack - The toast container.
 * @returns A function that stops the watch and gives the stack back to the stylesheet.
 *
 * @example
 * ```ts
 * const stop = keepClearOfDialogs(container);
 * ```
 */
export function keepClearOfDialogs(stack: HTMLElement): () => void {
    const place = (): void => _place(stack);
    const observer = new MutationObserver(() => {
        if (stack.childElementCount === 0) stop();
        else place();
    });
    const stop = (): void => {
        observer.disconnect();
        window.removeEventListener("resize", place);
        for (const name of PLACED) stack.style.removeProperty(name);
        if (stack.style.length === 0) stack.removeAttribute("style");
    };
    place();
    window.addEventListener("resize", place);
    observer.observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["aria-modal", "hidden", "open"],
    });
    return stop;
}
