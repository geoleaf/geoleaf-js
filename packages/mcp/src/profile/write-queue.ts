/*!
 * @geoleaf/mcp — one write at a time per folder
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A client may call several tools at once. A write tool reads a profile, changes it and writes it
 * back: two of them on the same profile would each write a draft without the other's change, and
 * the second would remove the files the first just wrote. So every tool that writes under the
 * root runs through this queue, one call at a time per folder it writes; calls on other folders
 * run side by side.
 */

/** The last call queued per folder, by root and folder. */
const tails = new Map<string, Promise<unknown>>();

/**
 * Runs a write once every earlier write on the same folder has ended, whatever their outcome.
 *
 * @param root - The launch root.
 * @param folder - The folder written, relative to the root: a profile, `_export/<id>`,
 *   `_prepared`.
 * @param work - The read, change and write.
 * @returns What `work` returns; rejects as it rejects.
 * @example
 * ```ts
 * import { serialized } from "./write-queue.js";
 *
 * await serialized("/srv/profiles", "kourou", () => addLayerTo("/srv/profiles", args));
 * ```
 */
export function serialized<T>(root: string, folder: string, work: () => Promise<T>): Promise<T> {
    const key = `${root}\0${folder}`;
    const before = tails.get(key) ?? Promise.resolve();
    const run = before.then(work, work);
    const tail = run.then(
        () => undefined,
        () => undefined
    );
    tails.set(key, tail);
    void tail.then(() => {
        if (tails.get(key) === tail) tails.delete(key);
    });
    return run;
}
