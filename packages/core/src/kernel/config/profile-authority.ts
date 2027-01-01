/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * What a profile is allowed to decide. A profile is a document — the host's own, or one a third
 * party handed over — and two of its powers are bounded here:
 *
 * - **the root keys it may set** in the running configuration: the keys a profile is made of.
 *   Where profiles load from (`data`), the debug switch, the logging level and the map of loaded
 *   profiles belong to the host that booted the map, and a profile that carries them is not
 *   obeyed;
 * - **the files it may ask for**: paths under its own directory. A `Files` entry is joined to the
 *   profile's base address, so `..` or an absolute address would read another profile's file, or
 *   another host's.
 *
 * Data paths inside a layer (`data.url`, a sprite, a style) are NOT bounded here: pointing at
 * another directory or another host is what a data source is for.
 */
import { Log } from "../../utils/log/index.js";
import { isUnsafeKey } from "../../utils/general/object-path-guard.js";
import { recordProfileFailure } from "./profile-load-report.js";

/**
 * The root keys a profile — its `profile.json` and its section files — may set.
 *
 * Every key the profile schemas declare is here (a test holds the two together), plus the keys
 * the loader itself adds to the enriched profile.
 */
export const PROFILE_ROOT_KEYS: ReadonlySet<string> = new Set([
    // profile.json
    "id",
    "label",
    "displayLabel",
    "icon",
    "description",
    "version",
    "listed",
    "listOrder",
    "map",
    "Files",
    "bundleFile",
    "searchIndexFile",
    "modules",
    "performance",
    // profile.json, former places of the layers
    "geojsonLayers",
    "geojson",
    // section files
    "basemaps",
    "ui",
    "layerManagerConfig",
    "mapOptions",
    "scaleConfig",
    // assembled by the loader
    "layers",
    "themes",
    "mapping",
    "menu",
    "basePath",
    "_profileId",
]);

/**
 * Tells whether a profile may set `key` at the root of the configuration.
 *
 * @param key - A root key of the enriched profile.
 * @returns `true` for a key of {@link PROFILE_ROOT_KEYS} and for an annotation (`_comment…`).
 */
export function isProfileRootKey(key: string): boolean {
    return PROFILE_ROOT_KEYS.has(key) || key.startsWith("_comment");
}

/** A path segment that climbs, written plainly or percent-encoded — a URL parser reads both. */
const CLIMBING_SEGMENT = /^(?:\.|%2e){2}$/i;

/**
 * Tells whether a path declared by a profile stays under the profile's directory.
 *
 * @param path - A `Files` entry or a bundle file name, as written in the profile.
 * @returns `false` for anything but a relative path with no climbing segment: an empty or
 *   non-string value, an absolute path, an address with a scheme or a host, a backslash.
 */
export function isConfinedProfilePath(path: unknown): path is string {
    if (typeof path !== "string" || path === "") return false;
    if (path.startsWith("/") || path.includes("\\")) return false;
    if (/^[a-z][a-z0-9+.-]*:/i.test(path)) return false;
    return !path.split(/[/?#]/).some((segment) => CLIMBING_SEGMENT.test(segment));
}

/** The `Files` entries the profile contract requires: without one, the profile is unusable. */
const REQUIRED_FILES: ReadonlySet<string> = new Set([
    "themesFile",
    "layersFile",
    "basemapsFile",
    "uiFile",
]);

/** Reports one refused path the way a file the server does not have is reported. */
function _refuse(resource: string, required: boolean): void {
    Log.error(`[ProfileLoader] ${resource} leaves the profile's directory: not loaded.`);
    recordProfileFailure({
        resource,
        url: "",
        required,
        error: new Error("Path outside the profile's directory"),
    });
}

/**
 * The `Files.modules` map without the entries that leave the profile. A value of the wrong shape
 * is handed back as it came: the loader's validation names it, and its reader skips it.
 */
function _confinedModules(modules: unknown): unknown {
    if (!modules || typeof modules !== "object" || Array.isArray(modules)) return modules;
    const kept: Record<string, unknown> = {};
    for (const [moduleId, path] of Object.entries(modules as Record<string, unknown>)) {
        if (isUnsafeKey(moduleId)) continue;
        if (typeof path !== "string" || path === "" || isConfinedProfilePath(path)) {
            kept[moduleId] = path;
        } else {
            _refuse(`Files.modules.${moduleId}`, false);
        }
    }
    return kept;
}

/** Takes out of a profile the built files that are not under its own directory. */
function _confineBuiltFiles(profile: Record<string, unknown>): void {
    for (const key of ["bundleFile", "searchIndexFile"]) {
        if (profile[key] === undefined || isConfinedProfilePath(profile[key])) continue;
        _refuse(key, false);
        Reflect.deleteProperty(profile, key);
    }
}

/**
 * A profile whose declared files all stay under its own directory.
 *
 * An entry that climbs out, names another host or is absolute is removed and reported in the
 * profile load report, as a file the server does not have would be: the profile goes on without
 * that section, and a required one makes the load fatal. Nothing is requested for it.
 *
 * @param profile - The profile as received. Not modified.
 * @returns The same profile when every path is confined, else a copy without the refused ones.
 */
export function confineProfileFiles<
    T extends { Files?: unknown; bundleFile?: unknown; searchIndexFile?: unknown },
>(profile: T): T {
    const out: Record<string, unknown> = { ...profile };
    _confineBuiltFiles(out);
    const files = profile.Files;
    if (files && typeof files === "object" && !Array.isArray(files)) {
        const kept: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(files as Record<string, unknown>)) {
            if (key === "modules") {
                kept.modules = _confinedModules(value);
            } else if (typeof value !== "string" || isConfinedProfilePath(value)) {
                kept[key] = value;
            } else if (value !== "") {
                _refuse(`Files.${key}`, REQUIRED_FILES.has(key));
            }
        }
        out.Files = kept;
    }
    return out as T;
}
