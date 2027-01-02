"use strict";
/**
 * The one recursive copy of what gets published: deliverables, bench, documentation.
 *
 * A copy that follows a symbolic link publishes the CONTENT of its target: a profile folder
 * received from elsewhere and holding `notice.txt -> ~/.ssh/config` would ship that file under
 * an innocent name, and no downstream gate can tell it from a real one. Anything that is
 * neither a folder nor a regular file is refused, never skipped: a skipped entry is a hole in
 * the deliverable, and a pipe would hang the build.
 */

const fs = require("node:fs");
const path = require("node:path");

/**
 * Refuses an entry that is neither a folder nor a regular file.
 *
 * @param {fs.Dirent | fs.Stats} entry - The entry, never followed (`withFileTypes`, `lstat`).
 * @param {string} at - Its path, printed in the refusal.
 * @throws {Error} Naming the path and what was found there.
 */
function assertPlain(entry, at) {
    if (entry.isDirectory() || entry.isFile()) return;
    if (entry.isSymbolicLink()) {
        throw new Error(
            `copie refusée : ${at} est un lien symbolique.\n` +
                `  Le suivre publierait le contenu de sa cible. Mettre le fichier lui-même à sa place.`
        );
    }
    throw new Error(
        `copie refusée : ${at} n'est ni un fichier ni un dossier (tube, prise ou périphérique).`
    );
}

/**
 * Copies a folder and everything under it.
 *
 * @param {string} src
 * @param {string} dest Created when absent; what it already holds is kept.
 * @param {(name: string) => boolean} [keepFile] Receives the BASENAME of each regular file;
 *   return `false` to skip it. Folders are always descended into, and a link is refused even
 *   when its name would be skipped. Omitted: everything is copied.
 * @throws {Error} On a symbolic link or a special file, `src` included.
 */
function copyTree(src, dest, keepFile) {
    assertPlain(fs.lstatSync(src), src);
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
        const from = path.join(src, entry.name);
        const to = path.join(dest, entry.name);
        assertPlain(entry, from);
        if (entry.isDirectory()) copyTree(from, to, keepFile);
        else if (!keepFile || keepFile(entry.name)) fs.copyFileSync(from, to);
    }
}

module.exports = { copyTree };
