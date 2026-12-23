/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Theme-palette capability — button + swatch popover.
 *
 * Same shape as the language switcher (itself modelled on the share button): a
 * `.gl-rp-tab-btn` in the tab strip, opening a popover, closing on outside click or
 * Escape.
 *
 * ⚠️ Class names are string LITERALS, never composed — purgecss scans statically.
 */

import { domCreate } from "../../utils/general/dom-helpers.js";
import { getLabel } from "../../utils/i18n/i18n.js";
import { getPalettes } from "./config.js";
import { applyPalette, getPalette } from "./palette-engine.js";
import {
    closeChoicePopover,
    initChoiceButton,
    toggleChoicePopover,
} from "../../utils/controls/choice-popover.js";

/** Marker + idempotency class of the button. */
export const PALETTE_BUTTON_CLASS = "gl-rp-palette-btn";
const PALETTE_POPOVER_CLASS = "gl-palette-popover";
const PALETTE_ITEM_CLASS = "gl-palette-popover__item";
const PALETTE_SWATCH_CLASS = "gl-palette-popover__swatch";

/** Marks the active row, so the popover reflects a live switch without a rebuild. */
function _syncActive(popover: HTMLElement): void {
    const active = getPalette();
    popover.querySelectorAll<HTMLElement>(`.${PALETTE_ITEM_CLASS}`).forEach((item) => {
        if (item.dataset.glPalette === active) item.setAttribute("aria-current", "true");
        else item.removeAttribute("aria-current");
    });
}

/**
 * Builds the list of palette swatches — plain buttons, the active one marked `aria-current`.
 * Placed, opened and closed by the shared disclosure (`utils/controls/choice-popover.ts`).
 */
function _buildPopover(): HTMLElement {
    const popover = domCreate("div", PALETTE_POPOVER_CLASS);
    popover.setAttribute("aria-label", getLabel("aria.palette.select"));

    for (const palette of getPalettes()) {
        const item = domCreate("button", PALETTE_ITEM_CLASS, popover);
        item.type = "button";
        item.dataset.glPalette = palette.id;

        const dot = domCreate("span", PALETTE_SWATCH_CLASS, item);
        // The swatch is config data, so it cannot live in the stylesheet — and it is written
        // to ONE property: a colour and nothing else. Joined into a declaration list, a
        // swatch carrying `;` set any property it liked (a full-screen layer, an image
        // fetched from a host of its choice). A value that is not a colour is ignored by the
        // CSSOM. A per-property write is not subject to the CSP `style-src` directive.
        dot.style.backgroundColor = palette.swatch;

        const text = domCreate("span", "", item);
        text.textContent = palette.label; // textContent: the label is data

        item.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            // No reload: swapping a CSS variable repaints on its own.
            applyPalette(palette.id);
            _syncActive(popover);
        });
    }

    _syncActive(popover);
    return popover;
}

/** SVG path — a painter's palette glyph, drawn to match the 18px stroke icons around it. */
const SVG_PALETTE =
    "M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 0-5H13a1.5 1.5 0 0 1 0-3h3.5A4.5 4.5 0 0 0 21 8.5C21 5.46 16.97 3 12 3z";

/** Builds the palette button (desktop tab strip or mobile toolbar variant). */
export function buildPaletteButton(variant: "desktop" | "mobile"): HTMLButtonElement {
    const btn = domCreate("button", `gl-rp-tab-btn ${PALETTE_BUTTON_CLASS}`);
    btn.type = "button";
    btn.dataset.variant = variant;

    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "18");
    svg.setAttribute("height", "18");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    // Decorative: the button carries the name (RGAA 1.2.4).
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", SVG_PALETTE);
    svg.appendChild(path);
    btn.appendChild(svg);

    const label = getLabel("ui.palette.button");
    btn.setAttribute("aria-label", label);
    initChoiceButton(btn);
    btn.title = label;

    btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleChoicePopover(btn, _buildPopover);
    });

    return btn;
}

/**
 * Inserts the palette button into the desktop tab strip, immediately before the theme
 * toggle (so it sits next to the light/dark control, as specified). Idempotent.
 */
export function appendPaletteButtonToTabs(tabs: HTMLElement): void {
    if (tabs.querySelector(`.${PALETTE_BUTTON_CLASS}`)) return;
    const btn = buildPaletteButton("desktop");
    const themeToggle = tabs.querySelector(".gl-rp-theme-toggle");
    if (themeToggle) tabs.insertBefore(btn, themeToggle);
    else tabs.appendChild(btn);
}

/** Removes every palette button this capability injected (teardown counterpart). */
export function removePaletteButtonsFromDocument(): void {
    if (typeof document === "undefined") return;
    closeChoicePopover();
    document.querySelectorAll(`.${PALETTE_BUTTON_CLASS}`).forEach((btn) => btn.remove());
}
