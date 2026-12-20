/*!
 * @geoleaf-plugins/routing — The panel's button
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * One button of the panel.
 *
 * Text and glyphs rather than inline SVG: an arrow or a multiplication sign needs neither a
 * sanitiser nor a sprite.
 *
 * @param className Its class.
 * @param text What it shows.
 * @param onClick What to do; a caller that wires the button itself leaves it out.
 * @returns The button.
 */
export function makeButton(
    className: string,
    text: string,
    onClick?: () => void
): HTMLButtonElement {
    const b = document.createElement("button");
    b.type = "button";
    b.className = className;
    b.textContent = text;
    if (onClick) b.addEventListener("click", onClick);
    return b;
}
