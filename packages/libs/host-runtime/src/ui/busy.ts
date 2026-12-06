/*!
 * @geoleaf/host-runtime — Busy and held buttons that keep the focus
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A button that must not be activated for a while, without taking the focus from the user.
 *
 * ## Why not `disabled`
 *
 * 🛑 **A focused control that becomes `disabled` drops the focus to `<body>`.** The user who has
 * just pressed "Sign in" or "Save" finds the keyboard nowhere: the next Tab starts from the top
 * of the page — or, inside a modal, walks out of it into the page behind. A screen reader says
 * nothing at all. `aria-disabled` keeps the button focusable and announced as unavailable; a
 * click guard does what `disabled` did for activation — including the implicit submission of a
 * form, which the browser performs as a click on its submit button.
 *
 * ⚠️ **This file has a twin in the core** (`packages/core/src/kernel/ui/button-hold.ts`): the
 * core does not import this library, and its layer manager has the same need. The two are held
 * equal by `button-hold.parity.test.ts` here — the first difference reddens.
 */

/** Buttons this bundle already guards — the guard is attached once per button. */
const _guarded = new WeakSet<HTMLButtonElement>();

/** Swallows an activation of a held button, before any handler of the page sees it. */
function _guard(e: Event): void {
    const button = e.currentTarget as HTMLButtonElement;
    if (button.getAttribute("aria-disabled") !== "true") return;
    e.preventDefault();
    e.stopImmediatePropagation();
}

/**
 * Holds a button inactive — or releases it — without ever taking its focus.
 *
 * While held, the button carries `aria-disabled="true"` and its activations (click, Enter,
 * Space, a form's implicit submission) are swallowed. It stays in the tab order, keeps the focus
 * if it had it, and a screen reader reads it as unavailable.
 *
 * Use it for a wait the user should see as a refusal (a `429` countdown, a tool with no target);
 * use {@link setBusy} while work is in progress.
 *
 * @param button - The button to hold or release.
 * @param held - `true` to hold, `false` to release.
 * @example
 * holdButton(submit, true);
 * setTimeout(() => holdButton(submit, false), 30_000);
 */
export function holdButton(button: HTMLButtonElement, held: boolean): void {
    if (!_guarded.has(button)) {
        // Capture, so that at the target it runs before the page's own click listeners.
        button.addEventListener("click", _guard, true);
        _guarded.add(button);
    }
    if (held) button.setAttribute("aria-disabled", "true");
    else button.removeAttribute("aria-disabled");
}

/**
 * Marks a button busy — work started by it is in progress — or no longer busy.
 *
 * {@link holdButton} plus `aria-busy`: the button stays focused and announced, and cannot be
 * activated a second time until the work ends.
 *
 * @param button - The button whose work is in progress.
 * @param busy - `true` while the work runs, `false` once it has settled.
 * @example
 * setBusy(saveButton, true);
 * try {
 *     await save();
 * } finally {
 *     setBusy(saveButton, false);
 * }
 */
export function setBusy(button: HTMLButtonElement, busy: boolean): void {
    holdButton(button, busy);
    if (busy) button.setAttribute("aria-busy", "true");
    else button.removeAttribute("aria-busy");
}
