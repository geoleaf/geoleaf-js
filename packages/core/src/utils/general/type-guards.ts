/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Runtime type guards for narrowing untyped feature / properties data.
 *
 * GeoJSON `properties` arrive as an opaque `Record<string, unknown>`; these guards
 * turn `unknown` into a concrete value (or `null`) at the call site, replacing the
 * `as any` casts spread across loaders, popups and renderers
 * (adopted progressively).
 */

/** Narrows `unknown` to a plain object (non-null, non-array), else `null`. */
export function asObject(value: unknown): Record<string, unknown> | null {
    return typeof value === "object" && value !== null && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

/** Narrows `unknown` to an array, else `null`. */
export function asArray(value: unknown): unknown[] | null {
    return Array.isArray(value) ? value : null;
}

/**
 * Tells whether `value` is a DOM element, whichever window created it.
 *
 * `instanceof HTMLElement` compares against the constructor of the window this code runs in:
 * an element created by another window's document (a same-origin iframe, a page editor that
 * prepares its blocks in its own document, a window opened by `window.open`) has that window's
 * prototype, and the test answers `false` even once the element is inserted in this page.
 * `instanceof Element` fails the same way. So, failing `instanceof`, any non-null object whose
 * `nodeType` is `1` (an element node) and whose `tagName` is a string is accepted — the rule
 * MapLibre applies to its own `container` option.
 *
 * @param value - Anything.
 * @returns `true` for an element of any window; `false` for a text node, a plain object, a
 *   number, `null`.
 *
 * @example
 * ```ts
 * const frameDiv = iframe.contentDocument!.createElement("div");
 * isElement(frameDiv); // true, where `frameDiv instanceof HTMLElement` is false
 * isElement(document.createTextNode("x")); // false
 * ```
 */
export function isElement(value: unknown): value is HTMLElement {
    if (typeof HTMLElement !== "undefined" && value instanceof HTMLElement) return true;
    if (typeof value !== "object" || value === null) return false;
    const node = value as { nodeType?: unknown; tagName?: unknown };
    return node.nodeType === 1 && typeof node.tagName === "string";
}
