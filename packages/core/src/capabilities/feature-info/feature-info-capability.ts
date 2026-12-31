/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Capability declaration for the in-core `feature-info` capability.
 *
 * Registered by the preset loop (`presets/apply-preset.ts`), whatever the profile says, so that
 * `GeoLeaf.Introspection.getAllCapabilities()` and
 * `getCapabilitySchema('feature-info')` work at runtime. Reclassified from
 * `@geoleaf-plugins/feature-info` (SR0).
 *
 * Config gate: `modules.feature-info.enabled`. `enableWhenAbsent: true` — the
 * capability is opt-out (active unless a profile sets it to `false`), matching
 * the former plugin default (`DEFAULTS.enabled = true`).
 */

import type { ICapabilityDeclaration } from "../../contracts/capability.contract.js";

/** In-core capability declaration for the Feature-Info subsystem. */
export const FEATURE_INFO_CAPABILITY: ICapabilityDeclaration = {
    id: "feature-info",
    label: "Feature Info",
    description:
        "Attribute rendering on feature click/hover: tooltip, popup and side-panel surfaces.",
    gate: { configPath: "modules.feature-info.enabled", enableWhenAbsent: true },
    configSchema: {
        enabled: {
            type: "boolean",
            default: true,
            description: "Enable attribute rendering (tooltip / popup / side-panel) globally.",
        },
        popup: {
            type: "object",
            description:
                "Options of the click popup surface. A surface setting rather than a layer " +
                "one: every layer's popup is the same MapLibre popup.",
            properties: {
                closeButton: {
                    type: "boolean",
                    default: false,
                    description:
                        "Show MapLibre's close cross. Off unless exactly `true` — Escape and " +
                        "a click on the map close the popup either way.",
                },
            },
        },
    },
    // No loader: feature-info is inline (quasi-universal). Gated via isEnabled().
};
