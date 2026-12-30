/*!
 * GeoLeaf Connector — Login UI
 * The login window's two presentations: an accessible modal (the default), or the same form
 * mounted in an element of the host. Optional signup / forgot-password links.
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

import { createFocusTrap, langReady } from "@geoleaf/host-runtime";

import type { ConnectorConfig, LoginUiOptions } from "./config.js";
import { loginUiOf } from "./config.js";
import { buildLoginForm, configureLinks, wireSubmit } from "./login-form.js";
import type { FormElements } from "./login-form.js";
import { concernsSession } from "./session-resume.js";

// ─── Presentations ────────────────────────────────────────────────────────────

/**
 * A presentation of the form: where it is put, and what listens while it is open.
 *
 * `root` is what leaves the page when the window closes. `detach` releases what `attach` took.
 */
interface Presentation {
    readonly root: HTMLElement;
    attach(dismiss: () => void): void;
    detach(): void;
}

/**
 * The modal: a backdrop over the page, a card carrying `role="dialog"` + `aria-modal` and named
 * by its title, the shared focus trap, and three ways out — `Escape` anywhere, the close button,
 * a click on the backdrop.
 *
 * 🛑 **The role is on the CARD, not on the backdrop.** It was on the backdrop, which made the
 * dimmed page the dialog. And the trap is the shared one: the connector's own copy let Tab walk
 * out of the window once the submit button was disabled under the focus during a sign-in, and
 * gave the focus back to nothing when the window closed.
 */
function _modal(els: FormElements): Presentation {
    const overlay = document.createElement("div");
    overlay.className = "gc-overlay";
    els.card.setAttribute("role", "dialog");
    els.card.setAttribute("aria-modal", "true");
    els.card.setAttribute("aria-labelledby", "gc-modal-title");
    overlay.appendChild(els.card);

    let trap: ReturnType<typeof createFocusTrap> | null = null;
    return {
        root: overlay,
        attach(dismiss) {
            els.closeBtn.addEventListener("click", dismiss);
            overlay.addEventListener("click", (e) => {
                if (e.target === overlay) dismiss();
            });
            document.body.appendChild(overlay);
            trap = createFocusTrap(els.card, dismiss);
            trap.activate();
        },
        detach() {
            // ⚠️ The trap goes BEFORE the node: released after it, it would give the focus back
            // while the window is still in the page — or to an element already detached.
            trap?.deactivate();
            trap = null;
            overlay.remove();
        },
    };
}

/**
 * The form mounted in an element of the host — a side panel, a drawer.
 *
 * ⚠️ **No backdrop, no `aria-modal`, no page-wide listener.** The page around it stays usable,
 * and trapping the focus or listening to every key would take it from the host. `Escape` is
 * heard on the form only, and with the close button it hands the window back to the host
 * (`onDismiss`).
 *
 * 🛑 **The focus goes back where it was when the form leaves the page with it.** Removed while
 * focused, the form dropped the focus to `<body>`: a keyboard user who signed in, or pressed
 * Escape, started again from the top of the page.
 */
function _mounted(els: FormElements, host: HTMLElement): Presentation {
    const section = document.createElement("section");
    section.className = "gc-mount";
    section.setAttribute("aria-labelledby", "gc-modal-title");
    els.card.classList.add("gc-mounted");
    section.appendChild(els.card);
    let previous: Element | null = null;
    return {
        root: section,
        attach(dismiss) {
            previous = document.activeElement;
            section.addEventListener("keydown", (e) => {
                if (e.key === "Escape") dismiss();
            });
            els.closeBtn.addEventListener("click", dismiss);
            host.appendChild(section);
        },
        detach() {
            const hadFocus = section.contains(document.activeElement);
            section.remove();
            if (hadFocus && previous instanceof HTMLElement && previous.isConnected) {
                previous.focus();
            }
        },
    };
}

