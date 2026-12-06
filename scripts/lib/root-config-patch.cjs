"use strict";
/**
 * The deployed root configuration (`profiles/geoleaf.config.json`) — what the deploy writes
 * into it, and when it must leave the source's word alone.
 *
 * Three keys are DERIVED from the profiles copied next to the application: the base
 * (`./profiles`, the flat deploy layout), the switcher's list (`availableProfiles`, harvested
 * from those folders) and the cache token (`profileVersion`, their content fingerprint).
 *
 * 🛑 All three are FALSE when the source configuration points at ANOTHER server — a profile
 * served by a remote origin (`"profilesBasePath": "https://…"`). The deploy used to overwrite the
 * base with `./profiles` regardless, so an application configured for remote profiles shipped
 * pointing at the local copies; and even with the base restored by hand, the token measured the
 * LOCAL folders (it never changed when the remote profile did) and the list named LOCAL profiles.
 * An absolute base is therefore the integrator's word: kept, and the two other keys are what the
 * source says — or absent.
 */

/** An address that names its own origin. */
const ABSOLUTE_HTTP_URL = /^https?:\/\//i;

/**
 * Tells whether the source configuration points its profiles at another server.
 *
 * @param {{ data?: { profilesBasePath?: unknown } }} cfgJson - The source root configuration.
 * @returns {boolean} `true` when `data.profilesBasePath` is an absolute `http(s)` URL.
 */
function pointsAtRemoteProfiles(cfgJson) {
    const base = cfgJson && cfgJson.data ? cfgJson.data.profilesBasePath : undefined;
    return typeof base === "string" && ABSOLUTE_HTTP_URL.test(base.trim());
}

/**
 * Writes the derived keys into the root configuration, in place.
 *
 * @param {Record<string, any>} cfgJson - The source root configuration (mutated).
 * @param {{ availableProfiles: unknown[], fingerprint: () => string }} derived - The harvested
 *   list, and a callback computing the content fingerprint — called only when it is used.
 * @returns {{ remote: boolean }} Whether the source pointed at remote profiles (nothing derived).
 */
function patchRootConfig(cfgJson, derived) {
    if (!cfgJson.data) return { remote: false };
    if (pointsAtRemoteProfiles(cfgJson)) return { remote: true };
    cfgJson.data.profilesBasePath = "./profiles";
    cfgJson.data.availableProfiles = derived.availableProfiles;
    cfgJson.data.profileVersion = derived.fingerprint();
    return { remote: false };
}

module.exports = { patchRootConfig, pointsAtRemoteProfiles };
