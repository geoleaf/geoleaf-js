"use strict";
/**
 * The two refusals of the public port that judge the BATCH, not the list of paths.
 *
 * `public-partition.cjs` decides which paths leave the workshop. It says nothing about
 * what those paths contain, and two things can cross it unseen:
 *
 *  - a tracked symbolic link: the port copies with `copyFileSync`, which follows links, so
 *    the public repository would receive the CONTENT of the target — a file that may sit
 *    outside the repository, or inside the part that never leaves;
 *  - a secret committed in a public path: the secret scan of the public CI runs after the
 *    push, when the secret is already published.
 *
 * Both are checked before the push, and both refuse rather than warn.
 */

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

/**
 * The files of a batch that are symbolic links on disk.
 *
 * @param {string} root - Root the paths are relative to.
 * @param {string[]} files - Repo-relative paths of the batch.
 * @returns {string[]} The paths that are symbolic links.
 */
function findSymlinks(root, files) {
    return files.filter((file) => fs.lstatSync(path.join(root, file)).isSymbolicLink());
}

/**
 * Refuses a batch that contains a symbolic link.
 *
 * @param {string} root - Root the paths are relative to.
 * @param {string[]} files - Repo-relative paths of the batch.
 * @throws {Error} Naming the links, when there is at least one.
 */
function assertNoSymlink(root, files) {
    const links = findSymlinks(root, files);
    if (links.length === 0) return;
    throw new Error(
        `port-to-public: ${links.length} lien(s) symbolique(s) dans le lot public —\n` +
            links.map((f) => `    ${f}`).join("\n") +
            "\n  REFUS : la copie suivrait le lien et publierait le contenu de sa cible."
    );
}

/**
 * Scans the commit about to be pushed for secrets, with the repository's own scanner.
 *
 * `CI=true` is deliberate: on a workstation the scanner exits 0 when Docker does not
 * answer, saying the scan did not happen. Here that would let the push through unscanned,
 * so the absence of a scan is a refusal.
 *
 * @param {string} scanner - Absolute path of `gitleaks-local.cjs`.
 * @param {string} cloneDir - The clone whose `origin/main..HEAD` is about to be pushed.
 * @throws {Error} When the scan finds a secret, or could not run.
 */
function assertNoSecretInOutgoingCommit(scanner, cloneDir) {
    const res = spawnSync(process.execPath, [scanner], {
        stdio: "inherit",
        env: { ...process.env, CI: "true", GEOLEAF_GITLEAKS_REPO: cloneDir },
    });
    if (res.status === 0) return;
    throw new Error(
        "port-to-public: le scan de secrets du lot a échoué ou n'a pas eu lieu — REFUS " +
            "avant la poussée. Rien n'est parti : le commit n'existe que dans le clone."
    );
}

module.exports = { findSymlinks, assertNoSymlink, assertNoSecretInOutgoingCommit };
