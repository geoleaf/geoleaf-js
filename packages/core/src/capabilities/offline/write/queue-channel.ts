/*!
 * GeoLeaf Core (offline capability) — Queue changes, from one tab to the others
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Tells the other tabs of this origin that the write queue moved.
 *
 * The queue is shared — one database — and the events that repaint its counters are not: they are
 * dispatched on ONE document. The other tab went on saying « nothing pending » over a capture
 * that waited, then « 1 pending » long after it had left.
 *
 * A message carries nothing: whoever hears it reads the queue again. It is not an event on
 * `document`, on purpose — a host listening to `geoleaf:offline:*` acts on what happens HERE,
 * and would act a second time in every tab.
 *
 * Plugins listen on a channel of the same name (`geoleaf-outbox`), which is the whole contract.
 * A browser without `BroadcastChannel` keeps the former behaviour: each tab repaints on its own
 * events.
 */

/** Name of the channel. No `geoleaf:` prefix: that one names an event of the document. */
const QUEUE_CHANNEL = "geoleaf-outbox";

/** The events that move the queue, in this tab. */
const MOVES = [
    "geoleaf:offline:outbox-queued",
    "geoleaf:offline:outbox-drained",
    "geoleaf:offline:quarantine-exited",
] as const;

/** Whether this event moved the queue: the periodic pass that found nothing to send did not. */
function _moved(event: Event): boolean {
    if (!(event instanceof CustomEvent)) return true;
    const detail: unknown = event.detail;
    const isPass = typeof detail === "object" && detail !== null && "attempted" in detail;
    return !isPass || detail.attempted !== 0;
}

/**
 * Opens the channel: the queue's moves in this tab are told to the others, and theirs to `onMove`.
 *
 * @param onMove - Called when ANOTHER tab moved the queue. Never for a move of this one.
 * @returns Closes the channel and its listeners.
 * @example
 * const close = openQueueChannel(() => void refresh());
 */
export function openQueueChannel(onMove: () => void): () => void {
    if (typeof BroadcastChannel !== "function" || typeof document === "undefined") return () => {};
    const channel = new BroadcastChannel(QUEUE_CHANNEL);
    channel.onmessage = () => onMove();
    const tell = (event: Event): void => {
        if (_moved(event)) channel.postMessage(null);
    };
    for (const name of MOVES) document.addEventListener(name, tell);
    return () => {
        for (const name of MOVES) document.removeEventListener(name, tell);
        channel.close();
    };
}
