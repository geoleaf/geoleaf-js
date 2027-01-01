/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The disclosure behind a button that opens a short list of choices, and says whether it is open.
 *
 * The button carries `aria-expanded` and `aria-controls`; the list is a labelled `group` of plain
 * buttons — not a menu, whose role would promise keys nobody handles. The list is inserted right
 * AFTER its button (DOM order is tab order) and receives the focus on its active entry.
 *
 * One list at a time: opening one closes the other. Escape closes it and returns the focus to
 * its button; a click outside, or the focus leaving both the button and the list, closes it.
 *
 * Once inserted, the list is measured: taller than the window it is bounded and scrolls, past an
 * edge it is shifted back inside. Both go through custom properties the stylesheet reads
 * (`--gl-choice-shift`, `--gl-choice-shift-x`, `--gl-choice-max-height`), so a host's own rule still wins.
 */

/** Space kept between the list and the window's edges, in CSS pixels. */
const EDGE = 8;

/** The open disclosure, if any — one at a time across every caller. */
let _open: {
    button: HTMLElement;
    list: HTMLElement;
    onDocument: (e: Event) => void;
    onFocusOut: (e: FocusEvent) => void;
} | null = null;

let _idCounter = 0;

/** How many callers keep the open list in place. */
let _holds = 0;

/**
 * Keeps the list open when the focus or a click goes elsewhere: what explains one of its entries
 * takes both. Escape, a choice and `closeChoicePopover()` still close it.
 *
 * @returns Gives the hold up, and closes the list once nobody holds it. Idempotent.
 *
 * @example
 * ```ts
 * const release = holdChoicePopover();
 * release();
 * ```
 */
export function holdChoicePopover(): () => void {
    let isHeld = true;
    _holds += 1;
    return () => {
        if (!isHeld) return;
        isHeld = false;
        _holds -= 1;
        if (_holds === 0) closeChoicePopover();
    };
}

/**
 * Closes the open list, if any, and tells its button so.
 *
 * @example
 * ```ts
 * closeChoicePopover();
 * ```
 */
export function closeChoicePopover(): void {
    if (!_open) return;
    const { button, list, onDocument, onFocusOut } = _open;
    _open = null;
    if (typeof document !== "undefined") {
        document.removeEventListener("click", onDocument, true);
        document.removeEventListener("keydown", onDocument, true);
    }
    list.removeEventListener("focusout", onFocusOut);
    list.remove();
    button.setAttribute("aria-expanded", "false");
    button.removeAttribute("aria-controls");
}

/**
 * Keeps an inserted list inside the window: bounded to the window's height, and shifted back
 * from the edge it runs past. Measured once, at opening.
 */
function _keepInWindow(list: HTMLElement): void {
    if (typeof window === "undefined") return;
    const room = Math.max(window.innerHeight - 2 * EDGE, 0);
    list.style.setProperty("--gl-choice-max-height", `${room}px`);
    const r = list.getBoundingClientRect();
    let shift = 0;
    if (r.top < EDGE) shift = EDGE - r.top;
    else if (r.bottom > window.innerHeight - EDGE) {
        shift = Math.max(window.innerHeight - EDGE - r.bottom, EDGE - r.top);
    }
    if (shift !== 0) list.style.setProperty("--gl-choice-shift", `${Math.round(shift)}px`);
    // The left edge wins over the right one: a list wider than the window shows where it begins.
    const across = Math.max(Math.min(window.innerWidth - EDGE - r.right, 0), EDGE - r.left);
    const isOut = r.right > window.innerWidth - EDGE || r.left < EDGE;
    if (isOut) list.style.setProperty("--gl-choice-shift-x", `${Math.round(across)}px`);
}

/** The entry the focus lands on when the list opens: the active one, else the first. */
function _initialFocus(list: HTMLElement): HTMLElement | null {
    return (
        list.querySelector<HTMLElement>('[aria-current="true"]') ??
        list.querySelector<HTMLElement>("button, select, input")
    );
}

/**
 * Prepares a button to drive a choice list: `aria-expanded="false"`, and no `aria-haspopup`
 * (a list of buttons is not a menu).
 *
 * @param button - The button that will toggle the list.
 *
 * @example
 * ```ts
 * const btn = document.createElement("button");
 * initChoiceButton(btn);
 * ```
 */
export function initChoiceButton(button: HTMLElement): void {
    button.setAttribute("aria-expanded", "false");
    button.removeAttribute("aria-haspopup");
}

/**
 * Opens the list `build()` returns under `button`, or closes it when it is already open.
 *
 * @param button - The button the list belongs to.
 * @param build - Builds the list: a container of `<button>` entries, the active one carrying
 *   `aria-current="true"`. It is given `role="group"` here; its `aria-label` is the caller's.
 *
 * @example
 * ```ts
 * btn.addEventListener("click", () => toggleChoicePopover(btn, () => buildMyList()));
 * ```
 */
export function toggleChoicePopover(button: HTMLElement, build: () => HTMLElement): void {
    const wasOpenHere = _open?.button === button;
    closeChoicePopover();
    if (wasOpenHere || typeof document === "undefined") return;

    const list = build();
    list.setAttribute("role", "group");
    list.id ||= `gl-choice-popover-${++_idCounter}`;
    button.after(list);
    button.setAttribute("aria-expanded", "true");
    button.setAttribute("aria-controls", list.id);

    const onDocument = (e: Event) => {
        if (e.type === "keydown") {
            if ((e as KeyboardEvent).key !== "Escape") return;
            // The press is spent: the surface under the list does not close with it.
            e.preventDefault();
            closeChoicePopover();
            button.focus(); // returning focus is what makes Escape usable by keyboard
            return;
        }
        if (_holds > 0) return;
        const target = e.target as Node | null;
        if (target && (list.contains(target) || button.contains(target))) return;
        closeChoicePopover();
    };
    const onFocusOut = (e: FocusEvent) => {
        if (_holds > 0) return;
        const next = e.relatedTarget as Node | null;
        if (next && (list.contains(next) || button.contains(next))) return;
        // Focus going nowhere (a click on a non-focusable spot) is the click handler's case.
        if (next) closeChoicePopover();
    };
    document.addEventListener("click", onDocument, true);
    document.addEventListener("keydown", onDocument, true);
    list.addEventListener("focusout", onFocusOut);
    _open = { button, list, onDocument, onFocusOut };

    _keepInWindow(list);
    _initialFocus(list)?.focus();
}
