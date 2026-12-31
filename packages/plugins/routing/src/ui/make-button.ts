/*!
 * @geoleaf-plugins/routing — The panel's elements
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** Builds the elements and the buttons of the itinerary panel, in one call each. */

/**
 * One element of the panel.
 *
 * @param tag Its tag.
 * @param className Its class.
 * @returns The element.
 */
export function makeElement<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className: string
): HTMLElementTagNameMap[K] {
    const element = document.createElement(tag);
    element.className = className;
    return element;
}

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
    const b = makeElement("button", className);
    b.type = "button";
    b.textContent = text;
    if (onClick) b.addEventListener("click", onClick);
    return b;
}
