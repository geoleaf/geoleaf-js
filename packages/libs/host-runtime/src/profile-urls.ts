/*!
 * @geoleaf/host-runtime — where a profile's resources live, for the plugins
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The plugins' copy of the core rule for profile addresses — how `data.profilesBasePath` is
 * read, and how a layer's data file is placed under it.
 *
 * 🛑 A COPY, and that is a measured trade-off, not an oversight. The core's rule lives in a
 * module its export map does not publish; publishing it would add a public member for an
 * internal concern. So the plugins share this one copy instead of each joining
 * `${base}/${profileId}/…` by hand — which is how a base written with its trailing slash
 * asked `…/geoleaf//tourism/…` (a 404 on an object store) and an absolute data URL got glued
 * under the profile. The two copies are held equal by `profile-urls.parity.test.js`, which
 * runs both on the same table and reddens on the first divergence.
 */

import { coreConfigGet } from "./host.js";

/** An address that names its own origin, and therefore must not be placed under any base. */
const ABSOLUTE_HTTP_URL = /^https?:\/\//i;

/**
 * Tells whether a path is an absolute `http(s)` URL.
 *
 * @param value - A path or URL from a profile.
 * @returns `true` for `http://…` and `https://…`, case-insensitive; `false` otherwise.
 */
export function isAbsoluteHttpUrl(value: string): boolean {
    return ABSOLUTE_HTTP_URL.test(value);
}

/**
 * Normalises a configured base: trimmed, without trailing slash; `fallback` when the value is
 * not a usable string. Same rule as the core's `normalizeProfilesBasePath`.
 *
 * @param raw - The configured value (any type).
 * @param fallback - The default when nothing usable is configured.
 * @returns The base, ready to be followed by `/<profileId>/…`.
 */
export function normalizeProfilesBasePath(raw: unknown, fallback: string): string {
    if (typeof raw !== "string") return fallback;
    const trimmed = raw.trim();
    if (trimmed === "") return fallback;
    return trimmed.replace(/\/+$/, "");
}

/**
 * Reads the active configuration's `data.profilesBasePath`, normalised, `"profiles"` by default.
 *
 * @returns The base, without trailing slash.
 */
export function readProfilesBasePath(): string {
    return normalizeProfilesBasePath(
        coreConfigGet("data.profilesBasePath", "profiles"),
        "profiles"
    );
}

/**
 * Places a layer's data file under the active profile — the core loader's rule: an absolute
 * `http(s)` URL or a `/`-rooted path as-is, `../` against the profile folder, anything else
 * under the layer directory (or the profile folder without one).
 *
 * @param dataFile - The layer's data path.
 * @param profilesBasePath - The base, already normalised.
 * @param profileId - The active profile id.
 * @param layerDirectory - The layer's directory within the profile, when it has one.
 * @returns The address to fetch.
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
