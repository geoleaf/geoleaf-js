/*!
 * @geoleaf-plugins/editor — Pending-queue window, loaded on demand
 * © 2026 Mattieu Pottier — MIT License
 *
 * The window is a chunk of its own: most sessions never open it. It is asked for BEFORE it is
 * needed, though — with the drawing engine, and whenever something waits in the queue — because
 * the operator who reads it is usually off the network, where a first fetch would fail.
 * https://geoleaf.dev
 */
import { loadOnce } from "../drawing/load-once.js";
import { updatePendingQueueCount } from "./floating-menu.js";

const _window = loadOnce(() => import("./queue-detail.js"));

/** Fetches the window ahead of its opening. A failure is silent: opening it tries again. */
export function prepareQueueDetail(): void {
    _window.get().catch(() => {});
}

/** Shows how many writes wait, and fetches the window that lists them when there are any. */
export function showQueueCount(count: number): void {
    if (count > 0) prepareQueueDetail();
    updatePendingQueueCount(count);
}

/** Opens the pending-operations window, loading it first when it was not. */
export function openQueueDetail(): void {
    _window
        .get()
        .then((loaded) => loaded?.openQueueDetail())
        .catch((err: unknown) => {
            console.warn("[editor] The pending-operations window could not be loaded.", err);
        });
}
