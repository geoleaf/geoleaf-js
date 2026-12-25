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
 * `…/geoleaf//monde/profile.json`: merged by nginx, a 404 on an object store, which keys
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
 * resolveProfileDataPath("data/sites.geojson", "https://cdn.example.org/geoleaf", "monde", "layers/sites");
 * // "https://cdn.example.org/geoleaf/monde/layers/sites/data/sites.geojson"
 * resolveProfileDataPath("../raw/sites.json", "profiles", "monde", "layers/sites");
 * // "profiles/monde/raw/sites.json"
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

/** A scheme (`https:`, `data:`, `javascript:`…) at the head of an address. */
const _SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/**
 * The root a table path carried before tables were placed in the profile folder: the page's own
 * `profiles/` directory, written in full (`profiles/<profile>/layers/<layer>/data/<file>.csv`).
 */
const _PAGE_PROFILES_ROOT = "profiles/";

/** The climb a relative address may begin with: `../profiles/…` names the same root. */
const _CLIMB = /^\.[./]*/;

/**
 * Gives the path inside the profile folder, when an address written from the page names that very
 * folder (`profiles/<profile>/…`, `../profiles/<profile>/…`); `null` for any other address.
 */
function _pathInOwnFolder(url: string, profileRoot: string): string | null {
    const folder = profileRoot.slice(profileRoot.lastIndexOf("/") + 1);
    const own = `${_PAGE_PROFILES_ROOT}${folder}/`;
    const path = url.replace(_CLIMB, "");
    return folder !== "" && path.startsWith(own) ? path.slice(own.length) : null;
}

/**
 * Places a file whose address is written from the page: the icon sheet of a taxonomy
 * (`icons.spriteUrl`), the legend image of a raster layer.
 *
 * When the address names the profile's own folder, the file is read from where the profile is
 * served: a profile moved to another server brings its images along. Any other address —
 * absolute, `/`-rooted, or relative to another folder — is returned as-is.
 *
 * @param url - The declared address.
 * @param rawBase - The configured `data.profilesBasePath`, as read; nothing usable, and the
 *   address stays relative to the page.
 * @param profileId - The active profile id; empty when no profile is active.
 * @returns The address to request, absolute or relative to the page.
 * @example
 * resolveOwnFolderPath("../profiles/monde/icons/s.svg", "https://cdn.example.org/geoleaf/", "monde");
 * // "https://cdn.example.org/geoleaf/monde/icons/s.svg"
 */
export function resolveOwnFolderPath(url: string, rawBase: unknown, profileId: string): string {
    if (!profileId || typeof rawBase !== "string" || rawBase.trim() === "") return url;
    const root = `${normalizeProfilesBasePath(rawBase, "")}/${profileId}`;
    const path = _pathInOwnFolder(url, root);
    return path === null ? url : `${root}/${path}`;
}

/**
 * Places a join table under the active profile.
 *
 * - A relative path is read from the PROFILE folder, as a layer's data is: a profile served
 *   from another directory, or from another origin, keeps its tables.
 * - A path beginning with `profiles/` is the writing of before. Naming THIS profile
 *   (`profiles/<profile>/…`), it names a file of its folder and is read there: the same address
 *   on a page that serves its own profiles, the right one when they come from another server.
 *   Naming any other folder, it stays relative to the page and is returned as-is.
 * - An absolute URL, a `/`-rooted path and anything carrying a scheme are returned as-is: the
 *   caller judges them (scheme, origin) before any request.
 *
 * @param url - The declared `join.table.url`.
 * @param profilesBasePath - The base, already normalised by {@link normalizeProfilesBasePath}.
 * @param profileId - The active profile id; empty when no profile is active.
 * @returns The address to request, absolute or relative to the page.
 * @example
 * resolveProfileTablePath("layers/pays/data/pib.csv", "https://cdn.example.org/geoleaf", "monde");
 * // "https://cdn.example.org/geoleaf/monde/layers/pays/data/pib.csv"
 * resolveProfileTablePath("profiles/monde/layers/pays/data/pib.csv", "profiles", "monde");
 * // "profiles/monde/layers/pays/data/pib.csv"
 */
export function resolveProfileTablePath(
    url: string,
    profilesBasePath: string,
    profileId: string
): string {
    if (!profileId) return url;
    return placeTableInProfile(url, `${profilesBasePath}/${profileId}`);
}

/**
 * The same rule as {@link resolveProfileTablePath}, for a caller that already holds the address
 * of the profile folder.
 *
 * @param url - The declared `join.table.url`.
 * @param profileRoot - Address of the profile folder, no trailing slash.
 * @returns The address to request, absolute or relative to the page.
 * @example
 * placeTableInProfile("layers/pays/data/pib.csv", "profiles/monde");
 * // "profiles/monde/layers/pays/data/pib.csv"
 */
export function placeTableInProfile(url: string, profileRoot: string): string {
    if (_SCHEME.test(url) || url.startsWith("/")) return url;
    const own = _pathInOwnFolder(url, profileRoot);
    if (own !== null) return `${profileRoot}/${own}`;
    if (url.startsWith(_PAGE_PROFILES_ROOT)) return url;
    return `${profileRoot}/${url}`;
}
