/*!
 * @geoleaf/host-runtime — floating-menu tooltips
 * © 2026 Mattieu Pottier — MIT License
 *
 * Consolidated at PLUGINS S1 from `plugin-editor` and `plugin-measure`, which carried
 * byte-identical implementations.
 *
 * JS-positioned tooltip rather than a CSS one: the floating menus clip their overflow,
 * so a purely CSS tooltip would be cut off at the menu edge.
 * https://geoleaf.dev
 */

/**
 * JS-positioned tooltip for the floating menus, plus the stylesheet that presents it.
 *
 * The presentation lives beside the behaviour since STRUCT S2 (F8): this module writes
 * `gl-is-visible`, so the sheet that styles it belongs in the same package. It is adopted
 * as a side effect of importing this module — the same doctrine as
 * `@geoleaf/field-renderer`'s `ui/responsive-modal.ts`, and the reason the import sits
 * HERE rather than in `index.ts`. Measured at F8: the five plugins that never call
 * `wireTooltips` (cog, flatgeobuf, websocket, realtime-layer, file-import) are
 * byte-for-byte unchanged, so the side effect does not leak through the barrel.
 *
 * ⚠️ **That measurement was true and NARROWER than it reads**, which is why it held while the
 * defect grew behind it. It proved the sheet does not reach the five bundles that touch nothing
 * in this file — it never asked what happens to a bundle that pulls this module for ANOTHER
 * reason and still never calls a tooltip. Measured on 2026-08-27: nine plugins carried the
 * stylesheet with none of its JS. A side effect that "does not leak" to the packages you looked
 * at is not a side effect that does not leak.
 *
 * 🛑 The sheet is therefore `.lazy.css` — no module-scope injection at all — and adopted at
 * CALL time below. See `csp-style-inject.mjs` for why the import form alone would have changed
 * nothing.
 */

import { adoptStylesheet } from "./css-adopt.js";
import css from "../css/tooltip.lazy.css";

/**
 * How long a tooltip outlives the pointer leaving its button: long enough to cross the gap to
 * the tooltip, which WCAG 1.4.13 requires to be hoverable.
 */
const HIDE_DELAY_MS = 300;

/** The tooltip shown now, which Escape dismisses. */
let _shown: HTMLElement | null = null;
/** The button whose label the shown tooltip carries. */
let _shownFor: HTMLElement | null = null;
let _hideTimer: ReturnType<typeof setTimeout> | null = null;
let _escapeWired = false;
/** Tooltip elements whose own hover is wired (they are resolved late, so wired late). */
const _hoverWired = new WeakSet<HTMLElement>();

function _clearHideTimer(): void {
    if (_hideTimer !== null) clearTimeout(_hideTimer);
    _hideTimer = null;
}

/**
 * Escape dismisses the shown tooltip without moving the pointer or the focus (1.4.13).
 * Listened in the CAPTURE phase on the document: a menu that stops the key on its root must
 * not keep the tooltip up.
 */
function _wireEscape(): void {
    if (_escapeWired || typeof document === "undefined") return;
    _escapeWired = true;
    document.addEventListener(
        "keydown",
        (e) => {
            if (e.key === "Escape" && _shown) hideTooltip(_shown);
        },
        true
    );
}

/** The pointer on the tooltip keeps it; leaving the tooltip hides it. */
function _wireHover(tooltipEl: HTMLElement): void {
    if (_hoverWired.has(tooltipEl)) return;
    _hoverWired.add(tooltipEl);
    tooltipEl.addEventListener("mouseenter", _clearHideTimer);
    tooltipEl.addEventListener("mouseleave", () => hideTooltip(tooltipEl));
}

/** Hides after {@link HIDE_DELAY_MS}, unless the pointer reaches the tooltip meanwhile. */
function _hideSoon(tooltipEl: HTMLElement | null): void {
    if (!tooltipEl) return;
    _clearHideTimer();
    _hideTimer = setTimeout(() => hideTooltip(tooltipEl), HIDE_DELAY_MS);
}

/** Adopts the sheet on first use. Idempotent per key, so every entry point may call it. */
function ensureStyles(): void {
    adoptStylesheet(css, "gl-host-tooltip");
}

