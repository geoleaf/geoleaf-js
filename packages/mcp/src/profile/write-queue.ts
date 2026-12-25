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
 * run side by side. Another server on the same root has its own queue: a lock on the folder orders
 * the two (`folder-lock.ts`).
 *
 * Under that lock and before the change reads anything, a profile that a stopped write had set
 * aside is put back, so that the change completes it instead of starting it again; the answer says
 * so.
 */

import { isIdentifier } from "@geoleaf/profile-kit";

import { RootError, restoreFolder, rootRefusal } from "../profile-root.js";
import type { Outcome } from "../tool.js";
import { lockedFolder } from "./folder-lock.js";
import { saidRestored } from "./restored-note.js";

/** The last call queued per folder, by root and folder. */
const tails = new Map<string, Promise<unknown>>();

/** Runs a write once the profile it changes is back in place. */
async function onRestored(
    root: string,
    folder: string,
    work: () => Promise<Outcome>
): Promise<Outcome> {
    // A prepared file, or a name the tool itself refuses.
    if (!isIdentifier(folder)) return work();
    let others: string[] | null;
    try {
        others = await restoreFolder(root, [], folder);
    } catch (err) {
        if (err instanceof RootError) return rootRefusal(err);
        throw err;
    }
    const outcome = await work();
    return others === null ? outcome : saidRestored(outcome, folder, others);
}

/**
 * Runs a write once every earlier write on the same folder has ended, whatever their outcome.
 *
 * @param root - The launch root.
 * @param folder - The folder written, relative to the root: a profile, `_export/<id>`,
 *   `_prepared`.
 * @param work - The read, change and write.
 * @returns What `work` returns, with what was put back when a stopped write had set the profile
 *   aside; the refusal `busy` when another server holds the folder, or that of the folder when it
 *   cannot be put back — then `work` does not run; rejects as `work` rejects.
 * @example
 * ```ts
 * import { serialized } from "./write-queue.js";
 *
 * await serialized("/srv/profiles", "kourou", () => addLayerTo("/srv/profiles", args));
 * ```
 */
export function serialized(
    root: string,
    folder: string,
    work: () => Promise<Outcome>
): Promise<Outcome> {
    const key = `${root}\0${folder}`;
    const before = tails.get(key) ?? Promise.resolve();
    const locked = (): Promise<Outcome> =>
        lockedFolder({ root, folder }, () => onRestored(root, folder, work));
    const run = before.then(locked, locked);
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
