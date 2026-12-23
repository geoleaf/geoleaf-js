"use strict";
/**
 * What `npm publish` is pointed at: the workspace, or a tarball built elsewhere.
 *
 * The publish job of the release workflow holds the right to sign a publication. It must
 * therefore neither install dependencies nor build: it receives the tarballs a previous
 * job packed, and publishes those files. `GEOLEAF_TARBALLS=<directory>` selects that mode;
 * without it the scripts publish from the workspace, as a manual publication does.
 *
 * A tarball is only accepted when the directory's `manifest.json` names it for this
 * package AT THIS VERSION and its bytes match the recorded digest. A stale artefact, a
 * truncated download or a manifest written for another commit is refused: publishing the
 * wrong bytes cannot be undone.
 */

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

/** Name of the index `pack-publishable.cjs` writes next to the tarballs. */
const MANIFEST = "manifest.json";

/**
 * The digest recorded for a tarball, in the form npm itself prints.
 *
 * @param {string} file - Absolute path of the tarball.
 * @returns {string} `sha512-<base64>`.
 */
function digestOf(file) {
    return `sha512-${crypto.createHash("sha512").update(fs.readFileSync(file)).digest("base64")}`;
}

/**
 * Resolves the tarball of a package inside a directory of packed tarballs.
 *
 * @param {string} dir - The directory `pack-publishable.cjs` filled.
 * @param {string} name - The npm name of the package.
 * @param {string} version - The version the checkout declares for it.
 * @returns {string} Absolute path of the tarball to publish.
 * @throws {Error} When the manifest is unreadable, does not name the package, names
 * another version, or when the file is missing or does not match its digest.
 */
function tarballFor(dir, name, version) {
    const root = path.resolve(dir);
    /** @type {Record<string, { file: string, version: string, integrity: string }>} */
    const manifest = JSON.parse(fs.readFileSync(path.join(root, MANIFEST), "utf8"));
    const entry = manifest[name];
    if (!entry) throw new Error(`${MANIFEST} ne nomme pas ${name}`);
    if (entry.version !== version) {
        throw new Error(
            `${name} : le tarball est en ${entry.version}, le dépôt déclare ${version}`
        );
    }
    if (path.basename(entry.file) !== entry.file) {
        throw new Error(`${name} : nom de tarball refusé (${entry.file})`);
    }
    const file = path.join(root, entry.file);
    if (!fs.existsSync(file)) throw new Error(`${name} : tarball absent (${entry.file})`);
    if (digestOf(file) !== entry.integrity) {
        throw new Error(`${name} : le tarball ne correspond pas à l'empreinte du manifeste`);
    }
    return file;
}

/**
 * The arguments that tell `npm publish` what to publish.
 *
 * @param {string} name - The npm name of the package.
 * @param {string} version - The version the checkout declares for it.
 * @param {NodeJS.ProcessEnv} [env] - The environment to read `GEOLEAF_TARBALLS` from.
 * @returns {string[]} `[<tarball path>]` in tarball mode, `["--workspace=<name>"]` otherwise.
 * @throws {Error} In tarball mode, when the tarball cannot be trusted (see `tarballFor`).
 * @example
 * publishTarget("@geoleaf/core", "3.31.3", {}); // ["--workspace=@geoleaf/core"]
 */
function publishTarget(name, version, env = process.env) {
    const dir = env.GEOLEAF_TARBALLS;
    if (dir === undefined || dir === "") return [`--workspace=${name}`];
    return [tarballFor(dir, name, version)];
}

/**
 * The entry `npm pack --json` printed for one package.
 *
 * npm up to 11 prints an ARRAY of entries; npm 12 prints an OBJECT keyed by package name. The
 * build job packs with the npm pinned for publication, a developer with the repository's: both
 * shapes are read, and anything else is refused by name rather than read as "nothing packed".
 *
 * @param {string} out - What `npm pack --json` printed.
 * @param {string} name - The package that was packed.
 * @returns {{ filename: string, version: string }} Its entry.
 * @throws {Error} When the output names no tarball for `name`.
 */
function packedEntry(out, name) {
    /** @type {unknown} */
    const parsed = JSON.parse(out);
    const entry = Array.isArray(parsed)
        ? parsed.find((e) => e?.name === name)
        : /** @type {Record<string, unknown> | null} */ (parsed)?.[name];
    const { filename, version } = /** @type {{ filename?: unknown, version?: unknown }} */ (
        entry ?? {}
    );
    if (typeof filename !== "string" || typeof version !== "string") {
        throw new Error(`pack-publishable: npm n'a rien rendu pour ${name}`);
    }
    return { filename, version };
}

module.exports = { MANIFEST, digestOf, tarballFor, publishTarget, packedEntry };
