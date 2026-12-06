/*!
 * @geoleaf/host-runtime — Modal shell (overlay + panel + focus trap + teardown)
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The scaffolding every modal surface of this library shares: an overlay, a panel carrying its
 * ARIA role, a focus trap wired to dismissal, and a teardown that undoes them in the right
 * order.
 *
 * It exists because those eleven lines were written three times — twice inside one editor
 * module, once in the confirm dialog next door — and what repeated was not markup but an
 * accessibility contract. A fourth modal written by hand would get the markup right and drop
 * one of its five clauses, silently, because nothing compares modals with each other.
 *
 * Deliberately NOT a modal component: it neither lays out content nor owns buttons. Its callers
 * differ too much for that, and widening it would restart the divergence from the other end.
 */

// 🛑 The shell now SHIPS the rules for the classes it writes. It did not, and the two halves
// travelled separately: `.gl-form-modal-overlay` was emitted here while its CSS lived only in
// `@geoleaf/field-renderer`, so whether a modal was laid out depended on which OTHER bundle the
// page happened to load. Measured on a fresh deployed page: `position: static`, off screen.
import { adoptStylesheet } from "./css-adopt.js";
import css from "../css/modal-shell.lazy.css";

import { createEl } from "../dom-seam.js";

import { createFocusTrap } from "./focus-trap.js";

/** What a caller gets back: the panel to fill, and the one way to take it down. */
export interface ModalShell {
    /** The overlay, already attached to `document.body`. */
    readonly overlay: HTMLElement;
    /** The panel inside it — the element to fill, and the one the focus trap holds. */
    readonly panel: HTMLElement;
    /** Deactivates the trap and removes the overlay. Idempotent. */
    close(): void;
}

/**
 * The parts of the content a modal is named after, returned by its filler.
 *
 * The shell gives each part an id when it has none and points the panel at it — the caller only
 * says WHICH element is the title, never spells an id: two plugins each inline their own copy of
 * this library, so an id counter of one bundle would collide with the other's.
 */
export interface ModalParts {
    /** The visible heading: the dialog's name (`aria-labelledby`). */
    title?: HTMLElement;
    /** The text that says what the dialog is about (`aria-describedby`). */
    description?: HTMLElement;
    /**
     * The control to focus once the trap is armed. Omitted → the first focusable element, which
     * callers must keep safe (a cancel, not a delete).
     */
    initialFocus?: HTMLElement;
}

/** What every modal declares, named or not. */
interface ModalShellBase {
    /**
     * Extra classes on the panel, beyond `gl-form-modal-panel`.
     * Space-separated, as the DOM helper expects.
     */
    panelClass?: string;
    /**
     * `"dialog"` by default. Use `"alertdialog"` when the modal interrupts to demand a
     * decision rather than to present one — the distinction is read aloud by screen readers.
     */
    role?: "dialog" | "alertdialog";
    /**
     * Called when the focus trap requests dismissal (Escape), BEFORE the shell closes.
     *
     * ⚠️ A caller that waits on an answer must settle it here: the shell closes itself on
     * Escape either way, and a promise nobody settles leaves its caller waiting for ever.
     */
    onDismiss?: () => void;
    /**
     * Where the focus goes when the modal closes. Omitted → the element that had it when the
     * modal opened, which is right unless that element is gone or was itself inside a closing
     * surface.
     */
    returnFocusTo?: HTMLElement;
}

/**
 * Shape of a modal: its role, its classes, its content, and its NAME.
 *
 * 🛑 **A modal without a name does not compile.** Either the filler returns the `title` it
 * created, or the caller gives a `label` for a modal that shows no heading. Every modal of the
 * shell was anonymous — the screen reader said "dialog", and nothing else — because naming was
 * left to each caller and none of them did it.
 */
export type ModalShellOptions = ModalShellBase &
    (
        | {
              /** Accessible name of a modal with no visible heading (`aria-label`). */
              label: string;
              /**
               * Fills the panel — see the unlabelled branch for the call order.
               * @returns The parts to name and focus, if any.
               */
              fill(panel: HTMLElement): ModalParts | void;
          }
        | {
              label?: undefined;
              /**
               * Fills the panel. Called with the panel already attached, and BEFORE the focus
               * trap is activated.
               *
               * 🛑 **This is a callback and not a step the caller performs afterwards, and the
               * reason is an ordering bug this refactor nearly introduced.** Activating a trap on
               * an empty panel focuses nothing: the trap picks the first focusable element at
               * activation time, and the buttons do not exist yet. Taking the content as a
               * callback makes that mistake unrepresentable.
               *
               * @returns The parts to name and focus — `title` required, since there is no label.
               */
              fill(panel: HTMLElement): ModalParts & { title: HTMLElement };
          }
    );

/**
 * Suffix shared by the ids of one bundle; random so that two bundles never collide.
 *
 * 🛑 Drawn on first use, never at module scope: a `Math.random()` call there is a side effect
 * rollup cannot remove, and it reached the bundle of every plugin that imports this library —
 * a modal-less one included, whose published tarball it no longer matched.
 */
