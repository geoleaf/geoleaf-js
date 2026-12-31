/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Capability declaration for the in-core `theme-toggle` capability.
 *
 * Registered by the preset loop (`presets/apply-preset.ts`), whatever the profile says, so that
 * `GeoLeaf.Introspection.getAllCapabilities()` and `getCapabilitySchema('theme-toggle')`
 * work at runtime. Reclassified from `modules/built-in/ui/control-theme-toggle.ts` —
 * the light or dark switch of the settings (the theme engine stays kernel).
 *
 * Config gate: `modules.theme-toggle.enabled`. `enableWhenAbsent: true` governs
 * the module's start only. The *user-facing default is OFF*: the switch appears only when the
 * merged `modules.theme-toggle.enabled` is `true`, because the menu function it declares carries
 * that key with `defaultVisible: false` (`module.ts`). Migrated from the former `ui.showThemeToggle` flag.
 */

import type { ICapabilityDeclaration } from "../../contracts/capability.contract.js";

/** In-core capability declaration for the light or dark switch. */
export const THEME_TOGGLE_CAPABILITY: ICapabilityDeclaration = {
    id: "theme-toggle",
    label: "Theme toggle",
    description: "The light or dark switch of the interface, in its settings.",
    gate: {
        configPath: "modules.theme-toggle.enabled",
        // Lets the module start. The switch itself defaults OFF: its menu function reads the
        // same key, opt-in (`module.ts`).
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
