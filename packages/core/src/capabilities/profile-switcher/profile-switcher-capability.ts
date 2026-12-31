/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Capability declaration for the in-core `profile-switcher` capability.
 *
 * Registered by the preset loop, whatever the profile says, so that
 * `GeoLeaf.Introspection.getAllCapabilities()` and
 * `getCapabilitySchema('profile-switcher')` work at runtime.
 *
 * Config gate: `modules.profile-switcher.enabled`. `enableWhenAbsent: true` governs
 * the module's start only — the same shape as `theme-toggle`. The *user-facing default is
 * OFF*: the selector appears only when the merged `modules.profile-switcher.enabled` is `true`,
 * because the menu function it declares carries that key with `defaultVisible: false`
 * (`module.ts`).
 */

import type { ICapabilityDeclaration } from "../../contracts/capability.contract.js";

/** In-core capability declaration for the data-profile switcher. */
export const PROFILE_SWITCHER_CAPABILITY: ICapabilityDeclaration = {
    id: "profile-switcher",
    label: "Profile switcher",
    description: "Data-profile choice, in the header; in the settings on a phone.",
    gate: {
        configPath: "modules.profile-switcher.enabled",
        // Registration-only. The selector defaults OFF — visibility is gated late on
        // the merged config (opt-in).
        enableWhenAbsent: true,
    },
    configSchema: {
        enabled: {
            type: "boolean",
            default: false,
            description:
                "Show the data-profile selector (opt-in). Requires at least 2 profiles in data.availableProfiles.",
        },
    },
    // No loader: inline (eager with the UI bundle). Gated via config.
};