/**
 * Positions and reveals the tooltip to the right of `btn`, vertically centred.
 * No-op when the tooltip element is absent or the button carries no `data-tooltip`.
 *
 * @param tooltipEl - The shared tooltip element, or `null` before the menu is built.
 * @param btn - The hovered/focused button; its `data-tooltip` supplies the label.
 */
export function showTooltip(tooltipEl: HTMLElement | null, btn: HTMLElement): void {
    if (!tooltipEl) return;
    // Adopted here as well as in `wireTooltips`: a host may position the tooltip itself without
    // ever wiring the handlers, and an unstyled tooltip is worse than none.
    ensureStyles();
    const label = btn.dataset.tooltip;
    if (!label) return;
    _clearHideTimer();
    _wireEscape();
    _wireHover(tooltipEl);
    tooltipEl.textContent = label;
    const r = btn.getBoundingClientRect();
    tooltipEl.style.left = `${r.right + 10}px`;
    tooltipEl.style.top = `${r.top + r.height / 2}px`;
    tooltipEl.classList.add("gl-is-visible");
    _shown = tooltipEl;
    _shownFor = btn;
}

/** Hides the tooltip at once. No-op when it is absent. */
export function hideTooltip(tooltipEl: HTMLElement | null): void {
    _clearHideTimer();
    tooltipEl?.classList.remove("gl-is-visible");
    if (_shown === tooltipEl) {
        _shown = null;
        _shownFor = null;
    }
}

/**
 * Rewrites the shown tooltip when it belongs to `btn`, after `btn`'s `data-tooltip` changed. A
 * button that changes while focused (a unit that cycles, an undo that names its operation)
 * otherwise kept showing the label it had on the way in, beside a name that had already changed.
 * Called by the code that changes the label — no observer is left behind when the menu goes.
 *
 * @param btn - The button whose `data-tooltip` was just changed.
 */
export function refreshTooltip(btn: HTMLElement): void {
    const label = btn.dataset.tooltip;
    if (_shown && _shownFor === btn && label) _shown.textContent = label;
}

/**
 * Places the shown tooltip beside its button again, after its menu moved. The tooltip is laid out
 * in the viewport where the button stood when it was shown: opening a menu focuses a tool, then
 * the menu is placed, and the tooltip left behind covered the buttons the menu slid under. No-op
 * when no tooltip is shown.
 *
 * @example
 * menuRoot.style.left = "70px";
 * followTooltip();
 */
export function followTooltip(): void {
    if (_shown && _shownFor) showTooltip(_shown, _shownFor);
}

/**
 * Wires mouse and keyboard tooltip triggers on every `[data-tooltip]` descendant of
 * `root`.
 *
 * The tooltip meets WCAG 1.4.13: Escape dismisses it, the pointer can move onto it (it hides a
 * short delay after the pointer leaves the button, and not while the pointer is on it), and it
 * stays until then. Leaving by the keyboard (`focusout`) hides it at once. A `data-tooltip`
 * changed while its tooltip is shown is followed through {@link refreshTooltip}.
 *
 * Both element lookups are getters resolved at event time, not at wiring time: the
 * menus rebuild their DOM on `destroy()` + `init()`, and capturing by value would
 * leave the handlers pointing at a detached tooltip.
 *
 * @param getRoot - Resolves the menu root to scan for `[data-tooltip]`.
 * @param getTooltipEl - Resolves the shared tooltip element.
 */
export function wireTooltips(
    getRoot: () => HTMLElement | null,
    getTooltipEl: () => HTMLElement | null
): void {
    const root = getRoot();
    if (!root) return;
    // Before the handlers, not inside them: the sheet is then in place well ahead of the first
    // hover, so nothing flashes unstyled on the way in.
    ensureStyles();
    for (const btn of root.querySelectorAll<HTMLElement>("[data-tooltip]")) {
        btn.addEventListener("mouseenter", () => showTooltip(getTooltipEl(), btn));
        btn.addEventListener("focusin", () => showTooltip(getTooltipEl(), btn));
        btn.addEventListener("mouseleave", () => _hideSoon(getTooltipEl()));
        btn.addEventListener("focusout", () => hideTooltip(getTooltipEl()));
    }
}
