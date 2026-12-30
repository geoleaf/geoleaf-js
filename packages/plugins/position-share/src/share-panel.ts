/*!
 * @geoleaf-plugins/position-share — Panel
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The panel of the menu function: one switch, on while the position leaves this device, and the
 * sentence that says how to know it. The badge on the map stays the sign of a running emission,
 * whether the panel is open or not.
 */
import { createEl, hidePane, parkElements, registerPane, tLabel } from "@geoleaf/host-runtime";

import { isEmitting, toggleEmission } from "./emitter.js";

/** The panel, by the id of the menu function that opens it. */
export const SHARE_PANEL = "position-share.panel";

let _root: HTMLElement | null = null;
let _switch: HTMLButtonElement | null = null;

/** Puts the switch where the emission is: it can also start or stop without the panel. */
function _sync(): void {
    _switch?.setAttribute("aria-checked", String(isEmitting()));
}

function _build(): HTMLElement {
    const root = createEl("div", "gl-position-share-panel");
    const label = tLabel("position-share.menu.panel", "Share my position");
    const row = createEl("div", "gl-shell__setting");
    const text = createEl("span", "gl-position-share-panel__label");
    text.textContent = label;
    // The switch of the interface, as in its settings.
    const button = createEl("button", "gl-shell__switch");
    button.type = "button";
    button.setAttribute("role", "switch");
    button.setAttribute("aria-label", label);
    button.addEventListener("click", () => {
        // A start can be refused — no geolocation, no channel: the emitter says why.
        toggleEmission();
        _sync();
    });
    const note = createEl("p", "gl-position-share-panel__note");
    note.textContent = tLabel(
        "position-share.panel.note",
        "A banner stays on screen while sharing is on."
    );
    row.append(text, button);
    root.append(row, note);
    _switch = button;
    return root;
}

/** Declares the panel to the interface. */
export function registerSharePanel(): void {
    registerPane({
        id: SHARE_PANEL,
        labelKey: "position-share.menu.panel",
        selector: ".gl-position-share-panel",
        onOpen: () => {
            if (!_root) {
                _root = _build();
                parkElements(_root);
                document.addEventListener("geoleaf:position-share:status", _sync);
            }
            _sync();
        },
    });
}

/** Takes the panel down with the application it belonged to. The next opening builds it. */
export function destroySharePanel(): void {
    hidePane(SHARE_PANEL);
    document.removeEventListener("geoleaf:position-share:status", _sync);
    _root?.remove();
    _root = null;
    _switch = null;
}
