/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The focus given to the map's container goes to the engine's canvas.
 *
 * A skip link can only name the container — the element the host page wrote. The engine reads the
 * arrow keys on its canvas: the reader who had just « skipped to the map » pressed an arrow, and
 * nothing moved until one more Tab.
 */

/** What this module asks of the engine's map. */
interface FocusableMap {
    getContainer(): HTMLElement;
    getCanvas(): HTMLCanvasElement;
    once(type: "remove", listener: () => void): unknown;
}

/**
 * Hands the container's own focus over to the canvas, until the map is removed.
 *
 * `focus` does not bubble: a control focused INSIDE the container is left alone.
 *
 * @param map - The engine's map, just built.
 * @example
 * handFocusToCanvas(nativeMap);
 */
export function handFocusToCanvas(map: FocusableMap): void {
    const container = map.getContainer();
    const hand = (): void => map.getCanvas().focus({ preventScroll: true });
    container.addEventListener("focus", hand);
    map.once("remove", () => container.removeEventListener("focus", hand));
}
