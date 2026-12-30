/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The keyboard of a phone lies over the page without resizing it: a sheet at the foot of the map
 * would be typed in blind. What it covers of the map is written on the frame, and the sheet stands
 * above it.
 */

/** Follows the keyboard until the function it returns is called. */
export function watchKeyboard(frame: HTMLElement, glMain: HTMLElement): () => void {
    const viewport = window.visualViewport;
    if (!viewport) return () => undefined;
    const write = (): void => {
        // A page the reader has zoomed in shows a part of itself: no keyboard there.
        const seen = viewport.offsetTop + viewport.height;
        const covered = viewport.scale > 1 ? 0 : glMain.getBoundingClientRect().bottom - seen;
        frame.style.setProperty("--gl-shell-keyboard", `${Math.max(0, Math.round(covered))}px`);
    };
    viewport.addEventListener("resize", write);
    viewport.addEventListener("scroll", write);
    return () => {
        viewport.removeEventListener("resize", write);
        viewport.removeEventListener("scroll", write);
        frame.style.removeProperty("--gl-shell-keyboard");
    };
}
