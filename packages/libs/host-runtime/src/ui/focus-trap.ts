/*!
 * @geoleaf/host-runtime
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Stateful focus trap for the library's modal surfaces (responsive modal,
 * confirm dialog). `createFocusTrap` returns an object that owns its own
 * `document` listener: `activate()` attaches it, moves focus into the
 * container and remembers where focus came from; `deactivate()` detaches and
 * restores it. Escape is handled here too, via the `onEscape` callback.
 *
 * ## Why the core has a second focus trap, and why they are NOT merged
 *
 * `packages/core/src/utils/controls/focus-trap.ts` exports
 * `handleFocusTrap(container, event)` — a pure function the caller invokes from
 * its own `keydown` listener. It is not an older copy of this file: the two
 * differ in four ways that a merge would have to arbitrate rather than absorb.
 *
 *   1. **Ownership** — this one attaches to `document` itself; the core one
 *      never registers a listener and holds no state.
 *   2. **Focusable set** — this one matches `a[href]` and
 *      `[contenteditable="true"]`; the core one matches any `[href]` and no
 *      contenteditable.
 *   3. **Visibility filter** — this one uses `closest("[hidden]")` +
 *      `getComputedStyle().display`; the core one uses `offsetParent !== null`.
 *      They do not agree in a real browser.
 *   4. **Empty container** — this one calls `preventDefault()` (Tab is
 *      swallowed); the core one returns and lets Tab leave the container.
 *
 * Merging is therefore a change to the DEPENDENCY GRAPH, not a refactor:
 * `packages/core` does not depend on `@geoleaf/field-renderer`, and making it
 * do so is an architecture decision. It also cannot be validated where it
 * matters — difference 3 is unobservable under happy-dom, where `offsetParent`
 * is `undefined` — so it is blocked on the browser verification pass. Until then the duplication is deliberate and
 * recorded, which is cheaper than a silent behaviour change.
 */

const FOCUSABLE_SELECTOR =
    "a[href],button:not([disabled]),input:not([disabled]),select:not([disabled])," +
    'textarea:not([disabled]),[tabindex]:not([tabindex="-1"]),[contenteditable="true"]';

/**
 * What GeoLeaf draws: its own classes and ids, and the engine's map element it mounts in.
 */
const GEOLEAF_OWNED = '[class^="gl-"],[class*=" gl-"],[id^="gl-"],.maplibregl-map';

/**
 * True when a key event was aimed at the HOST, not at GeoLeaf.
 *
 * 🛑 The listener sits on `document`, so it hears every key of the page. A host that opens its
 * own dialog over a GeoLeaf window (a "Search more" from a field, a confirmation) holds the focus
 * in that dialog, and its Escape is the host's: heard here too, it also closed — or asked to
 * discard — the GeoLeaf form under it. Stacking the window under the host's dialogs did not
 * settle that; this does. A key from the page body (nothing focused) or from anything GeoLeaf
 * draws is still ours, so Escape keeps closing a window whose focus was lost to the map.
 */
function isAimedAtHost(container: HTMLElement, target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    if (container.contains(target)) return false;
    const { body, documentElement } = document;
    if (target === body || target === documentElement) return false;
    // ⚠️ The walk stops BELOW <body>: the core writes its theme class on the host's body
    // (`gl-theme-dark`), so `closest()` would find a "GeoLeaf" ancestor for every element of
    // the page — the host's dialog included. Seen in the delivered bundle, Escape still closing.
    for (let el: Element | null = target; el && el !== body; el = el.parentElement) {
        if (el.matches(GEOLEAF_OWNED)) return false;
    }
    return true;
}

/**
 * The traps active on the page, oldest first, and the key events one of them already took.
 *
 * 🛑 Shared through the page, not held by this module: this library is inlined into every
 * plugin, so each bundle has its own copy of this file. A dialog of one plugin opened over the
 * window of another — or two dialogs of the same one — must still agree on which trap is on top.
 */
