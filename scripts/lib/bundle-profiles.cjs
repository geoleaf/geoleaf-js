/**
 * @fileoverview Generates a profile-bundle.json for each modular GeoLeaf profile.
 *
 * The deploy script's wrapper around `@geoleaf/profile-bundle`: the ASSEMBLY lives in that
 * package, shared with the studio, so a profile compiled in the browser and one compiled here
 * are the same document. This file only reads the sources from a deploy destination with `fs`,
 * writes the bundle next to `profile.json`, and patches `profile.json` with
 * `"bundleFile": "profile-bundle.json"` so the runtime loader finds it.
 *
 * The bundle reduces the ~19 HTTP requests at startup to 3 (geoleaf.config.json + profile.json
 * + bundle).
 *
 * It also writes `search-index.json` (`search-index.cjs`), which names the objects of every map, and
 * declares it in `profile.json` as `"searchIndexFile"`.
 */

"use strict";

const fs = require("fs");
const path = require("path");
const { writeSearchIndex } = require("./search-index.cjs");

/**
 * Reads a JSON file and returns its parsed content, or null on error.
 */
function _readJson(filePath) {
    if (!fs.existsSync(filePath)) return null;
    try {
        return JSON.parse(fs.readFileSync(filePath, "utf-8"));
    } catch {
        return null;
    }
}

/**
 * Resolves a path a profile names, and refuses one that leaves the profile's directory.
 *
 * 🛑 What is read here is WRITTEN into a served file. A profile is a document, possibly a third
 * party's: `../../.env`, an absolute path, or a link planted in the directory would publish a
 * file of the build machine. Both the written path and, when the file exists, the place it
 * really is are checked — a link resolves to its target.
 *
 * @param {string} profileDir - Absolute path to the profile directory.
 * @param {string} rel - The path as the profile (or the assembly) names it.
 * @param {string} profileId - Named in the refusal.
 * @returns {string} The absolute path to read.
 * @throws {Error} When the path is not under `profileDir`.
 */
function _confinedPath(profileDir, rel, profileId) {
    const refuse = () => {
        throw new Error(
            `[BundleProfiles] ${profileId}: "${rel}" is outside the profile's directory — not read.`
        );
    };
    const isInside = (root, candidate) => {
        const tail = path.relative(root, candidate);
        return tail !== "" && !tail.startsWith("..") && !path.isAbsolute(tail);
    };
    if (typeof rel !== "string" || path.isAbsolute(rel)) refuse();
    const target = path.resolve(profileDir, rel);
    if (!isInside(path.resolve(profileDir), target)) refuse();
    if (fs.existsSync(target) && !isInside(fs.realpathSync(profileDir), fs.realpathSync(target))) {
        refuse();
    }
    return target;
}

/**
 * Generates the bundle of a single modular profile directory, and patches profile.json to add
 * `"bundleFile"`.
 *
 * 🛑 `_generatedAt` is GONE for good: written here, read nowhere, its only effect was a bundle
 * that differed on every build at identical content — this is the file that collapses the
 * startup requests into one, and a timestamp made it re-download on every deployment. Found by
 * `check-build-determinism.cjs --deploy`. `_bundleVersion` stays: a FORMAT version,
 * deterministic, compared (warning only) by the core's loader.
 *
 * ⚠️ The bundle is NOT pre-cached by the service worker: it is fetched after the root config,
 * hence never referenced by the markup the pre-cache derives from.
 *
 * @param {string} profileDir  - Absolute path to the profile directory (e.g. deploy/.../profiles/monde)
 * @param {string} profileId   - Profile identifier (e.g. "monde")
 * @param {typeof import("@geoleaf/profile-bundle") & { readFgb?: (bytes: Uint8Array) => any }} bundleLib -
 *   The assembly, and the FlatGeobuf reader of the search index: ES modules the caller loads once by
 *   dynamic import — this function stays synchronous. Without the reader, no index is written.
 * @returns {{ bundleSize: number, layerCount: number, search?: ReturnType<typeof writeSearchIndex> }}
 */
function bundleProfile(profileDir, profileId, bundleLib) {
    const profilePath = path.join(profileDir, "profile.json");
    const profile = _readJson(profilePath);
    if (!profile) {
        throw new Error(`[BundleProfiles] profile.json not found at ${profilePath}`);
    }

    const { assembleBundle, BUNDLE_FILENAME } = bundleLib;
    const bundle = assembleBundle(profile, profileId, (rel) =>
        _readJson(_confinedPath(profileDir, rel, profileId))
    );
    if (!bundle) {
        console.log(`[BundleProfiles] ${profileId}: not a modular profile, skipping`);
        return { bundleSize: 0, layerCount: 0 };
    }

    const bundlePath = path.join(profileDir, BUNDLE_FILENAME);
    const bundleJson = JSON.stringify(bundle, null, 2);
    fs.writeFileSync(bundlePath, bundleJson, "utf-8");

    const search = bundleLib.readFgb
        ? writeSearchIndex(
              profileDir,
              bundle,
              (rel) => _confinedPath(profileDir, rel, profileId),
              bundleLib.readFgb
          )
        : undefined;

    // Patch profile.json: what was written beside it
    profile.bundleFile = BUNDLE_FILENAME;
    if (search?.file) profile.searchIndexFile = search.file;
    else delete profile.searchIndexFile;
    fs.writeFileSync(profilePath, JSON.stringify(profile, null, 2), "utf-8");

    const bundleSize = Buffer.byteLength(bundleJson, "utf-8");
    const layerCount = Object.keys(bundle.layerConfigs ?? {}).length;
    return { bundleSize, layerCount, ...(search && { search }) };
}

module.exports = { bundleProfile };
