/*!
 * @geoleaf/host-runtime — toolbar action seam
 * © 2026 Mattieu Pottier — MIT License
 *
 * Every plugin that declares a toolbar slot listens for the core's toolbar event and keeps
 * only its own action. That listener was copied, nearly verbatim, into each plugin entry
 * and into the plugin scaffold; this module is its one copy.
 * https://geoleaf.dev
 */

/**
 * Detail of the core's `geoleaf:toolbar:action` event, as a plugin reads it.
 *
 * Re-declared here on purpose: this package imports nothing from `@geoleaf/core`, not even a
 * type (see `index.ts`). The core declares `element` as always present; it stays optional here
 * because a programmatic dispatch may omit it — the plugins' own tests dispatch without one.
 */
export interface ToolbarActionDetail {
    /** The action of the clicked slot — `data-gl-toolbar-action` on the button. */
    action: string;
    /** The button that was activated, when the core provides it. */
    element?: HTMLElement;
}

/**
 * Subscribes to the toolbar actions a plugin owns.
 *
 * Listens on `document` for `geoleaf:toolbar:action` and calls `handler` only when the event's
 * `action` is one of `actions`. An event whose detail carries no string `action` is ignored.
 * Wire it at module load, not on a boot signal: a plugin loaded on demand would subscribe after
 * the signal had fired.
 *
 * Safe without a DOM: when `document` is undefined (Node, SSR), nothing is subscribed and the
 * returned function does nothing.
 *
 * @param actions - The action, or the list of actions, this handler answers.
 * @param handler - Called with the event's detail; `detail.action` says which action fired.
 * @returns A function that removes the listener. Calling it again does nothing.
 *
 * @example
 * ```ts
 * import { onToolbarAction } from "@geoleaf/host-runtime";
 *
 * const stop = onToolbarAction(["export", "import"], (detail) => {
 *     console.log(`${detail.action} clicked`, detail.element);
 * });
 * stop();
 * ```
 */
export function onToolbarAction(
    actions: string | readonly string[],
    handler: (detail: ToolbarActionDetail) => void
): () => void {
    if (typeof document === "undefined") return () => {};
    const wanted = new Set<string>(typeof actions === "string" ? [actions] : actions);
    const listener = (e: Event): void => {
        const detail = (e as CustomEvent<Partial<ToolbarActionDetail> | null | undefined>).detail;
        if (typeof detail?.action !== "string" || !wanted.has(detail.action)) return;
        handler(detail as ToolbarActionDetail);
    };
    // The event name stays a literal: the event-map gate reads literals to know who uses it.
    document.addEventListener("geoleaf:toolbar:action", listener);
    return () => document.removeEventListener("geoleaf:toolbar:action", listener);
}
