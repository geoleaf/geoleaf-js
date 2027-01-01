/*!
 * @geoleaf-plugins/elevation-profile — Public API facade
 *
 * Façade only (INV-FACADE): thin wrappers over the internal modules, no logic here.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { ComputeOptions, Vertex } from "./elevation-outcome.js";
import type { ProfileOutcome } from "./line-profile.js";
import { computeOnDemand } from "./on-demand.js";

/**
 * Builds the object mounted on `GeoLeaf.ElevationProfile`.
 *
 * @returns The public API.
 */
export function buildPublicApi() {
    return {
        /**
         * Computes the elevation profile of a line: evenly spaced points with their altitude and
         * slope, climb, descent, walking time, and the credits to show with them.
         *
         * Altitudes the line carries are taken as they are. The others are those an offline
         * preparation kept for this very line, when there are any; else they are read in elevation
         * tiles: those declared in `modules.elevation-profile.dem`, else those of the active
         * basemap, else the fallback. The computation is fetched at the first call.
         *
         * @param line The coordinates of a GeoJSON `LineString`.
         * @param options `signal` gives up, requests included; `reverse: true` reads the line from
         *   its end to its start, its climbs being then the descents of the other way.
         * @returns The profile, or the reason there is none. Never rejects.
         * @example
         * ```ts
         * const outcome = await GeoLeaf.ElevationProfile.compute(feature.geometry.coordinates);
         * if (outcome.ok) console.log(outcome.profile.ascent, outcome.profile.credits);
         * else console.warn(outcome.reason);
         * ```
         */
        compute(line: readonly Vertex[], options: ComputeOptions = {}): Promise<ProfileOutcome> {
            return computeOnDemand(line, options);
        },
    };
}
