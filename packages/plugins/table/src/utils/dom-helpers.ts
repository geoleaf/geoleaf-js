/*!
 * @geoleaf-plugins/table — DOM creation helper
 * © 2026 Mattieu Pottier — MIT License
 *
 * An element and its own properties, in one call. Attributes and listeners are written at the
 * call site, the listeners through `./events.js`.
 * https://geoleaf.dev
 */

/** Properties of the element itself, by their DOM name. */
interface CreateElementProps {
    className?: string;
    [key: string]: unknown;
}

/**
 * Creates a DOM element and sets properties of the element itself on it (`className`, `type`,
 * `colSpan`…) — not attributes: `role` or `aria-*` go through `setAttribute`.
 *
 * @param tag - The element's tag name.
 * @param props - The element's properties.
 * @returns The element, not mounted.
 */
export function createElement(tag: string, props: CreateElementProps = {}): HTMLElement {
    return Object.assign(document.createElement(tag), props);
}

export { createElement as $create };
