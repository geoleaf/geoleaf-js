/*!
 * GeoLeaf plugin for Claude — the folder the maps go in
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

// The server writes in one folder, and this file decides which one it is given. Two things are
// refused here, before the server starts:
//
// - **a link in the folder's place.** The server would follow it and write wherever it points —
//   a folder of another program, a synced drive — while the user believes the maps stay in
//   `GeoLeaf`. Whoever can create an entry in the home folder would choose where the server
//   writes.
// - **anything that is not a folder.**
//
// A folder this file creates is readable by its owner alone (`0700`): the maps of one user are
// not the business of the others on a shared machine. A folder that already exists keeps the
// permissions its owner gave it — it may be shared on purpose. Windows ignores the mode; the
// home folder's own access rules apply there.

import { lstatSync, mkdirSync } from "node:fs";
import { join } from "node:path";

/** Name of the folder, in the user's home folder. */
export const MAPS_FOLDER_NAME = "GeoLeaf";

/** Permissions of a folder created here: its owner, and nobody else. */
const OWNER_ONLY = 0o700;

/**
 * What is at a path, without following a link.
 *
 * @param {string} path
 * @returns {import("node:fs").Stats | null} `null` when nothing is there.
 */
function entryAt(path) {
    try {
        return lstatSync(path);
    } catch (error) {
        if (/** @type {NodeJS.ErrnoException} */ (error).code === "ENOENT") return null;
        throw error;
    }
}

/**
 * Creates the maps folder when it is missing, and refuses what must not be written into.
 *
 * @param {string} home The user's home folder.
 * @returns {string} The folder to hand to the server as its root.
 * @throws {Error} When the place is taken by a link or by something that is not a folder; the
 *   message is written for the user.
 */
export function prepareMapsFolder(home) {
    const root = join(home, MAPS_FOLDER_NAME);
    if (entryAt(root) === null) {
        try {
            // Not recursive: the home folder exists, and a recursive call would accept a link
            // that appeared in the meantime instead of failing on it.
            mkdirSync(root, { mode: OWNER_ONLY });
        } catch (error) {
            if (/** @type {NodeJS.ErrnoException} */ (error).code !== "EEXIST") throw error;
        }
    }
    // Read again after the creation: what is judged is what the server will be given.
    const entry = entryAt(root);
    if (entry === null) throw new Error(`GeoLeaf could not create its folder: ${root}`);
    if (entry.isSymbolicLink()) {
        throw new Error(
            `GeoLeaf does not write through a link: ${root} is one. Remove the link, or put a real folder in its place.`
        );
    }
    if (!entry.isDirectory()) {
        throw new Error(`GeoLeaf needs a folder at ${root}, and found something else there.`);
    }
    return root;
}