let _idSeed = "";
let _idCount = 0;

/** The element's id, given one first if it had none. */
function _idOf(el: HTMLElement, part: string): string {
    if (!_idSeed) _idSeed = Math.random().toString(36).slice(2, 8);
    if (!el.id) el.id = `gl-modal-${_idSeed}-${++_idCount}-${part}`;
    return el.id;
}

/** Points the panel at its name and description. */
function _name(panel: HTMLElement, opts: ModalShellOptions, parts: ModalParts): void {
    if (parts.title) panel.setAttribute("aria-labelledby", _idOf(parts.title, "title"));
    else if (opts.label) panel.setAttribute("aria-label", opts.label);
    if (parts.description) {
        panel.setAttribute("aria-describedby", _idOf(parts.description, "desc"));
    }
}

/**
 * Adopts the rules of the two classes a modal shell is made of — the overlay and the panel.
 *
 * {@link createModalShell} calls it; it is exported for the one caller that writes those
 * classes WITHOUT going through the shell — the form's responsive modal, which builds its
 * own overlay and panel. The rules live here and nowhere else: a second copy in the form's
 * sheet had to be kept equal by hand, and it was the copy adopted last that won.
 *
 * Idempotent per bundle — see `adoptStylesheet`.
 *
 * @example
 * adoptModalShellSheet();
 */
export function adoptModalShellSheet(): void {
    adoptStylesheet(css, "gl-host-modal-shell");
}

/**
 * Builds an accessible modal shell: overlay, panel, ARIA attributes, focus trap, teardown.
 *
 * ## Why this exists
 *
 * The same eleven lines were written **three times** — twice inside one editor module, once in
 * the confirmation dialog beside this file. They agreed, which is what made them invisible:
 * the duplicate-code gate passes on them because the clone is under its threshold, and each
 * copy reads as ordinary DOM assembly rather than as a repeated decision.
 *
 * 🛑 **What is repeated is not the markup, it is the ACCESSIBILITY CONTRACT.** Role, a name,
 * `aria-modal`, a focus trap that dismisses, and a teardown that deactivates the trap *before*
 * removing the node and gives the focus back. A fourth modal written by hand will get the markup
 * right and drop one of those clauses — and nothing would say so, because nothing compares
 * modals with each other. The name is the clause all three copies had dropped: it is now
 * required by the type (see {@link ModalShellOptions}).
 *
 * ⚠️ **The order in `close()` is load-bearing.** Deactivating the trap after removing the
 * overlay leaves it restoring focus to a detached element; the copies all had it right, and a
 * fourth had every chance of not.
 *
 * 📌 **This is not a general modal component**, and it deliberately stops short of one: it
 * neither lays out content nor owns buttons. Callers differ too much for that — one resolves a
 * boolean, one dispatches three branches, one builds a per-field merge list. What they share is
 * exactly what is here, and widening it would start the divergence again from the other end.
 *
 * @param opts - Panel classes, ARIA role, the content filler, the name, and the dismissal callback.
 * @returns The attached shell. The overlay is in the document when this returns.
 * @example
 * const shell = createModalShell({
 *     role: "alertdialog",
 *     onDismiss: () => console.info("dismissed"),
 *     fill(panel) {
 *         const title = document.createElement("h2");
 *         title.textContent = "Supprimer la couche ?";
 *         const keep = document.createElement("button");
 *         keep.textContent = "Garder";
 *         panel.append(title, keep);
 *         return { title, initialFocus: keep };
 *     },
 * });
 * shell.close();
 */
export function createModalShell(opts: ModalShellOptions): ModalShell {
    // 🛑 Adopted at CALL time, not at module scope. A module-scope injection is a side effect
    // rollup cannot remove, so the sheet reached nine bundles whose JS had been shaken away —
    // a dialog that was not there, styled on every page load.
    adoptModalShellSheet();
    const overlay = createEl("div", "gl-form-modal-overlay");
    const panel = createEl(
        "div",
        opts.panelClass ? `gl-form-modal-panel ${opts.panelClass}` : "gl-form-modal-panel"
    );
    panel.setAttribute("role", opts.role ?? "dialog");
    panel.setAttribute("aria-modal", "true");

    overlay.appendChild(panel);
    document.body.appendChild(overlay);

    const parts: ModalParts = opts.fill(panel) ?? {};
    _name(panel, opts, parts);

    let closed = false;
    const close = (): void => {
        if (closed) return;
        closed = true;
        // ⚠️ THE ORDER CARRIES THE BEHAVIOUR: deactivating the trap AFTER
        // removing the overlay lets it return focus to a detached node. The
        // three copies had it right; a fourth written by hand had every
        // chance of not.
        trap.deactivate();
        if (opts.returnFocusTo?.isConnected) opts.returnFocusTo.focus();
        overlay.remove();
    };

    const trap = createFocusTrap(panel, () => {
        opts.onDismiss?.();
        close();
    });
    trap.activate();
    parts.initialFocus?.focus();

    return { overlay, panel, close };
}
