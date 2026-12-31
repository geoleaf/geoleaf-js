/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Capability declaration for the in-core `coordinates` capability.
 *
 * Registered by the preset loop (`presets/apply-preset.ts`), whatever the profile says, so that
 * `GeoLeaf.Introspection.getAllCapabilities()` and `getCapabilitySchema('coordinates')`
 * work at runtime. Reclassified from `modules/built-in/ui/coordinates-display.ts` —
 * a real-time cursor coordinates readout that docks onto the scale control.
 *
 * Config gate: `modules.coordinates.enabled`. Opt-out (`enableWhenAbsent: true`):
 * read when the module's `init()` runs, on the merged config (`presets/apply-preset.ts`), and
 * again by `CoordinatesLifecycle` on `app:ready`.
 * Migrated from the former `ui.showCoordinates` flag.
 */

import type { ICapabilityDeclaration } from "../../contracts/capability.contract.js";
import { DEFAULT_COORDINATES_DECIMALS } from "./constants.js";

/** In-core capability declaration for the cursor coordinates readout. */
export const COORDINATES_CAPABILITY: ICapabilityDeclaration = {
    id: "coordinates",
    label: "Coordinates",
    description: "Real-time cursor coordinates readout on the map.",
    gate: {
        configPath: "modules.coordinates.enabled",
        enableWhenAbsent: true,
    },
    configSchema: {
        enabled: {
            type: "boolean",
            default: true,
            description:
                "Show the cursor coordinates readout (opt-out). Absent: shown on a fine pointer, not under `(pointer: coarse)`; `true` shows it everywhere.",
        },
        position: {
            type: "string",
            default: "bottomleft",
            description: "Control position on the map (standalone fallback).",
        },
        decimals: {
            type: "number",
            default: DEFAULT_COORDINATES_DECIMALS,
            description: "Number of decimals shown for latitude / longitude.",
        },
    },
    // No loader: inline (eager with the UI bundle). Gated via config.
};
