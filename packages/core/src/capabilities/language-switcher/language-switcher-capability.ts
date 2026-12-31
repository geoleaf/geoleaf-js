/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Capability declaration for the in-core `language-switcher` capability.
 *
 * Config gate: `modules.language-switcher.enabled`. `enableWhenAbsent: true` lets the module
 * start (same shape as `theme-toggle` / `profile-switcher`); the *user-facing default is OFF*:
 * the menu function it declares carries `profileKey` with `defaultVisible: false`
 * (`module.ts`), so the choice appears only when the merged value is `true`.
 */

import type { ICapabilityDeclaration } from "../../contracts/capability.contract.js";

/** In-core capability declaration for the UI language switcher. */
export const LANGUAGE_SWITCHER_CAPABILITY: ICapabilityDeclaration = {
    id: "language-switcher",
    label: "Language switcher",
    description: "The language of the interface, chosen in the settings.",
    gate: {
        configPath: "modules.language-switcher.enabled",
        // Registration-only. The choice defaults OFF — visibility is gated late.
        enableWhenAbsent: true,
    },
    configSchema: {
        enabled: {
            type: "boolean",
            default: false,
            description: "Show the UI language selector (opt-in).",
        },
        languages: {
            type: "array",
            default: [],
            description:
                "Restricts the offered languages (e.g. ['fr','en']). Empty/absent offers every compiled dictionary.",
        },
    },
    // No loader: inline (eager with the UI bundle). Gated via config.
};
