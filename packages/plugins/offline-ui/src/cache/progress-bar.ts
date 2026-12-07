/*!
 * GeoLeaf Storage - Cache Control, progress bar visibility
 * Shows the progress bar of a gesture, and hides it some time after the gesture ended.
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The hiding each bar waits for, one at most.
 *
 * 🛑 **KEYED ON THE ELEMENT, NOT ON A WINDOW.** The bar carries « Stop »: a delay left running
 * after a gesture hid it under the NEXT one, which could no longer be stopped. And a delay that
 * read the bar when it fired, not when it was set, hid the bar of a window reopened meanwhile.
 */
const _pending = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();

function _cancelHide(bar: HTMLElement): void {
    const timer = _pending.get(bar);
    if (timer !== undefined) clearTimeout(timer);
    _pending.delete(bar);
}

/**
 * Shows or hides « Stop », which the bar carries.
 *
 * 🛑 It goes at the END of the gesture, not with the bar: the bar stays a few seconds so the
 * outcome can be read, and « Stop » stayed with it over a download already finished — a gesture
 * offered that had nothing left to act on.
 */
function _stopButton(bar: HTMLElement, shown: boolean): void {
    const stop = bar.querySelector<HTMLElement>(".gl-cache-btn-stop");
    if (stop) stop.style.display = shown ? "" : "none";
}

function _reset(fill: HTMLElement | null | undefined): void {
    if (!fill) return;
    fill.style.width = "0%";
    fill.style.backgroundColor = "";
}

/**
 * Shows the bar, empty, for a gesture that starts. A hiding left by the one before is dropped.
 *
 * @param bar - The progress block, which carries « Stop »; nothing is done without it.
 * @param fill - The moving part, emptied and given its colour back.
 */
export function showProgressBar(
    bar: HTMLElement | null | undefined,
    fill: HTMLElement | null | undefined
): void {
    _reset(fill);
    if (!bar) return;
    _cancelHide(bar);
    _stopButton(bar, true);
    bar.style.display = "block";
}

/**
 * Takes « Stop » away at once, then hides the bar and empties it once the delay has passed,
 * unless a gesture starts before.
 *
 * @param bar - The progress block; nothing is done without it.
 * @param fill - The moving part, emptied and given its colour back.
 * @param delayMs - How long the ending stays readable.
 */
export function hideProgressBarLater(
    bar: HTMLElement | null | undefined,
    fill: HTMLElement | null | undefined,
    delayMs: number
): void {
    if (!bar) return;
    _cancelHide(bar);
    _stopButton(bar, false);
    _pending.set(
        bar,
        setTimeout(() => {
            _pending.delete(bar);
            bar.style.display = "none";
            _reset(fill);
        }, delayMs)
    );
}
