/*!
 * @geoleaf-plugins/offline-ui
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * A pictogram before a text, drawn and not read.
 *
 * The window put its emojis straight into its texts: a screen reader said « floppy disk »,
 * « inbox tray », « cross mark » before every title, button and message, and the words they
 * stood for were already there (RGAA 13.5). The glyph goes into its own span, hidden from
 * assistive technologies; the text stays the element's only spoken content.
 *
 * @param el The element whose content is replaced.
 * @param glyph The pictogram, shown only.
 * @param text The text, shown and read.
 */
export function setGlyphText(el: HTMLElement, glyph: string, text: string): void {
    const icon = document.createElement("span");
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = `${glyph} `;
    el.replaceChildren(icon, text);
}
