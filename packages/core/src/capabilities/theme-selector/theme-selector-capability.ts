/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Capability declaration for the in-core `theme-selector` capability.
 *
 * Registered by the preset loop (Pass 1); `ThemeSelectorModule` goes through the SAME
 * `CapabilityRegistry` path as every other in-core capability (labels / filter / cluster / …) — no
 * inline gate. This is the convention: every `capabilities/*` subsystem is gated
 * via `CapabilityRegistry.isEnabled()`; only non-capability toggles (e.g. the
 * `pwa` install-prompt init) stay inline.
 *
 * Config gate: `modules.theme-selector.enabled`. `enableWhenAbsent: true` at the
 * GATE only — it lets the module start, it is not the visible default. The themes are loaded, and
 * reachable by the API; the interface offers them only when the merged
 * `modules.theme-selector.enabled` is `true` (`app/init-features.ts`), and THAT
 * decision is opt-IN — a profile omitting the key offers no theme.
 * ⚠️ The two values answer different questions and are not meant to match. What must match
 * is the SCHEMA and the RUNTIME: the schema therefore declares `default: false`
 * (it used to declare `true`, promising a list nothing rendered).
 * Migrated from the former `ui.showThemeSelector` UI flag (extraction roadmap
 * theme-selector S8/F3).
 */

import type { ICapabilityDeclaration } from "../../contracts/capability.contract.js";

/** In-core capability declaration for the theme selector. */
export const THEME_SELECTOR_CAPABILITY: ICapabilityDeclaration = {
    id: "theme-selector",
    label: "Theme selector",
    description: "The themes of the map, and the change from one to another.",
    gate: {
        configPath: "modules.theme-selector.enabled",
        // Lets the module start: the themes are loaded and reachable by the API. Whether the
        // interface offers them is decided by `app/init-features.ts`, which tests
        // `enabled === true` on the merged config.
        enableWhenAbsent: true,
    },
    configSchema: {
        enabled: {
            type: "boolean",
            // ⚠️ `false`, NOT the gate's `true`. The schema is what
            // `getCapabilitySchema('theme-selector')` publishes to integrators and to the
            // no-code studio: it must state what the runtime DOES, and the runtime is
            // opt-IN. Announcing `true` promised themes that a profile omitting the key never
            // gets. The gate value and the schema value answer two different questions and
            // are not meant to match — it is the SCHEMA that must match the RUNTIME.
            default: false,
            description: "Offer the themes of the map (opt-in).",
        },
    },
    // No loader: the selector ships with the eager bundle. Gated via config.
};
