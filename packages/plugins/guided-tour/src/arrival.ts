/*!
 * @geoleaf-plugins/guided-tour — How the visitor arrived
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Whether the visitor came for something precise: a shared view, or a page that holds the map in a
 * frame. The question of the first visit would stand in the way.
 *
 * 🛑 Read when this module is evaluated, never later: once started, the map writes its own view in
 * the address, and every visit would then look like a shared one.
 */

const PLAIN_KEY = "gl-guided-tour-plain";

/** The parameters of a shared view: `gl_lat`, `gl_layers`… or the compact `gl`. */
const SHARED_VIEW = /[?&#]gl(?:_lat)?=/;

function isFramed(): boolean {
    return window.top !== window.self;
}

/** A page first opened plain stays so when it is reloaded with the view the map wrote. */
function isReloadedPlain(): boolean {
    try {
        return sessionStorage.getItem(PLAIN_KEY) !== null;
    } catch {
        return false;
    }
}

function notePlain(): void {
    try {
        sessionStorage.setItem(PLAIN_KEY, "1");
    } catch {
        // Refused: a reload before the answer then counts as a shared view.
    }
}

function readArrival(): boolean {
    if (typeof window === "undefined" || isFramed()) return true;
    const isShared = SHARED_VIEW.test(window.location.search + window.location.hash);
    if (isShared) return !isReloadedPlain();
    notePlain();
    return false;
}

const isTargeted = readArrival();

/** Whether the visitor arrived by a shared view or inside a frame. */
export function hasTargetedArrival(): boolean {
    return isTargeted;
}
