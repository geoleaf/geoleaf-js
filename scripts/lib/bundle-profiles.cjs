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
 */

"use strict";

const fs = require("fs");
const path = require("path");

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
 * @param {string} profileDir  - Absolute path to the profile directory (e.g. deploy/.../profiles/tourism)
 * @param {string} profileId   - Profile identifier (e.g. "tourism")
 * @param {typeof import("@geoleaf/profile-bundle")} bundleLib - The assembly, an ES module the
 *   caller loads once by dynamic import — this function stays synchronous.
 * @returns {{ bundleSize: number, layerCount: number }}
 */
function bundleProfile(profileDir, profileId, bundleLib) {
    const profilePath = path.join(profileDir, "profile.json");
    const profile = _readJson(profilePath);
    if (!profile) {
        throw new Error(`[BundleProfiles] profile.json not found at ${profilePath}`);
    }

    const { assembleBundle, BUNDLE_FILENAME } = bundleLib;
    const bundle = assembleBundle(profile, profileId, (rel) =>
        _readJson(path.join(profileDir, rel))
    );
    if (!bundle) {
        console.log(`[BundleProfiles] ${profileId}: not a modular profile, skipping`);
        return { bundleSize: 0, layerCount: 0 };
    }

    const bundlePath = path.join(profileDir, BUNDLE_FILENAME);
    const bundleJson = JSON.stringify(bundle, null, 2);
    fs.writeFileSync(bundlePath, bundleJson, "utf-8");

    // Patch profile.json: add bundleFile reference
    profile.bundleFile = BUNDLE_FILENAME;
    fs.writeFileSync(profilePath, JSON.stringify(profile, null, 2), "utf-8");

    const bundleSize = Buffer.byteLength(bundleJson, "utf-8");
    const layerCount = Object.keys(bundle.layerConfigs ?? {}).length;
    return { bundleSize, layerCount };
}

module.exports = { bundleProfile };
