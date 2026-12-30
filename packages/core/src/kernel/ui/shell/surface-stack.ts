/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * What is open, in the order it was opened, and where the focus was before.
 *
 * Escape closes the last surface opened, whatever its kind. The focus goes to the surface when a
 * button opened it, and back to that button when it closes — never away from a field being typed
 * in, and never when the application opened the surface by itself.
 */

/** One thing Escape closes. */
export type Surface = "left" | "right" | "bottom" | "band" | "tool";

/** The two contents of the left pane: one takes the place of the other, and its way back. */
const SHARED: Partial<Record<Surface, Surface>> = { left: "tool", tool: "left" };

/** The stack and what drives it. */
interface SurfaceStack {
    /** Notes an opening, and moves the focus to `target` when a button asked for it. */
    opened(surface: Surface, target?: HTMLElement): void;
    /** Notes a closing, and gives the focus back when it was in `el`, or nowhere. */
    closed(surface: Surface, el?: HTMLElement): void;
    /** The surface opened last, or `undefined`. */
    last(): Surface | undefined;
}

const isShown = (el: HTMLElement): boolean => el.isConnected && el.getClientRects().length > 0;

/** Builds the stack. `fallback` takes the focus when the button that opened is gone. */
export function createSurfaceStack(fallback: () => HTMLElement | null): SurfaceStack {
    let stack: { readonly surface: Surface; readonly origin: HTMLElement | null }[] = [];

    return {
        opened(surface, target) {
            const active = document.activeElement;
            const from = active instanceof HTMLElement && active !== document.body ? active : null;
            const isSame = (s: { surface: Surface }): boolean =>
                s.surface === surface || s.surface === SHARED[surface];
            const known = stack.find(isSame);
            stack = stack.filter((s) => !isSame(s));
            const isInside = from !== null && target?.closest("section")?.contains(from) === true;
            stack.push({ surface, origin: isInside ? (known?.origin ?? null) : from });
            if (!from || !target || from.matches("input, textarea, select")) return;
            target.focus({ preventScroll: true });
        },
        closed(surface, el) {
            const origin = stack.find((s) => s.surface === surface)?.origin;
            stack = stack.filter((s) => s.surface !== surface);
            const active = document.activeElement;
            const isLost = !active || active === document.body || el?.contains(active) === true;
            if (!isLost || origin === undefined) return;
            const next = origin && isShown(origin) ? origin : fallback();
            next?.focus({ preventScroll: true });
        },
        last: () => stack.at(-1)?.surface,
    };
}
