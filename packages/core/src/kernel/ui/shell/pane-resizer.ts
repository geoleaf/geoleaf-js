/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The top edge of the bottom pane, dragged with a mouse or a finger, or moved with the arrows.
 *
 * A focusable separator: its value is the share of the map's room the content takes, in percent.
 */
import { getLabel } from "../../../utils/i18n/i18n.js";
import { shellBlock } from "./shell-dom.js";

/** The least height of the content, and what is always left to the map, in CSS pixels. */
const MIN_PX = 120;
const MAP_PX = 160;
/** One press of an arrow, and of Page Up or Page Down. */
const STEPS: ReadonlyMap<string, number> = new Map([
    ["ArrowUp", 24],
    ["ArrowDown", -24],
    ["PageUp", 120],
    ["PageDown", -120],
    ["Home", -Infinity],
    ["End", Infinity],
]);

/**
 * Builds the handle.
 *
 * @param frame - The shell's frame, whose height bounds the pane.
 * @param pane - The pane, which carries the height as `--gl-shell-pane-height`.
 * @param body - The part of the pane whose height changes.
 * @returns The handle, to be placed in the pane.
 */
export function createPaneResizer(
    frame: HTMLElement,
    pane: HTMLElement,
    body: HTMLElement
): HTMLElement {
    const handle = shellBlock("gl-shell__resizer");
    handle.tabIndex = 0;
    handle.setAttribute("role", "separator");
    handle.setAttribute("aria-orientation", "horizontal");
    handle.setAttribute("aria-label", getLabel("ui.shell.sheet_size"));

    const room = (): number => {
        const top = frame.querySelector(".gl-main")?.getBoundingClientRect().top ?? 0;
        const rest = pane.offsetHeight - body.offsetHeight;
        return pane.getBoundingClientRect().bottom - top - rest - MAP_PX;
    };
    const sync = (): void => {
        const max = Math.max(MIN_PX, room());
        const share = (px: number): string => String(Math.round((100 * px) / (max + MAP_PX)));
        handle.setAttribute("aria-valuemin", share(MIN_PX));
        handle.setAttribute("aria-valuemax", share(max));
        handle.setAttribute("aria-valuenow", share(body.offsetHeight));
    };
    const setHeight = (px: number): void => {
        const height = Math.max(MIN_PX, Math.min(room(), px));
        pane.style.setProperty("--gl-shell-pane-height", `${height}px`);
        sync();
    };

    let start: { readonly y: number; readonly height: number } | null = null;
    handle.addEventListener("pointerdown", (e) => {
        // A second finger does not start the gesture over.
        if (e.button !== 0 || start) return;
        start = { y: e.clientY, height: body.offsetHeight };
        handle.setPointerCapture(e.pointerId);
        // No text is selected on the way.
        e.preventDefault();
    });
    handle.addEventListener("pointermove", (e) => {
        if (start) setHeight(start.height + start.y - e.clientY);
    });
    for (const end of ["pointerup", "pointercancel"] as const) {
        handle.addEventListener(end, () => {
            start = null;
        });
    }
    handle.addEventListener("keydown", (e) => {
        const step = STEPS.get(e.key);
        if (step === undefined) return;
        e.preventDefault();
        setHeight(body.offsetHeight + step);
    });
    // The window may have changed since: the value is read again as the handle is reached.
    handle.addEventListener("focus", sync);
    return handle;
}
