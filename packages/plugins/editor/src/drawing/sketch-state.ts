/*!
 * @geoleaf-plugins/editor — Whether a shape is being traced from the keyboard
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A module of its own: the tracing is a chunk loaded on demand, and the tool must know, without
 * loading it, whether leaving would lose a shape.
 */
let isTracing = false;

/** Says that a shape is being traced from the keyboard, or no longer is. */
export function setKeyboardSketching(isOn: boolean): void {
    isTracing = isOn;
}

/** Whether a shape is being traced from the keyboard. */
export function isKeyboardSketching(): boolean {
    return isTracing;
}
