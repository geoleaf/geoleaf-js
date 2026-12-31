/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Capability declaration for the in-core `geolocation` capability.
 *
 * Registered by the preset loop (`presets/apply-preset.ts`), whatever the profile says, so that
 * `GeoLeaf.Introspection.getAllCapabilities()` and `getCapabilitySchema('geolocation')`
 * work at runtime. Reclassified from `modules/built-in/ui/control-geolocation.ts` —
 * the GPS button (user marker + accuracy circle + recenter).
 *
 * Config gate: `modules.geolocation.enabled`. Opt-out (`enableWhenAbsent: true`):
 * read when the module's `init()` runs, on the merged config (`presets/apply-preset.ts`), and
 * again by `GeolocationLifecycle`.
 * Migrated from the former `ui.showGeolocation` flag. The GPS state singleton is
 * exposed via `GeoLeaf.Geolocation.getState()` for external consumers.
 */

import type { ICapabilityDeclaration } from "../../contracts/capability.contract.js";

/** In-core capability declaration for the geolocation (GPS) control. */
export const GEOLOCATION_CAPABILITY: ICapabilityDeclaration = {
    id: "geolocation",
    label: "Geolocation",
    description: "GPS button — center the map on the user's position (marker + accuracy circle).",
    gate: {
        configPath: "modules.geolocation.enabled",
        enableWhenAbsent: true,
    },
    configSchema: {
        enabled: {
            type: "boolean",
            default: true,
            description: "Show the geolocation (GPS) button (opt-out).",
        },
        position: {
            type: "string",
            default: "topleft",
            description: "Button position on the map.",
        },
    },
    // No loader: inline (eager with the UI bundle). Gated via config.
};
