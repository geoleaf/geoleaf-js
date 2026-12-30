/*!
 * @geoleaf/host-runtime — Status messages for screen readers, through two shared live regions
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Says a status message to screen readers, once, through one of two live regions the whole page
 * shares — a polite one and an assertive one.
 *
 * ## Why two shared regions, and not one per component
 *
 * 🛑 **A live region is only heard if it was already in the page, EMPTY, when its text arrived.**
 * Components created theirs on the fly, already filled — a toast, a banner, a status line — and a
 * screen reader saw a new node, not a change: half of them were never read. Twenty-six regions
 * were counted across the packages, each with its own rule. Two persistent regions created
 * empty at boot, written by one rule, replace them.
 *
 * ⚠️ **The regions are found by their id, never held by this module.** This library is inlined
 * into every plugin: there are as many copies of this file as plugins on the page, and a region
 * held by one copy would be a second pair. The core creates the pair at boot; a copy that finds
 * none (a plugin running before the core) creates it, and every later copy finds it.
 *
 * ⚠️ **This file has a twin in the core** (`packages/core/src/kernel/shared/live-announcer.ts`):
 * the core does not import this library. The two are held equal by
 * `announce.parity.test.ts` here — the first difference reddens.
 *
 * ## The rule
 *
 * - Each message is its own node, appended EMPTY and filled after a short delay, so that a
 *   reader notices the change; it leaves the region after a few seconds.
 * - A message with the same `key` as one said less than `throttleMs` ago does not interrupt it:
 *   the latest text of that key is said once the window has passed (a progress counter, a
 *   distance updated on every move). By default the key is the text itself, so the same message
 *   repeated is said once.
 * - The region keeps a few messages at most: a burst cannot grow it without bound.
 */

/** Ids of the two regions — one pair per page, whatever the number of bundles that write to it. */
export const LIVE_REGION_IDS = {
    polite: "gl-live-polite",
    assertive: "gl-live-assertive",
} as const;

/** How urgently a message is said: after what is being read, or interrupting it. */
export type Politeness = keyof typeof LIVE_REGION_IDS;

/** Options of {@link announce}. */
export interface AnnounceOptions {
    /**
     * `"polite"` (default) waits for the reader to finish; `"assertive"` interrupts it — keep it
     * for errors and what cannot wait.
     */
    politeness?: Politeness;
    /**
     * Messages of the same source share a key: one said less than `throttleMs` after the
     * previous is merged into it. Defaults to the text itself.
     */
    key?: string;
    /** The minimum time between two messages of the same key, in ms. Default 1000. */
    throttleMs?: number;
}

const DEFAULT_THROTTLE_MS = 1000;
/** The node goes in empty, its text after this delay: a reader hears a change, not a node. */
const WRITE_DELAY_MS = 50;
/** A message leaves the region after this long — it has been said, and the region stays small. */
const CLEAR_AFTER_MS = 7000;
/** The most messages a region holds at once. */
const MAX_MESSAGES = 3;

/**
 * Visually hidden, still read: set through CSSOM, which a strict style policy allows. Inline and
 * not by a class: a plugin copy creates the regions too, and a class only the core defines would
 * hide them only once the core's sheet is applied.
 */
const HIDDEN: Partial<CSSStyleDeclaration> = {
    position: "absolute",
    width: "1px",
    height: "1px",
    margin: "-1px",
    padding: "0",
    border: "0",
    overflow: "hidden",
    clip: "rect(0 0 0 0)",
    clipPath: "inset(50%)",
    whiteSpace: "nowrap",
};

/** The region of that politeness, created empty if the page has none yet. */
function _region(politeness: Politeness): HTMLElement {
    const id = LIVE_REGION_IDS[politeness];
    const found = document.getElementById(id);
    if (found) return found;
    const region = document.createElement("div");
    region.id = id;
    region.setAttribute("role", politeness === "assertive" ? "alert" : "status");
    region.setAttribute("aria-live", politeness);
    region.setAttribute("aria-atomic", "false");
    region.setAttribute("aria-relevant", "additions text");
    Object.assign(region.style, HIDDEN);
    document.body.appendChild(region);
    return region;
}

/**
 * Puts the two live regions in the page, empty, if they are not there yet. Idempotent.
 *
 * The core calls it at boot, so that the regions exist before anything is said; {@link announce}
 * calls it too, for a message said before the core booted.
 *
 * @example
 * ensureLiveRegions();
 */
export function ensureLiveRegions(): void {
    _region("polite");
    _region("assertive");
}

/** The message node of that key, if the region still holds one. */
function _nodeOf(region: HTMLElement, key: string): HTMLElement | undefined {
    for (const child of Array.from(region.children)) {
        if (child instanceof HTMLElement && child.dataset["glKey"] === key) return child;
    }
    return undefined;
}

/** Appends one message: empty first, its text after a delay, gone after a while. */
function _write(region: HTMLElement, key: string, text: string): void {
    const node = region.ownerDocument.createElement("div");
    node.dataset["glKey"] = key;
    node.dataset["glAt"] = String(Date.now());
    node.dataset["glText"] = text;
    region.appendChild(node);
    while (region.childElementCount > MAX_MESSAGES) region.firstElementChild?.remove();
    setTimeout(() => {
        node.textContent = text;
    }, WRITE_DELAY_MS);
    setTimeout(() => node.remove(), CLEAR_AFTER_MS);
}

/**
 * Says `message` to screen readers, through the shared polite or assertive region.
 *
 * Nothing is shown: the regions are visually hidden. A message with the key of one said less than
 * `throttleMs` ago is merged into it — its latest text is said when the window has passed — and
 * the same message repeated within the window is said once.
 *
 * @param message - The text to say. Blank text is ignored.
 * @param options - Politeness, merge key and throttle window.
 * @example
 * announce("3 résultats");
 * announce("Échec de l'enregistrement", { politeness: "assertive" });
 * announce(`Distance : ${km} km`, { key: "measure:distance" });
 */
export function announce(message: string, options: AnnounceOptions = {}): void {
    const text = message.trim();
    if (!text) return;
    ensureLiveRegions();
    const region = _region(options.politeness ?? "polite");
    const key = options.key ?? text;
    const throttle = options.throttleMs ?? DEFAULT_THROTTLE_MS;

    const previous = _nodeOf(region, key);
    if (previous) {
        const elapsed = Date.now() - Number(previous.dataset["glAt"]);
        if (elapsed < throttle) {
            const pending = previous.dataset["glNext"];
            if (pending === undefined && previous.dataset["glText"] === text) return;
            previous.dataset["glNext"] = text;
            if (pending === undefined) {
                setTimeout(() => {
                    const next = previous.dataset["glNext"];
                    previous.remove();
                    if (next !== undefined && next !== previous.dataset["glText"]) {
                        _write(region, key, next);
                    }
                }, throttle - elapsed);
            }
            return;
        }
        previous.remove();
    }
    _write(region, key, text);
}
