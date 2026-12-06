/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Capability installer for the in-core `map-access` capability — keyboard access to the map.
 * Single self-sufficient anchor (declaration + facade global + module factory).
 */

// The capability owns its CSS and pulls it into the module graph from here: skip the
// installer and the stylesheet tree-shakes with the code.
import "./css/map-access.css";

import type { CapabilityInstaller } from "../../contracts/preset.contract.js";
import { MAP_ACCESS_CAPABILITY } from "./map-access-capability.js";
import { MapAccessModule } from "./module.js";
import { MapAccess } from "../../api/geoleaf.map-access.js";

/** Self-sufficient installer for keyboard access to the map. */
export const MAP_ACCESS_INSTALLER: CapabilityInstaller = {
    declaration: MAP_ACCESS_CAPABILITY,

    registerGlobals(gl: Record<string, unknown>): void {
        gl.MapAccess = MapAccess;
    },

    createModule() {
        return new MapAccessModule();
    },
};
