/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf UI – Mobile toolbar: the floating tooltip of the pill's buttons.
 *
 * Positioned against the map container rather than the button, so it stays inside the map on
 * the edges of the screen — the case a pure CSS tooltip gets wrong.
 *
 * WCAG 1.4.13: Escape dismisses it without moving the pointer or the focus; the pointer can
 * move onto it (it hides a short delay after the pointer leaves the button, not while the
 * pointer is on it); leaving by the keyboard hides it at once.
 *
 * A finger gets none. A tap leaves no hover behind it, and a focus handed back to a button — by the
 * panel it opened, on closing — is nobody asking what the button is: the tooltip then stayed over
 * the map until the next tap. `:focus-visible` is the browser's answer to "is this the keyboard?".
 */

import { domState } from "./mobile-toolbar-state.js";

/** How long the tooltip outlives the pointer leaving its button: time to reach it. */
const HIDE_DELAY_MS = 300;

let _hideTimer: ReturnType<typeof setTimeout> | null = null;
/**
 * The button the tooltip is shown for, `null` once hidden. The tooltip is lit one animation
 * frame after the show: a button left before that frame must not get it back.
 */
let _owner: HTMLElement | null = null;

function _clearHideTimer(): void {
    if (_hideTimer !== null) clearTimeout(_hideTimer);
    _hideTimer = null;
}

/** Creates the floating tooltip div (outside the pill, inside glMain). */
export function createTooltipDom(): HTMLElement {
    const tip = document.createElement("div");
    tip.className = "gl-toolbar-tooltip";
    tip.setAttribute("aria-hidden", "true");
    tip.addEventListener("mouseenter", _clearHideTimer);
    tip.addEventListener("mouseleave", _hideTooltip);
    domState.tooltipEl = tip;
    return tip;
}

function _showTooltip(btn: HTMLElement, glMain: HTMLElement): void {
    if (!domState.tooltipEl) return;
    const label = btn.getAttribute("data-tooltip");
    if (!label) return;
    _clearHideTimer();
    _owner = btn;
    domState.tooltipEl.textContent = label;
    domState.tooltipEl.style.display = "block";
    const btnRect = btn.getBoundingClientRect();
    const mainRect = glMain.getBoundingClientRect();
    const top = btnRect.top - mainRect.top + btnRect.height / 2;
    const left = btnRect.right - mainRect.left + 10;
    domState.tooltipEl.style.top = `${top}px`;
    domState.tooltipEl.style.left = `${left}px`;
    requestAnimationFrame(() => {
        if (domState.tooltipEl && _owner === btn) domState.tooltipEl.classList.add("gl-is-visible");
    });
}

function _hideTooltip(): void {
    _clearHideTimer();
    _owner = null;
    if (!domState.tooltipEl) return;
    if (!domState.tooltipEl.classList.contains("gl-is-visible")) {
        // Never lit: no transition will run, so nothing would hide it.
        domState.tooltipEl.style.display = "none";
        return;
    }
    domState.tooltipEl.classList.remove("gl-is-visible");
    domState.tooltipEl.addEventListener(
        "transitionend",
        () => {
            if (domState.tooltipEl && !domState.tooltipEl.classList.contains("gl-is-visible")) {
                domState.tooltipEl.style.display = "none";
            }
        },
        { once: true }
    );
}

function _hideSoon(): void {
    _clearHideTimer();
    _hideTimer = setTimeout(_hideTooltip, HIDE_DELAY_MS);
}

/** Escape hides a visible tooltip. Captured: a surface that stops the key keeps no tooltip. */
function _onEscape(e: KeyboardEvent): void {
    if (e.key === "Escape" && domState.tooltipEl?.classList.contains("gl-is-visible")) {
        _hideTooltip();
    }
}

let _escapeWired = false;

/**
 * Wires the toolbar's tooltips, positioned against the map container.
 *
 * @param wrapper - The toolbar element carrying the buttons.
 * @param glMain - The map container, used as the positioning frame.
 */
export function attachTooltipHandlers(wrapper: HTMLElement, glMain: HTMLElement): void {
    if (!_escapeWired) {
        _escapeWired = true;
        document.addEventListener("keydown", _onEscape, true);
    }
    const btns = wrapper.querySelectorAll<HTMLElement>("[data-tooltip]");
    btns.forEach((btn) => {
        btn.addEventListener("pointerenter", (e) => {
            if (e.pointerType !== "touch") _showTooltip(btn, glMain);
        });
        btn.addEventListener("focusin", () => {
            if (btn.matches(":focus-visible")) _showTooltip(btn, glMain);
        });
        btn.addEventListener("pointerleave", _hideSoon);
        btn.addEventListener("focusout", _hideTooltip);
    });
}
