/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Capability declaration for the in-core `theme-toggle` capability.
 *
 * Registered in `boot.ts` before the optional module gate so that
 * `GeoLeaf.Introspection.getAllCapabilities()` and `getCapabilitySchema('theme-toggle')`
 * work at runtime. Reclassified from `modules/built-in/ui/control-theme-toggle.ts` —
 * the light or dark switch of the settings (the theme engine stays kernel).
 *
 * Config gate: `modules.theme-toggle.enabled`. `enableWhenAbsent: true` governs
 * *module registration only* (the capability is profile-level, so the pre-merge boot
 * gate must register the module to allow late opt-in). The *user-facing default is
 * OFF*: the switch appears only when the merged `modules.theme-toggle.enabled === true`. Migrated from the former `ui.showThemeToggle` flag.
 */

import type { ICapabilityDeclaration } from "../../contracts/capability.contract.js";

/** In-core capability declaration for the light or dark switch. */
export const THEME_TOGGLE_CAPABILITY: ICapabilityDeclaration = {
    id: "theme-toggle",
    label: "Theme toggle",
    description: "The light or dark switch of the interface, in its settings.",
    gate: {
        configPath: "modules.theme-toggle.enabled",
        // Registration-only (profile-level): registers the module pre-merge. The switch
        // defaults OFF — visibility is gated late on the merged config (opt-in).
        enableWhenAbsent: true,
    },
    configSchema: {
        enabled: {
            type: "boolean",
            default: false,
            description: "Offer the light or dark switch in the settings (opt-in).",
        },
    },
    // No loader: inline (eager with the UI bundle). Gated via config.
};
