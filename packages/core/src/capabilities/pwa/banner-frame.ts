/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The frame the two install banners share — the browser's prompt and the iOS instructions: one
 * look, in the colours of the theme, and one place on the screen.
 *
 * Styles are set one property at a time: the shipped policy refuses a `style` attribute. Each
 * variable has a fallback, since a banner may show before the theme sheet.
 */
import { applyCssText } from "../../utils/general/dom-helpers.js";

/**
 * Builds an empty banner. `complementary`, named — NOT `banner`: that one is the landmark of the
 * PAGE header, unique by contract.
 *
 * @param id - The id of the element.
 * @param label - The name a screen reader says for it.
 * @returns The banner, not in the page yet.
 */
export function createBannerFrame(id: string, label: string): HTMLElement {
    const div = document.createElement("div");
    div.id = id;
    div.setAttribute("role", "complementary");
    div.setAttribute("aria-label", label);
    applyCssText(
        div,
        [
            "background:var(--gl-color-bg-surface,#fff)",
            "color:var(--gl-color-text-main,#1c1c1e)",
            "border:1px solid var(--gl-color-border-soft,#d5d5d8)",
            "border-radius:12px",
            "padding:12px 16px",
            "box-shadow:0 4px 16px rgba(0,0,0,0.25)",
            "font-family:var(--gl-font-family,system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif)",
            "font-size:14px",
            "line-height:1.4",
            // Over the map's controls, UNDER the panels, the sheets and the windows: an invitation
            // does not stand between a reader and the button of the panel they opened.
            "z-index:calc(var(--gl-z-panel,1040) - 1)",
        ].join(";")
    );
    return div;
}

/**
 * Puts a banner at the foot of the map, in the interface's own grid: the tabs, the credits and the
 * zoom buttons stay free at every width. Without an interface, at the foot of the window.
 *
 * @param banner - The banner, from {@link createBannerFrame}.
 */
export function mountBanner(banner: HTMLElement): void {
    const shell = document.querySelector(".gl-shell");
    applyCssText(
        banner,
        shell
            ? "grid-area:var(--gl-shell-map);place-self:end start;max-width:420px;margin:0 68px 44px 8px"
            : "position:fixed;inset:auto 16px 16px;margin:0 auto;max-width:420px"
    );
    (shell ?? document.body).appendChild(banner);
}
