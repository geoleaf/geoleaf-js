/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The address a file of the ACTIVE profile is requested at, read from the running configuration.
 */

import { getGeoLeaf } from "./geoleaf-global.js";
import { resolveOwnFolderPath } from "./profiles-base-path.js";
import { asObject } from "./type-guards.js";

/** The keys of the configuration's `data` block that place a profile, as read: unproven. */
interface ServedFrom {
    readonly activeProfile?: unknown;
    readonly profilesBasePath?: unknown;
}

/**
 * Applies {@link resolveOwnFolderPath} to the active profile.
 *
 * @param url - An address the profile writes from the page.
 * @returns The address to request: under the profiles' base when it names the active profile's
 *   own folder, unchanged otherwise.
 * @example
 * // data: { activeProfile: "monde", profilesBasePath: "https://cdn.example.org/geoleaf/" }
 * ownFolderAddress("profiles/monde/icons/s.svg"); // "https://cdn.example.org/geoleaf/monde/icons/s.svg"
 */
export function ownFolderAddress(url: string): string {
    const data: ServedFrom = asObject(getGeoLeaf()?.Config?.get?.("data")) ?? {};
    const active = data.activeProfile;
    return resolveOwnFolderPath(
        url,
        data.profilesBasePath,
        typeof active === "string" ? active : ""
    );
}
