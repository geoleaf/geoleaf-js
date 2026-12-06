/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description The single rule for WHERE a profile's resources live: how the configured
 * `data.profilesBasePath` is read, and how a layer's data file is placed under it.
 *
 * 🛑 The base used to be read at about ten sites, each joining `${base}/${profileId}/…` by
 * itself, and only two of them stripped a trailing slash. A base written the way an
 * integrator copies it — `"https://cdn.example.org/geoleaf/"` — therefore asked
 * `…/geoleaf//tourism/profile.json`: merged by nginx, a 404 on an object store, which keys
 * `//` apart. The data-file path had two derivations too, one of them blind to `../` and to
 * absolute URLs, so a layer shown by a theme after the boot could resolve elsewhere than at
 * the boot. One module, every caller.
 *
 * ⚠️ Each caller still passes its OWN fallback: the offline cache deliberately falls back on
 * `"../profiles"` (its scope sits one level below the page), everything else on `"profiles"`.
 * The set is pinned by `profiles-base-path-defaults.guard.test.ts`.
 */

/** An address that names its own origin, and therefore must not be placed under any base. */
const ABSOLUTE_HTTP_URL = /^https?:\/\//i;

/**
 * Tells whether a path is an absolute `http(s)` URL.
 *
 * @param value - A path or URL from a profile.
 * @returns `true` for `http://…` and `https://…`, case-insensitive; `false` otherwise,
 *   including for a protocol-relative `//host/…`.
 * @example
 * isAbsoluteHttpUrl("https://open-data.example.org/cities.geojson"); // true
 * isAbsoluteHttpUrl("data/cities.geojson");                          // false
 */
export function isAbsoluteHttpUrl(value: string): boolean {
    return ABSOLUTE_HTTP_URL.test(value);
}

/**
 * Reads a configured `profilesBasePath` into the form every join expects: trimmed, without
 * trailing slash.
 *
 * A value that is not a string, or is blank, yields `fallback`. A base made of slashes only
 * (`"/"`) yields `""`, so that `${base}/${profileId}` stays rooted at the origin, as written.
 *
 * @param raw - The configured value, as read from the configuration (any type).
 * @param fallback - The caller's default, used when nothing usable is configured.
 * @returns The base, ready to be followed by `/<profileId>/…`.
 * @example
 * normalizeProfilesBasePath(" https://cdn.example.org/geoleaf/ ", "profiles"); // "https://cdn.example.org/geoleaf"
 * normalizeProfilesBasePath(undefined, "profiles");                            // "profiles"
 * normalizeProfilesBasePath("/", "profiles");                                  // ""
 */
export function normalizeProfilesBasePath(raw: unknown, fallback: string): string {
    if (typeof raw !== "string") return fallback;
    const trimmed = raw.trim();
    if (trimmed === "") return fallback;
    return trimmed.replace(/\/+$/, "");
}

/**
 * Places a layer's data file under the active profile.
 *
 * - An absolute `http(s)` URL is returned as-is: it names its own origin (an open-data link).
 * - A path beginning with `../` escapes the layer directory and resolves against the profile
 *   folder — the documented way to share one dataset between layers of a profile.
 * - A path beginning with `/` is returned as-is: rooted at the APPLICATION's origin, not at the
 *   profiles server.
 * - Anything else is relative to the layer directory, or to the profile folder without one.
 *
 * @param dataFile - The layer's data path, as normalised by the profile loader.
 * @param profilesBasePath - The base, already normalised by {@link normalizeProfilesBasePath}.
 * @param profileId - The active profile id.
 * @param layerDirectory - The layer's directory within the profile, when it has one.
 * @returns The address to fetch.
 * @example
 * resolveProfileDataPath("data/sites.geojson", "https://cdn.example.org/geoleaf", "tourism", "layers/sites");
 * // "https://cdn.example.org/geoleaf/tourism/layers/sites/data/sites.geojson"
 * resolveProfileDataPath("../raw/sites.json", "profiles", "tourism", "layers/sites");
 * // "profiles/tourism/raw/sites.json"
 */
export function resolveProfileDataPath(
    dataFile: string,
    profilesBasePath: string,
    profileId: string,
    layerDirectory?: string | null
): string {
    if (isAbsoluteHttpUrl(dataFile) || dataFile.startsWith("/")) return dataFile;
    const profileRoot = `${profilesBasePath}/${profileId}`;
    if (dataFile.startsWith("../")) return `${profileRoot}/${dataFile.replace("../", "")}`;
    if (layerDirectory) return `${profileRoot}/${layerDirectory}/${dataFile}`;
    return `${profileRoot}/${dataFile}`;
}