interface TrapRegistry {
    readonly traps: object[];
    readonly handled: WeakSet<Event>;
}

const REGISTRY_KEY = Symbol.for("geoleaf.host-runtime.focus-traps");

function isRegistry(value: unknown): value is TrapRegistry {
    return typeof value === "object" && value !== null && "traps" in value && "handled" in value;
}

function registry(): TrapRegistry {
    // Every plugin bundle carries its own copy of this module: the registry they share is
    // hung on the document, under a symbol of the global registry.
    const held: unknown = Reflect.get(document, REGISTRY_KEY);
    if (isRegistry(held)) return held;
    const fresh: TrapRegistry = { traps: [], handled: new WeakSet() };
    Reflect.set(document, REGISTRY_KEY, fresh);
    return fresh;
}

/**
 * A keyboard focus trap that can be switched on and off.
 *
 * While active, Tab and Shift+Tab cycle within the container and Escape fires the configured
 * handler. ⚠️ `deactivate()` must be called when the container goes away — an active trap
 * outlives its DOM and keeps intercepting keys.
 */
export interface FocusTrap {
    activate(): void;
    deactivate(): void;
}

/**
 * Traps keyboard focus within `container`.
 * Tab / Shift+Tab cycle through focusable children; Escape fires `onEscape`. Only the trap
 * activated last answers a key: Escape in a dialog opened over another closes that dialog alone,
 * and the one under it answers again once it is gone. When the focus has
 * left the container without the user moving it — the focused control was disabled or removed,
 * and the browser dropped the focus to `<body>` — the next Tab brings it back to the first
 * element (the last one with Shift) instead of letting it walk into the page. A key whose target
 * is a host element outside the container and outside anything GeoLeaf draws — a host dialog
 * opened over this one — is left to the host.
 */
export function createFocusTrap(container: HTMLElement, onEscape?: () => void): FocusTrap {
    let previousFocus: Element | null = null;
    /** This trap's place in the page's registry while it is active. */
    const token = {};

    function getFocusable(): HTMLElement[] {
        return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
            (el) => !el.closest("[hidden]") && getComputedStyle(el).display !== "none"
        );
    }

    function onKeyDown(e: KeyboardEvent): void {
        const { traps, handled } = registry();
        // Another trap is on top, or one already took this key: it is not ours.
        if (traps[traps.length - 1] !== token || handled.has(e)) return;
        if (isAimedAtHost(container, e.target)) return;
        handled.add(e);
        if (e.key === "Escape") {
            e.preventDefault();
            onEscape?.();
            return;
        }
        if (e.key !== "Tab") return;

        const focusable = getFocusable();
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!first || !last) {
            e.preventDefault();
            return;
        }

        // 🛑 The focus is no longer inside: the focused control was disabled or removed under
        // it, and a real browser dropped the focus to <body>. A Tab from there is neither the
        // first nor the last element, so it used to go through — out of the modal, into the
        // page behind. It is brought back to the edge it was heading for instead.
        if (!container.contains(document.activeElement)) {
            e.preventDefault();
            (e.shiftKey ? last : first).focus();
            return;
        }

        if (e.shiftKey) {
            if (document.activeElement === first) {
                e.preventDefault();
                last.focus();
            }
        } else {
            if (document.activeElement === last) {
                e.preventDefault();
                first.focus();
            }
        }
    }

    return {
        activate() {
            previousFocus = document.activeElement;
            const { traps } = registry();
            if (!traps.includes(token)) traps.push(token);
            document.addEventListener("keydown", onKeyDown);
            const focusable = getFocusable();
            focusable[0]?.focus();
        },
        deactivate() {
            const { traps } = registry();
            const at = traps.indexOf(token);
            if (at >= 0) traps.splice(at, 1);
            document.removeEventListener("keydown", onKeyDown);
            if (previousFocus instanceof HTMLElement) previousFocus.focus();
            previousFocus = null;
        },
    };
}
