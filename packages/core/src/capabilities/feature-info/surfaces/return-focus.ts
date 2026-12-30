/*!
 * GeoLeaf Core (feature-info capability) — focus return
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Where the focus goes back when an entity surface (popup or side panel) closes.
 *
 * An opening from the keyboard — an entry of the map's entity list, a table row — names
 * its trigger; when the surface closes, the focus returns there instead of falling to
 * `<body>`, which would send the user back to the top of the page.
 *
 * One target for both surfaces, because "see more" passes from the popup to the side
 * panel: the panel inherits the popup's trigger. A pointer opening clears it.
 *
 * The focus is given back only when it was LOST — still inside the closing surface, or
 * already on `<body>`. A user who moved it elsewhere keeps it where they put it.
 */

let _target: HTMLElement | null = null;

/** Names (or clears, with `null`) the element the focus returns to on close. */
export function setReturnFocus(el: HTMLElement | null): void {
    _target = el;
}

/**
 * Gives the focus back to the trigger when it was lost with `surface`, then forgets the
 * trigger. Call it BEFORE the surface is hidden or removed: once removed, the browser has
 * already moved the focus to `<body>` and the test below still holds, but an `inert`
 * subtree may have blurred it first.
 *
 * @param surface - The closing surface's root element, or `null` when it has none left.
 * @returns `true` when the focus was moved to the trigger.
 */
export function restoreFocus(surface: Element | null): boolean {
    const target = _target;
    if (!target) return false;
    const active = typeof document === "undefined" ? null : document.activeElement;
    // Shown in a pane of the interface, the card has its close button on the pane: outside of it.
    const root = surface?.closest(".gl-shell__pane") ?? surface;
    const lost = !active || active === document.body || root?.contains(active) === true;
    if (!lost) return false;
    _target = null;
    if (!target.isConnected) return false;
    target.focus();
    return document.activeElement === target;
}

/**
 * The map's canvas, which MapLibre makes focusable: the way back for a surface that closes
 * with no trigger to return to (a pointer opening, or one through the public API). Read
 * through `GeoLeaf.Core.getMap()`; `null` when there is no map or no focusable canvas.
 */
export function mapFocusTarget(): HTMLElement | null {
    // Through the adapter (`IMapAdapter.getCanvas`), not the native map: the canvas is a
    // member of the contract, optional only for test doubles.
    const g = globalThis as {
        GeoLeaf?: {
            Core?: { getMap?: () => { getCanvas?: () => unknown } | null | undefined };
        };
    };
    const canvas = g.GeoLeaf?.Core?.getMap?.()?.getCanvas?.();
    return canvas instanceof HTMLElement && canvas.isConnected && canvas.tabIndex >= 0
        ? canvas
        : null;
}
