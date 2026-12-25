/*!
 * @geoleaf-plugins/editor — Pending-queue badge, kept in step with the queue
 * © 2026 Mattieu Pottier — MIT License
 *
 * Which signals move the count shown in the tool menu, and how they are released.
 * https://geoleaf.dev
 */
import { getPendingCount } from "../persistence/editor-sync-replay.js";
import { showQueueCount } from "./queue-window.js";

/**
 * The events after which the count may have changed.
 *
 * 🛑 The core's come with the plugin's own: a drain is `Storage.pushOutbox`, whoever asked for
 * it, and the plugin's `feature-sync-flushed` only hears the ones that went through its button.
 */
const EVENTS = [
    "geoleaf:editor:feature-sync-queued",
    "geoleaf:editor:feature-sync-flushed",
    "geoleaf:offline:outbox-drained",
    "geoleaf:offline:quarantine-exited",
] as const;

/** Name of the channel on which the core tells the other tabs that the shared queue moved. */
const QUEUE_CHANNEL = "geoleaf-outbox";

let _channel: BroadcastChannel | null = null;

/** Reads the count and shows it. A queue that cannot be read leaves the badge as it is. */
function _refresh(): void {
    void getPendingCount()
        .then(showQueueCount)
        .catch(() => {});
}

/** Follows the queue, and shows the initial count once the listeners are there. */
export function startQueueBadge(): void {
    stopQueueBadge();
    for (const name of EVENTS) document.addEventListener(name, _refresh);
    if (typeof BroadcastChannel === "function") {
        _channel = new BroadcastChannel(QUEUE_CHANNEL);
        _channel.onmessage = _refresh;
    }
    _refresh();
}

/** Releases everything {@link startQueueBadge} took. Idempotent. */
export function stopQueueBadge(): void {
    for (const name of EVENTS) document.removeEventListener(name, _refresh);
    _channel?.close();
    _channel = null;
}
