/*!
 * @geoleaf/host-runtime — Keyboard arithmetic of a roving-tabindex widget
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * ⚠️ **A deliberate copy of the core's `resolveRovingIndex`**
 * (`packages/core/src/kernel/ui/roving-tabindex.ts`): the core does not publish it, and this
 * library does not import the core. `roving.parity.test.ts` runs both on the same table — the
 * first key on which they differ reddens.
 */

/**
 * Maps an arrow / Home / End key press to the index that should receive focus.
 *
 * Pure index arithmetic — the caller owns `preventDefault()`, focus and any `tabindex`
 * bookkeeping. Arrows wrap around; Home and End go to the ends.
 *
 * @param key - The `KeyboardEvent.key` value.
 * @param currentIndex - Index of the currently focused item, already validated as in-range.
 * @param count - Number of focusable items; must be ≥ 1.
 * @returns The target index, or `null` when the key is not a navigation key.
 * @example
 * resolveRovingIndex("ArrowDown", 2, 3); // 0 — wraps around
 */
export function resolveRovingIndex(
    key: string,
    currentIndex: number,
    count: number
): number | null {
    if (count < 1) return null;
    switch (key) {
        case "ArrowDown":
        case "ArrowRight":
            return (currentIndex + 1) % count;
        case "ArrowUp":
        case "ArrowLeft":
            return (currentIndex - 1 + count) % count;
        case "Home":
            return 0;
        case "End":
            return count - 1;
        default:
            return null;
    }
}