/** The element the host asked the form to be mounted in, or `null` for a modal. */
function _mountOf(options: LoginUiOptions): HTMLElement | null {
    const mount = options.mount;
    if (!mount) return null;
    return typeof mount === "function" ? mount() : mount;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/** The message a dismissed window rejects with — an answer of the user, not a fault. */
export const MODAL_CLOSED = "Modal closed by user";

/**
 * The window on screen, with the promise its callers share — `null` when none is open.
 *
 * The root element is kept beside the promise because a host can take the window out of the
 * page without settling it: a promise alone would then be joined for ever, by callers handed a
 * window nobody can see.
 */
let _open: { promise: Promise<void>; root: HTMLElement; takeDown: () => void } | null = null;

/**
 * Takes down the window on screen, if any — its caller is rejected with {@link MODAL_CLOSED}, and
 * `auth.ui.onDismiss` is NOT called: the user dismissed nothing.
 *
 * 🛑 For `configure()`'s teardown: a second call JOINED the first one's window, and the sign-in
 * typed there went to the first configuration's endpoint.
 */
export function closeLoginModal(): void {
    _open?.takeDown();
}

/**
 * Displays the login window and resolves when the user authenticates successfully.
 * Rejects with `Error("Modal closed by user")` if the user dismisses it — close button,
 * `Escape`, or a click on the modal's backdrop — after calling `auth.ui.onDismiss`. Resolves too
 * when the session comes back without it, from another tab or from a renewal that concluded.
 *
 * The presentation follows `auth.ui`: a modal by default, or the same form mounted in
 * `auth.ui.mount` (see `LoginUiOptions`).
 *
 * There is one window at a time: a call made while it is on screen JOINS it and receives the
 * same promise, so one sign-in — or one dismissal — settles every caller. Several paths open
 * it (a `configure()` on an absent session, `openLoginModal()`, the account panel, the
 * guided reconnection), and two stacked windows carried the same element ids, each with its
 * own promise.
 */
export function showLoginModal(config: ConnectorConfig): Promise<void> {
    if (_open?.root.isConnected) return _open.promise;

    const options = loginUiOf(config) ?? {};
    const els = buildLoginForm(options);
    const host = _mountOf(options);
    const view = host ? _mounted(els, host) : _modal(els);

    let takeDown: () => void = () => undefined;
    const promise = new Promise<void>((resolve, reject) => {
        configureLinks(els, config);
        // The session came back by another way — a sign-in in another tab, a renewal that
        // concluded: there is nothing left to ask for, and a second sign-in would leave the
        // first one's session alive on the server with nobody to use it.
        const returned = (event: Event): void => {
            if (!concernsSession(event, config.baseUrl)) return;
            close();
            resolve();
        };
        const close = (): void => {
            document.removeEventListener("geoleaf:connector:token-refreshed", returned);
            view.detach();
        };
        document.addEventListener("geoleaf:connector:token-refreshed", returned);
        const dismiss = (): void => {
            close();
            reject(new Error(MODAL_CLOSED));
            try {
                options.onDismiss?.();
            } catch (error) {
                // The host's callback: its failure must not keep the window's promise pending.
                console.warn("[GeoLeaf Connector] auth.ui.onDismiss threw:", error);
            }
        };
        takeDown = (): void => {
            close();
            reject(new Error(MODAL_CLOSED));
        };
        wireSubmit(els, config, options, { cleanup: close, resolve });
        view.attach(dismiss);
        requestAnimationFrame(() => els.loginInput.focus());
    });

    const entry = { promise, root: view.root, takeDown };
    _open = entry;
    // Both branches are handled here, so this bookkeeping never surfaces a rejection of its
    // own; the caller still receives `promise` and its outcome.
    const release = (): void => {
        if (_open === entry) _open = null;
    };
    promise.then(release, release);
    return promise;
}

/**
 * Opens the login window once its words are there: a session can be missing before the boot has
 * downloaded the language displayed, and the window would show its French fallbacks.
 *
 * @param config - The configuration that asks for the window.
 * @param isCurrent - Whether that configuration is still in force. Replaced while the words were
 *   on their way, its window must not open, and the caller gets the answer of a window taken down.
 */
export async function openLogin(config: ConnectorConfig, isCurrent: () => boolean): Promise<void> {
    await langReady();
    if (!isCurrent()) throw new Error(MODAL_CLOSED);
    await showLoginModal(config);
}
