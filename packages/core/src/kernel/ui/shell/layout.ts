/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The four layouts of the interface, read from the room its frame has: the window for an
 * application, less for a map set in a page. The stylesheet follows the same names, written on the
 * frame as `data-gl-layout`: no width is written twice.
 */

/**
 * - `wide`: the panes push the map.
 * - `medium`: a tablet — the tabs and the functions at the foot of the screen; a side pane lies
 *   over the map, one at a time; the bottom one still pushes.
 * - `narrow`: the same bars at the foot, one sheet for every content.
 * - `landscape`: a phone held sideways — the tabs on the left, the contents beside them.
 */
export type ShellLayout = "wide" | "medium" | "narrow" | "landscape";

function layoutOf(width: number, height: number): ShellLayout {
    if (width >= 1100) return "wide";
    if (height < 500 && width >= 500) return "landscape";
    return width < 768 ? "narrow" : "medium";
}

/** Whether the contents go to one sheet, as on a phone. */
export function isSheetLayout(layout: ShellLayout): boolean {
    return layout === "narrow" || layout === "landscape";
}

/** Whether the tabs and the functions are at the foot of the screen, and the search on the map. */
export function hasBarsAtFoot(layout: ShellLayout): boolean {
    return layout !== "wide";
}

/**
 * Follows the layout of a frame.
 *
 * @param frame - The element the interface fills.
 * @param onChange - Called at once, then each time the layout changes.
 * @returns Stops following.
 */
export function watchLayout(
    frame: HTMLElement,
    onChange: (layout: ShellLayout) => void
): () => void {
    let current: ShellLayout | undefined;
    const read = (): void => {
        const { clientWidth, clientHeight } = frame;
        // Out of sight, a frame has no size: what it was stands, and the window's to begin with.
        if (clientWidth === 0 && current !== undefined) return;
        const next = layoutOf(clientWidth || innerWidth, clientHeight || innerHeight);
        if (next === current) return;
        current = next;
        onChange(next);
    };
    const observer = new ResizeObserver(read);
    observer.observe(frame);
    read();
    return () => observer.disconnect();
}
