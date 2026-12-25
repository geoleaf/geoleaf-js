// Live DOM listener probe — shared by the lifecycle specs (`10-lifecycle`, `71-mount-remount`).

import type { Page } from "@playwright/test";

/** `window` once the probe is installed: the two counts it exposes. */
type ProbeWindow = Window &
    typeof globalThis & {
        __glLiveListeners: number;
        __glLivePageListeners: number;
        __glLiveListenersBesideRequests: number;
    };

/**
 * Installs a live-listener probe before any page script runs.
 *
 * DevTools' `getEventListeners()` is not reachable from page context, so the only
 * way to observe listener accumulation is to wrap the prototype methods ourselves.
 * A naive +1/-1 counter is NOT enough: a defensive `removeEventListener()` for a
 * handler that was never added would decrement and mask a real leak. So we key on
 * (target, type, handler, capture) and hold a Map of live keys — `remove` on an
 * unknown key is then a no-op, exactly as it is in the DOM.
 *
 * ⚠️ ONLY LISTENERS ON *ATTACHED* TARGETS COUNT, and that is a measured correction,
 * not a convenience. Counting every registration made this probe go RED on a
 * non-defect: MapLibre's `Map._setupPainter()` binds `webglcontextcreationerror` to
 * its `<canvas>` and never unbinds it, so each cycle left one more handler behind —
 * on a canvas that `map.remove()` had already detached. A handler on a node no
 * longer in the document is unreachable and GC-collectable; it is not residual
 * state. Keeping it in the count would have forced a baseline stamp over a
 * third-party non-bug — the exact move this repo treats as a gate that stops
 * guarding. `WeakRef` is what lets us ask the question without retaining the node.
 */
export async function installListenerProbe(page: Page): Promise<void> {
    await page.addInitScript(() => {
        const proto = EventTarget.prototype;
        const add = proto.addEventListener;
        const remove = proto.removeEventListener;
        type Handler = EventListenerOrEventListenerObject | null;
        const ids = new WeakMap<object, number>();
        const live = new Map<string, WeakRef<EventTarget>>();
        let next = 1;
        const idOf = (o: unknown): string | number => {
            if (o === null || (typeof o !== "object" && typeof o !== "function")) return String(o);
            let id = ids.get(o);
            if (!id) ids.set(o, (id = next++));
            return id;
        };
        const keyOf = (
            target: EventTarget,
            type: string,
            handler: Handler,
            opts?: boolean | EventListenerOptions
        ): string =>
            `${idOf(target)}|${type}|${idOf(handler)}|${
                (typeof opts === "object" && opts !== null ? opts.capture : opts) ? 1 : 0
            }`;
        proto.addEventListener = function (
            this: EventTarget,
            type: string,
            handler: Handler,
            opts?: boolean | AddEventListenerOptions
        ): void {
            const key = keyOf(this, type, handler, opts);
            live.set(key, new WeakRef(this));
            // A `{ once: true }` listener is removed BY THE DOM when it fires, without any
            // `removeEventListener` call to observe: a companion `once`, posted untracked with it,
            // drops its key on the same dispatch. Without it every fired `once` read as
            // a leak — measured on `71-mount-remount`, where each boot posts some.
            if (typeof opts === "object" && opts !== null && opts.once) {
                add.call(this, type, () => live.delete(key), {
                    once: true,
                    capture: Boolean(opts.capture),
                });
            }
            return add.call(this, type, handler, opts);
        };
        proto.removeEventListener = function (
            this: EventTarget,
            type: string,
            handler: Handler,
            opts?: boolean | EventListenerOptions
        ): void {
            live.delete(keyOf(this, type, handler, opts));
            return remove.call(this, type, handler, opts);
        };
        const count = (counted: (t: EventTarget) => boolean): number => {
            let n = 0;
            for (const [key, ref] of live) {
                const t = ref.deref();
                if (t === undefined) {
                    live.delete(key); // target collected — nothing residual left
                } else if (counted(t)) {
                    n++;
                }
            }
            return n;
        };
        Object.defineProperty(window, "__glLiveListeners", {
            get: () =>
                count(
                    (t) =>
                        t === window || t === document || (t as Partial<Node>).isConnected !== false
                ),
        });
        // The same count, restricted to the PAGE: the window, the document and the nodes attached
        // to it. The count above takes every other EventTarget too, and an `AbortSignal` is one:
        // MapLibre posts an `abort` listener per request in flight. Measured right after an
        // unmount: six to twelve of them, for requests the map that had gone had not finished —
        // a number that falls on its own and says nothing of what the page holds.
        Object.defineProperty(window, "__glLivePageListeners", {
            get: () =>
                count(
                    (t) => t === window || t === document || (t instanceof Node && t.isConnected)
                ),
        });
        // The first count, minus ONE kind of target: the `AbortSignal`. Every other target stays
        // counted — the window, the document, attached nodes, and the targets that are no node
        // at all (a `Worker`, a `MediaQueryList`, the service worker's objects), where a leak
        // is as real as on a node. A signal is set aside because the map engine posts an
        // `abort` listener on one per request, and the signal stays reachable until the
        // request is let go of and collected: how many there are is a reading of the network
        // at an arbitrary instant, not of what the page holds.
        Object.defineProperty(window, "__glLiveListenersBesideRequests", {
            get: () =>
                count(
                    (t) =>
                        !(t instanceof AbortSignal) &&
                        (t === window ||
                            t === document ||
                            (t as Partial<Node>).isConnected !== false)
                ),
        });
    });
}

/** Current number of live DOM listeners, as seen by the probe above. */
export async function liveListeners(page: Page): Promise<number> {
    return page.evaluate(() => (window as ProbeWindow).__glLiveListeners);
}

/**
 * The live listeners posted on the window, the document or a node attached to it — without those
 * of the requests in flight, which the count of {@link liveListeners} carries.
 */
export async function livePageListeners(page: Page): Promise<number> {
    return page.evaluate(() => (window as ProbeWindow).__glLivePageListeners);
}

/**
 * The live listeners on every target but an `AbortSignal` — the count of {@link liveListeners}
 * without the `abort` listeners of the map engine's requests in flight, and, unlike
 * {@link livePageListeners}, WITH the targets that are no node (`Worker`, `MediaQueryList`,
 * service worker).
 */
export async function liveListenersBesideRequests(page: Page): Promise<number> {
    return page.evaluate(() => (window as ProbeWindow).__glLiveListenersBesideRequests);
}
